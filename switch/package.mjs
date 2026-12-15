// Stages dist-switch/ into the SD-card layout Brewser reads local apps from
// (sdmc:/switch/brewser/apps/<dir>/manifest.json + entry) and zips it.
// Deterministic: sorted file list, fixed manifest, SHA-256 inventory.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import {
  BREWSER_TESTS_APP_DIR,
  brewserManifest,
  brewserTestsManifest,
  sdCardAppPath,
} from './app-manifest.ts';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist-switch');
const stage = join(root, 'dist-switch-package');
const version = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
).version;

rmSync(stage, { recursive: true, force: true });
const appDir = join(stage, sdCardAppPath());
mkdirSync(appDir, { recursive: true });
cpSync(dist, appDir, { recursive: true, filter: (p) => !p.endsWith('.map') });
writeFileSync(
  join(appDir, 'manifest.json'),
  JSON.stringify(brewserManifest(version), null, 2) + '\n',
);
// The test-menu app: the same files, a manifest whose entry is the test menu.
const testsDir = join(stage, sdCardAppPath(BREWSER_TESTS_APP_DIR));
mkdirSync(testsDir, { recursive: true });
cpSync(dist, testsDir, { recursive: true, filter: (p) => !p.endsWith('.map') });
writeFileSync(
  join(testsDir, 'manifest.json'),
  JSON.stringify(brewserTestsManifest(version), null, 2) + '\n',
);

const walk = (dir) =>
  readdirSync(dir)
    .sort()
    .flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
const files = walk(join(stage, 'switch'));
const inventory = files.map((p) => ({
  path: relative(stage, p).replaceAll('\\', '/'),
  bytes: statSync(p).size,
  sha256: createHash('sha256').update(readFileSync(p)).digest('hex'),
}));
const total = inventory.reduce((n, f) => n + f.bytes, 0);
writeFileSync(
  join(stage, 'BUILD_INFO.json'),
  JSON.stringify({ version, files: inventory, totalBytes: total }, null, 2) +
    '\n',
);
const zipName = 'CozyDiver-Switch-Brewser-sideload.zip';
// Windows has no `zip`, but Windows 10+ ships bsdtar, which writes zips with -a.
const zipTool =
  process.platform === 'win32'
    ? [
        'tar',
        ['-a', '-c', '-f', join(root, zipName), 'switch', 'BUILD_INFO.json'],
      ]
    : [
        'zip',
        ['-X', '-q', '-r', join(root, zipName), 'switch', 'BUILD_INFO.json'],
      ];
try {
  rmSync(join(root, zipName), { force: true });
  execFileSync(zipTool[0], zipTool[1], { cwd: stage });
  console.log(
    `packaged ${files.length} files (${(total / 1024).toFixed(0)} KiB) → ${zipName}`,
  );
} catch {
  console.log(
    `packaged ${files.length} files → dist-switch-package/ (zip tool unavailable; copy the folder)`,
  );
}
if (!existsSync(join(appDir, 'index.html')))
  throw new Error('index.html missing from switch build');
