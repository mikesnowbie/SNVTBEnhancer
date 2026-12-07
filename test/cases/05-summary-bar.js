// Verifies the SLE summary bar: #vtb-enhancer-sle-bar appears when SLE is
// configured for the current board and is absent when SLE is disabled.

import { test, expect } from '../fixtures.js';
import * as helpers from '../helpers.js';

let boardId;

test.beforeAll(async ({ board }) => {
  boardId = board.boardId;
  expect(boardId).toBeTruthy();
});

test('summary bar appears when SLE is enabled for this board', async ({ board }) => {
  const cfg = helpers.defaultConfig();
  cfg.boards[boardId] = {
    sle: {
      enabled:         true,
      days:            30,
      approachingDays: 5,
      showSummary:     true,
      showBadgeEmojis: true,
      showBadgeBorder: true,
      approachingEmoji: '⚠️',
      breachedEmoji:    '🔴',
    },
  };

  const frame = await board.applyConfig(cfg);

  // Summary bar is inserted by the content script into the inner VTB frame
  // (next to label.sn-navhub-title there), not the outer nav-shell page.
  await frame.waitForSelector('#vtb-enhancer-sle-bar', { timeout: 15_000 });
  const barText = await frame.$eval('#vtb-enhancer-sle-bar', el => el.textContent?.trim());

  expect(barText).toBeTruthy();
  expect(barText).toMatch(/SLE/);
});

test('summary bar is absent when SLE is disabled', async ({ board }) => {
  const cfg = helpers.defaultConfig();
  cfg.boards[boardId] = {
    sle: { enabled: false, days: 0 },
  };

  const frame = await board.applyConfig(cfg);

  await frame.waitForTimeout(3000);
  const barExists = await frame.$('#vtb-enhancer-sle-bar');
  expect(barExists).toBeNull();
});
