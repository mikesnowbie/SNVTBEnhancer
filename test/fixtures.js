// One Edge window and one board load for the whole run, shared by every test case.
//
// Test cases import `test` from here instead of `@playwright/test` and use the
// `board` fixture. It is worker-scoped and the config runs a single worker, so
// Edge launches once. If a test fails, Playwright starts a fresh worker, which
// relaunches Edge with default settings, so one failure cannot leak state into
// the next test.
//
// Cases cannot run in parallel: they share one chrome.storage.sync.

import { test as base } from '@playwright/test';
import * as helpers from './helpers.js';

export { expect } from '@playwright/test';

// Covers the 5-minute sign-in wait in navigateToBoard plus the first board load.
const BOARD_SETUP_TIMEOUT = 7 * 60_000;

async function openBoard(use) {
  const context     = await helpers.launchEdge();
  const extensionId = await helpers.getExtensionId(context);
  const optionsPage = await helpers.openOptionsPage(context, extensionId);

  let appliedConfig = JSON.stringify(helpers.defaultConfig());
  await helpers.writeConfig(optionsPage, helpers.defaultConfig());

  const page = await helpers.waitForVtbPage(context);
  let frame  = await helpers.waitForBoardEnhanced(page);
  const boardId = await frame.evaluate(() => {
    const m = window.location.search.match(/[?&]sysparm_board=([^&]+)/);
    return m ? m[1] : null;
  });

  const board = {
    context,
    extensionId,
    page,
    boardId,
    get frame() { return frame; },

    // content.js reads settings only at board load, so a change needs a reload.
    // Skips both when the board already runs with these exact settings.
    async applyConfig(cfg) {
      const next = JSON.stringify(cfg);
      if (next === appliedConfig) return frame;
      await helpers.writeConfig(optionsPage, cfg);
      appliedConfig = next;
      await page.reload({ waitUntil: 'networkidle' });
      frame = await helpers.waitForBoardEnhanced(page);
      return frame;
    },

    useDefaults() {
      return board.applyConfig(helpers.defaultConfig());
    },

    queryPopup() {
      return helpers.queryPopupFrom(optionsPage);
    },
  };

  try {
    await use(board);
  } finally {
    await context.close();
  }
}

export const test = base.extend({
  board: [async ({}, use) => openBoard(use), { scope: 'worker', timeout: BOARD_SETUP_TIMEOUT }],
});
