import { join, relative, sep } from 'node:path';
import { ASSET_REGISTRY } from './src/assets/AssetRegistry.ts';
import { CORE_FISH } from './src/fish/lowPoly/designs.ts';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { assetVersions } from './tools/build/assetVersions.ts';
import { packMeshes } from './tools/build/packMeshes.ts';

/** v0.8 Pass 060: the version, stamped into the build (shown in Settings, on asset URLs). */
const pkg: unknown = JSON.parse(readFileSync('package.json', 'utf8'));
// COZY_VERSION overrides it for a staging build (e.g. 0.8.0-beta.1+staging.2).
const version =
  process.env.COZY_VERSION ||
  (typeof pkg === 'object' &&
  pkg !== null &&
  'version' in pkg &&
  typeof pkg.version === 'string'
    ? pkg.version
    : '0.0.0');

// Beta playtest: each model's URL carries a hash of its contents, so an update re-downloads only
// the models that changed (see tools/build/assetVersions.ts and `versioned`).
const models = assetVersions('public', 'assets/models');

// Files only the benchmark pages read. In game builds AssetLoader constructs the core fish (the
// barracuda too) locally, without a request; the coral showcase is a benchmark page; and with
// those gone no model carries an image, so the Basis texture decoder is not needed either.
const benchmarkOnly = new Set<string>([
  ...Object.values(CORE_FISH).map((d) => ASSET_REGISTRY[d.asset].path),
  ASSET_REGISTRY.acropora.path,
]);
export default defineConfig(({ mode }) => ({
  plugins:
    mode === 'benchmark'
      ? [packMeshes()]
      : [
          packMeshes(),
          {
            name: 'game-public-assets',
            apply: 'build',
            writeBundle(options) {
              if (!options.dir) throw Error('Missing output directory');
              cpSync('public', options.dir, {
                recursive: true,
                filter: (path) => {
                  const url = relative('public', path).split(sep).join('/');
                  return url !== 'assets/basis' && !benchmarkOnly.has(url);
                },
              });
              const manifest = join(options.dir, 'assets/manifest.json');
              const assets: { file: string }[] = JSON.parse(
                readFileSync(manifest, 'utf8'),
              );
              writeFileSync(
                manifest,
                JSON.stringify(
                  assets.filter((a) => !benchmarkOnly.has(a.file)),
                  null,
                  2,
                ) + '\n',
              );
            },
          },
        ],
  define: {
    __COZY_VERSION__: JSON.stringify(version),
    __COZY_ASSET_VERSIONS__: JSON.stringify(models),
  },
  build:
    mode === 'benchmark'
      ? {
          outDir: 'dist-benchmark',
          rollupOptions: {
            input: {
              main: 'index.html',
              benchmark: 'benchmark.html',
              style: 'style-benchmark.html',
              coral: 'coral-showroom.html',
              rock: 'rock-showroom.html',
            },
          },
        }
      : { copyPublicDir: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}));
