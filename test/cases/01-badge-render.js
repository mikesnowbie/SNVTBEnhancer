// Smoke test: verifies the core badge injection runs at all.
// If this fails, all other tests will too — fix this first.

import { test, expect } from '../fixtures.js';

let frame;

test.beforeAll(async ({ board }) => {
  frame = await board.useDefaults();
});

test('at least one card is enhanced', async () => {
  const count = await frame.evaluate(() =>
    document.querySelectorAll('[data-task-age-enhanced="true"]').length
  );
  expect(count).toBeGreaterThan(0);
});

test('every enhanced card has a badge div', async () => {
  const allHaveBadge = await frame.evaluate(() =>
    [...document.querySelectorAll('[data-task-age-enhanced="true"]')]
      .every(card => card.querySelector('div[style*="border-radius"]') !== null)
  );
  expect(allHaveBadge).toBe(true);
});

test('every enhanced card has a data-task-age-days attribute', async () => {
  // Done-state cards get data-task-age-enhanced but intentionally no data-task-age-days
  // (they show "Done", not an age). Exclude them from this check.
  const allHaveDays = await frame.evaluate(() =>
    [...document.querySelectorAll('[data-task-age-enhanced="true"]')]
      .filter(card => card.querySelector('div[style*="border-radius"]')?.textContent?.trim() !== 'Done')
      .every(card => card.hasAttribute('data-task-age-days'))
  );
  expect(allHaveDays).toBe(true);
});

test('badge text matches expected patterns', async () => {
  const texts = await frame.evaluate(() =>
    [...document.querySelectorAll('[data-task-age-enhanced="true"]')]
      .map(card => card.querySelector('div[style*="border-radius"]')?.textContent?.trim())
      .filter(Boolean)
  );
  expect(texts.length).toBeGreaterThan(0);
  for (const text of texts) {
    // Valid badge text: "15d", "Age: 15d", "Done", "Starts in 3d", or with SLE emoji prefix
    expect(text).toMatch(/\d+d|Done|Starts in \d+d/);
  }
});
