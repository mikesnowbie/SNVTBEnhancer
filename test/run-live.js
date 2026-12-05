// Asks which ServiceNow board to test against, then runs the live-board harness.
// No instance name is stored in the repo: the URL comes from SNVTB_BOARD_URL or
// from the person at the keyboard. The last answer is remembered only in the
// gitignored test-local/config.json so it can be offered as the default.
//
//   node test/run-live.js assert [playwright args]
//   node test/run-live.js explore

import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import readline from 'readline/promises';
import { createRequire } from 'module';

const ROOT        = path.resolve(fileURLToPath(import.meta.url), '../..');
const CONFIG_PATH = path.join(ROOT, 'test-local/config.json');
// Launch through the current Node binary, not npx: on Windows npx is a .cmd shim
// that spawnSync cannot run without a shell.
const PLAYWRIGHT_CLI = createRequire(import.meta.url).resolve('@playwright/test/cli');
const MODES = {
  assert:  [PLAYWRIGHT_CLI, 'test', '--config=test/playwright.config.js'],
  explore: ['test/explore.js'],
};

export function validateBoardUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return 'not a valid URL';
  }
  if (url.protocol !== 'https:') return 'must start with https://';
  if (!url.hostname.endsWith('.service-now.com')) return 'host must end in .service-now.com';
  return null;
}

function readSavedUrl() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')).testingBoardUrl || '';
  } catch {
    return '';
  }
}

function saveUrl(boardUrl) {
  let config = {};
  try {
    config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {}
  config.testingBoardUrl = boardUrl;
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + '\n');
}

async function askForUrl(saved) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log('Which ServiceNow board should the tests run against?');
    console.log('Paste the full board URL (https://<instance>.service-now.com/...).');
    if (saved) console.log(`Press Enter to reuse the last one: ${saved}`);
    for (;;) {
      const answer = (await rl.question('Board URL: ')).trim() || saved;
      const problem = validateBoardUrl(answer);
      if (!problem) return answer;
      console.log(`  ${answer ? problem : 'a board URL is required'}, try again.`);
    }
  } finally {
    rl.close();
  }
}

async function resolveBoardUrl() {
  const fromEnv = process.env.SNVTB_BOARD_URL?.trim();
  if (fromEnv) {
    const problem = validateBoardUrl(fromEnv);
    if (problem) throw new Error(`SNVTB_BOARD_URL ${problem}.`);
    return fromEnv;
  }
  // Without a terminal nobody can answer, so refuse instead of silently reusing
  // the saved board: an unattended run must name its board explicitly.
  if (!process.stdin.isTTY) {
    throw new Error(
      'No terminal to ask for a board. Set SNVTB_BOARD_URL to the board URL to run unattended.'
    );
  }
  const boardUrl = await askForUrl(readSavedUrl());
  saveUrl(boardUrl);
  return boardUrl;
}

async function main() {
  const [mode, ...extraArgs] = process.argv.slice(2);
  if (!MODES[mode]) {
    console.error(`Usage: node test/run-live.js <${Object.keys(MODES).join('|')}> [args]`);
    process.exit(2);
  }
  let boardUrl;
  try {
    boardUrl = await resolveBoardUrl();
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
  const result = spawnSync(process.execPath, [...MODES[mode], ...extraArgs], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, SNVTB_BOARD_URL: boardUrl },
  });
  process.exit(result.status ?? 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
