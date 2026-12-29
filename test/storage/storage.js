import { test as base, expect, chromium } from '@playwright/test';
import { fileURLToPath } from 'url';
import path from 'path';
import os from 'os';
import fs from 'fs';
import { defaultConfig, getExtensionId, openOptionsPage, writeConfig } from '../helpers.js';

const EXTENSION_PATH = path.resolve(fileURLToPath(import.meta.url), '../../..');
const LANES = ['Backlog', 'Ready', 'In Progress', 'Review', 'Done'];
const boardUrl = id => `https://example.service-now.com/$vtb.do?sysparm_board=${id}`;
const boardKey = id => `vtbEnhancerBoard:${id}`;
const boardId = n => String(n).padStart(32, '0');

function boardHtml(name, lanes) {
  const headers = lanes.map(l => `<div class="vtb-lane-header-title"><label>${l}</label></div>`).join('');
  return `<!doctype html><meta charset="utf-8"><label class="sn-navhub-title">${name}</label>${headers}
    <div class="vtb-card-component-wrapper">card</div>`;
}

// A board as v1.3.6 stored it after the user customised it.
function customBoard(n) {
  return {
    name: `Example Team ${n}`,
    lanes: [...LANES],
    enableAgeBadge: true,
    enableUpdateIndicator: false,
    enableAgeBadgePrefix: true,
    ageBadgePrefix: `P${n}`,
    ageBands: [{ maxDays: n + 1, color: '#112233' }, { maxDays: 9999, color: '#445566' }],
    updateThresholdDays: n,
    updateIndicator: { freshEmoji: '🟢', staleEmoji: '🟠' },
    enableWipLanes: true,
    wipLanes: ['In Progress'],
    sle: {
      enabled: true, days: 10 + n, approachingDays: 2, showSummary: true, showBadgeEmojis: false,
      showBadgeBorder: true, approachingEmoji: '⚠️', breachedEmoji: '🔴',
    },
    totalWip: { enabled: true, lanes: ['Ready', 'In Progress'] },
  };
}

function legacyConfig(count) {
  const cfg = defaultConfig();
  cfg.defaultConfig.updateThresholdDays = 11;
  for (let n = 1; n <= count; n++) cfg.boards[boardId(n)] = customBoard(n);
  return cfg;
}

const test = base.extend({
  ext: async ({}, use) => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'snvtb-storage-'));
    const context = await chromium.launchPersistentContext(profile, {
      channel: 'msedge',
      headless: false, // extensions need the new headless mode, set by the flag below
      args: [
        '--headless=new',
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
      ],
    });
    const layout = { lanes: LANES };
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'example.service-now.com') return route.fallback();
      const id = url.searchParams.get('sysparm_board');
      return route.fulfill({
        contentType: 'text/html',
        body: boardHtml(`Example Team ${Number(id)}`, layout.lanes),
      });
    });
    const extensionId = await getExtensionId(context);
    const options = await openOptionsPage(context, extensionId);
    try {
      await use({
        context, extensionId, options, layout,
        openOptions: () => openOptionsPage(context, extensionId),
        stored: () => options.evaluate(() => chrome.storage.sync.get(null)),
        seed: items => options.evaluate(i => chrome.storage.sync.set(i), items),
        async openBoard(n) {
          const page = await context.newPage();
          await page.goto(boardUrl(boardId(n)));
          return page;
        },
        // Fills sync storage until not even a small item fits.
        fill: () => options.evaluate(async () => {
          let i = 0;
          for (const size of [8000, 1000, 100, 10]) {
            for (;;) {
              try { await chrome.storage.sync.set({ [`filler${i}`]: 'x'.repeat(size) }); i++; }
              catch (err) {
                if (!/quota/i.test(err.message) || /WRITE/i.test(err.message)) throw err;
                break;
              }
            }
          }
        }),
      });
    } finally {
      await context.close();
      fs.rmSync(profile, { recursive: true, force: true });
    }
  },
});

test('saves 20 boards opened one after another', async ({ ext }) => {
  for (let start = 1; start <= 20; start += 5) {
    const pages = await Promise.all([0, 1, 2, 3, 4].map(i => ext.openBoard(start + i)));
    await expect.poll(async () =>
      Object.keys(await ext.stored()).filter(k => k.startsWith('vtbEnhancerBoard:')).length
    ).toBe(start + 4);
    await Promise.all(pages.map(p => p.close()));
  }
  const stored = await ext.stored();
  expect(stored[boardKey(boardId(20))]).toEqual({ name: 'Example Team 20', lanes: LANES });

  await ext.options.reload();
  await expect(ext.options.locator('#boardSelect option')).toHaveCount(21);
});

test('reads v1.3.6 settings without loss and never changes the old item', async ({ ext }) => {
  const legacy = legacyConfig(10);
  await ext.seed({ vtbEnhancerConfig: legacy });

  const load = () => ext.options.evaluate(() => new Promise(r => VTBShared.loadConfig(c => r(c))));
  expect(await load()).toEqual(legacy);

  await ext.options.goto(`chrome-extension://${ext.extensionId}/options.html?board=${boardId(3)}`);
  await expect(ext.options.locator('#ageBadgePrefixInput')).toHaveValue('P3');
  await ext.options.fill('#ageBadgePrefixInput', 'NEW');
  await ext.options.click('#saveBtn');
  await expect(ext.options.locator('#status')).toHaveText('Configuration saved.');

  const stored = await ext.stored();
  expect(Object.keys(stored).sort()).toEqual([boardKey(boardId(3)), 'vtbEnhancerConfig']);
  expect(stored.vtbEnhancerConfig).toEqual(legacy);

  const expected = structuredClone(legacy);
  expected.boards[boardId(3)].ageBadgePrefix = 'NEW';
  expect(await load()).toEqual(expected);
});

