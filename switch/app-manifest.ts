/**
 * Brewser app manifest for local sideloading. Field names follow the
 * `AppManifest` interface in Brewser src/shell/nav-helpers.ts (commit 8040580);
 * behaviour of each field on hardware is unverified.
 */
export const BREWSER_APP_ID = 'io.github.bryce496913.cozydiver';
export const BREWSER_APP_DIR = 'cozy-diver';
/** A second app (same files) that opens on the compatibility test menu. */
export const BREWSER_TESTS_APP_ID = 'io.github.bryce496913.cozydiver.nxtests';
export const BREWSER_TESTS_APP_DIR = 'cozy-diver-nx-tests';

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

/**
 * The test-menu app: opens switch-compat.html, and keeps Brewser's software
 * cursor so the menu's links can be followed (this costs A/B/ZR to the cursor,
 * so use the game app for controller tests).
 */
export function brewserTestsManifest(version: string): BrewserManifest {
  return {
    ...brewserManifest(version),
    id: BREWSER_TESTS_APP_ID,
    name: 'Cozy Diver NX Tests (NX-001)',
    description: 'Progressive Switch compatibility tests. Not a release.',
    entry: 'switch-compat.html',
    hideMouseDocked: false,
    hideMouseUndocked: false,
  };
}

/** SD-card relative path of an installed app directory. */
export function sdCardAppPath(dir: string = BREWSER_APP_DIR): string {
  return `switch/brewser/apps/${dir}/`;
}
