import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** Hex characters of each file's SHA-256 kept as its version (collisions are not a concern). */
export const ASSET_VERSION_LENGTH = 12;

/**
 * Beta playtest (0.8.0-beta.10): a short content hash for every file under `dir`, keyed by its
 * path relative to `root` with forward slashes (e.g. `assets/models/fish/chromis.glb`).
 *
 * Model URLs used to carry the build's version, so every update re-downloaded every model
 * (about 15 MB before the tank opened; around 20 s on an iPhone on first load after an update).
 * Keyed by content instead, a model that did not change keeps its URL and stays cached, and a
 * model that did change still gets a new URL.
 */
export function assetVersions(
  root: string,
  dir: string,
): Record<string, string> {
  const versions: Record<string, string> = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile())
        versions[relative(root, path).split(sep).join('/')] = createHash(
          'sha256',
        )
          .update(readFileSync(path))
          .digest('hex')
          .slice(0, ASSET_VERSION_LENGTH);
    }
  };
  walk(join(root, dir));
  return versions;
}
