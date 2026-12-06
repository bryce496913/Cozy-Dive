/**
 * Brewser app manifest for local sideloading. Field names follow the
 * `AppManifest` interface in Brewser src/shell/nav-helpers.ts (commit 8040580);
 * behaviour of each field on hardware is unverified.
 */
export const BREWSER_APP_ID = 'io.github.bryce496913.cozydiver';
export const BREWSER_APP_DIR = 'cozy-diver';

export interface BrewserManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  entry: string;
  permissions: string[];
  allowed_origins: string[];
  fullscreen: boolean;
  hideMouseDocked: boolean;
  hideMouseUndocked: boolean;
  exitGame: string;
  license: string;
}

export function brewserManifest(version: string): BrewserManifest {
  return {
    id: BREWSER_APP_ID,
    name: 'Cozy Diver (NX-001 experimental)',
    version,
    description: 'Experimental feasibility build. Not a release.',
    entry: 'index.html',
    // Settings use localStorage; no network permission is requested.
    permissions: ['storage'],
    allowed_origins: [],
    fullscreen: true,
    // Without these the shell's software mouse consumes A/B/ZR.
    hideMouseDocked: true,
    hideMouseUndocked: true,
    // PLUS is the shell's default exit; move exit to MINUS so PLUS can pause.
    exitGame: 'MINUS',
    license: 'UNLICENSED',
  };
}

/** SD-card relative path of the installed app directory. */
export function sdCardAppPath(): string {
  return `switch/brewser/apps/${BREWSER_APP_DIR}/`;
}
