// Verifies the badge prefix config toggle: when enabled, badge text starts with
// the configured prefix; when disabled, it shows plain "Nd" format.

import { test, expect } from '../fixtures.js';
import * as helpers from '../helpers.js';

test('badge includes prefix when enableAgeBadgePrefix is true', async ({ board }) => {
  const cfg = helpers.defaultConfig();
  cfg.defaultConfig.enableAgeBadgePrefix = true;
  cfg.defaultConfig.ageBadgePrefix       = 'Age:';

  const frame = await board.applyConfig(cfg);

  const texts = await frame.evaluate(() =>
    [...document.querySelectorAll('[data-task-age-enhanced="true"]')]
      .map(card => card.querySelector('div[style*="border-radius"]')?.textContent?.trim())
      .filter(t => t && !t.startsWith('Done') && !t.includes('Starts in'))
  );

  expect(texts.length).toBeGreaterThan(0);
  for (const text of texts) {
    expect(text).toContain('Age:');
  }
});

test('badge shows plain days when enableAgeBadgePrefix is false', async ({ board }) => {
  const cfg = helpers.defaultConfig();
  cfg.defaultConfig.enableAgeBadgePrefix = false;

  const frame = await board.applyConfig(cfg);

  const texts = await frame.evaluate(() =>
    [...document.querySelectorAll('[data-task-age-enhanced="true"]')]
      .map(card => card.querySelector('div[style*="border-radius"]')?.textContent?.trim())
      .filter(t => t && !t.startsWith('Done') && !t.includes('Starts in'))
  );

  expect(texts.length).toBeGreaterThan(0);
  for (const text of texts) {
    expect(text).not.toContain('Age:');
    // Strip any SLE emoji prefix (e.g. "🔴 15d"). Use Extended_Pictographic rather than
    // Emoji because \p{Emoji} includes ASCII digits (0-9), which would strip the number.
    expect(text.replace(/^[\p{Extended_Pictographic}\s]+/u, '')).toMatch(/^\d+d$/);
  }
});