test('reads the oldest flat format as the default settings', async ({ ext }) => {
  const flat = { ageBands: [{ maxDays: 5, color: '#abcdef' }, { maxDays: 9999, color: '#fedcba' }] };
  await ext.seed({ vtbEnhancerConfig: flat });
  const cfg = await ext.options.evaluate(() => new Promise(r => VTBShared.loadConfig(c => r(c))));
  expect(cfg.defaultConfig.ageBands).toEqual(flat.ageBands);
  expect(cfg.boards).toEqual({});
});

test('opening a board writes only when its name or lanes changed', async ({ ext }) => {
  await ext.seed({ vtbEnhancerConfig: legacyConfig(2) });
  await ext.options.evaluate(() => {
    window.changes = [];
    chrome.storage.onChanged.addListener(c => window.changes.push(...Object.keys(c)));
  });
  const changes = () => ext.options.evaluate(() => window.changes);

  const page = await ext.openBoard(1);
  await expect(page.getByText(/Updated \d+ cards/)).toBeVisible();
  await page.waitForTimeout(500);
  expect(await changes()).toEqual([]);

  ext.layout.lanes = [...LANES, 'Blocked'];
  await page.reload();
  await expect.poll(changes).toEqual([boardKey(boardId(1))]);
  expect((await ext.stored())[boardKey(boardId(1))])
    .toEqual({ ...customBoard(1), lanes: ext.layout.lanes });
});

test('an options page left open does not overwrite newer changes', async ({ ext }) => {
  await writeConfig(ext.options, legacyConfig(2));
  const stale = await ext.openOptions();
  await ext.seed({ [boardKey(boardId(2))]: { ...customBoard(2), updateThresholdDays: 77 } });

  await stale.fill('#thresholdInput', '5');
  await stale.click('#saveBtn');
  await expect(stale.locator('#status')).toHaveText('Configuration saved.');

  const stored = await ext.stored();
  expect(stored.vtbEnhancerDefaults.updateThresholdDays).toBe(5);
  expect(stored[boardKey(boardId(2))].updateThresholdDays).toBe(77);
});

test('options page shows an error for a full storage and an oversized board', async ({ ext }) => {
  await writeConfig(ext.options, legacyConfig(1));
  await ext.options.goto(`chrome-extension://${ext.extensionId}/options.html?board=${boardId(1)}`);
  const status = ext.options.locator('#status');

  const lanes = Array.from({ length: 300 }, (_, i) => `A long lane name number ${i}`);
  const payload = { vtbEnhancerBoardConfig: { wipLanes: lanes } };
  await ext.options.setInputFiles('#importFileInput', {
    name: 'big.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload)),
  });
  await expect(status).toHaveText('Not saved: these settings are too large for browser sync storage.');
  await expect(status).toHaveClass('error');

  await ext.options.reload();
  await ext.fill();
  await ext.options.fill('#ageBadgePrefixInput', 'x'.repeat(500));
  await ext.options.click('#saveBtn');
  await expect(status).toHaveText('Not saved: browser sync storage is full.');
  await ext.options.waitForTimeout(3500);
  await expect(status).toHaveText('Not saved: browser sync storage is full.');
});

test('options page reports the write-rate limit', async ({ ext }) => {
  const err = await ext.options.evaluate(async () => {
    for (let i = 0; i < 200; i++) {
      const e = await new Promise(r => VTBShared.saveDefaults({ defaultConfig: { i } }, r));
      if (e) return e;
    }
    return null;
  });
  expect(err).toContain('too many changes in a short time');
});

test('popup import shows success, then an error when storage is full', async ({ ext }) => {
  await writeConfig(ext.options, legacyConfig(1));
  const popup = await ext.context.newPage();
  // A popup opened as a tab is itself the active tab, so stand in the board tab.
  await popup.addInitScript(url => {
    chrome.tabs.query = (_, cb) => cb([{ id: 999999, url }]);
  }, boardUrl(boardId(1)));
  await popup.goto(`chrome-extension://${ext.extensionId}/popup.html`);
  await expect(popup.locator('#boardNameDisplay')).toHaveText('Example Team 1');

  const importPrefix = prefix => popup.setInputFiles('#importFileInput', {
    name: 'board.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ vtbEnhancerBoardConfig: { ageBadgePrefix: prefix } })),
  });
  const status = popup.locator('#importStatus');

  await importPrefix('OK');
  await expect(status).toContainText('Config imported');
  expect((await ext.stored())[boardKey(boardId(1))].ageBadgePrefix).toBe('OK');

  await ext.fill();
  await importPrefix('x'.repeat(500));
  await expect(status).toHaveText('Not saved: browser sync storage is full.');
  await expect(status).toHaveClass(/error/);
  expect((await ext.stored())[boardKey(boardId(1))].ageBadgePrefix).toBe('OK');
});

test('a board that cannot be saved says so on the page', async ({ ext }) => {
  await ext.fill();
  const page = await ext.openBoard(1);
  await expect(page.getByText('VTB Enhancer: Not saved: browser sync storage is full.')).toBeVisible();
});

test('unreadable settings are never overwritten with defaults', async ({ ext }) => {
  const page = await ext.context.newPage();
  await page.addInitScript(() => {
    chrome.storage.sync.get = () => { throw new Error('Extension context invalidated.'); };
  });
  await page.goto(`chrome-extension://${ext.extensionId}/options.html`);
  await expect(page.locator('#status')).toContainText('could not be read');
  for (const id of ['#saveBtn', '#resetBtn', '#importBtn']) await expect(page.locator(id)).toBeDisabled();
});
