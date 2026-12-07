export default {
  testDir:   './cases',
  testMatch: '**/*.js',
  timeout:   120_000,        // 2 min per test — ServiceNow boards are slow to load
  workers:   1,              // one shared Edge window (test/fixtures.js) and one chrome.storage.sync: must run serially
  use: {
    // Keep trace, screenshot, and video only on failure — open traces at trace.playwright.dev.
    trace:      'retain-on-failure',
    screenshot: 'only-on-failure',
    video:      'retain-on-failure',
  },
  outputDir:  '../test-local/test-results',
  reporter: [['html', { open: 'never', outputFolder: '../test-local/playwright-report' }]],
};
