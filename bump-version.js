import { readFileSync, writeFileSync } from 'fs';

const isMinor = process.argv.includes('--minor');

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n');
}

function bumpManifest(filePath) {
  const manifest = readJson(filePath);
  const parts = manifest.version.split('.').map(Number);
  if (isMinor) {
    parts[1]++;
    parts[2] = 0;
  } else {
    parts[2]++;
  }
  manifest.version = parts.join('.');
  writeJson(filePath, manifest);
  return manifest.version;
}

// manifest.json is the source of truth; package.json and its lock file follow it
// so the three never drift apart.
function syncPackageVersion(version) {
  const pkg = readJson('package.json');
  pkg.version = version;
  writeJson('package.json', pkg);

  const lock = readJson('package-lock.json');
  lock.version = version;
  if (lock.packages?.['']) lock.packages[''].version = version;
  writeJson('package-lock.json', lock);
}

try {
  const version = bumpManifest('manifest.json');
  syncPackageVersion(version);
  console.log(`Version bumped to ${version}`);
} catch (error) {
  console.error('Error bumping version:', error);
  process.exit(1);
}
