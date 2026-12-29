// Offline suite for settings storage. It needs no ServiceNow board or sign-in:
// each test launches headless Edge with a temporary profile, and board pages are
// served from a stub. The URL below only satisfies the check in helpers.js.
process.env.SNVTB_BOARD_URL = 'https://example.service-now.com/$vtb.do?sysparm_board=1';

export default {
  testDir:       '.',
  testMatch:     'storage.js',
  timeout:       40_000,
  use:           { actionTimeout: 5_000, navigationTimeout: 10_000 },
  workers:       4,        // safe in parallel: every test has its own profile
  fullyParallel: true,
  outputDir:     '../../test-local/storage-results',
  reporter:      'list',
};
