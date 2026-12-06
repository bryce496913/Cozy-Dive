/**
 * Explicit build-time platform selection. The browser is the default target;
 * the experimental Switch build sets VITE_PLATFORM=switch via `vite --mode switch`.
 * No user-agent sniffing: a runtime that impersonates Chrome would defeat it.
 */
export type PlatformId = 'browser' | 'switch';

export function resolvePlatform(value: string | undefined): PlatformId {
  return value === 'switch' ? 'switch' : 'browser';
}

export interface PlatformProfile {
  id: PlatformId;
  /** Gamepad polling replaces pointer-lock entry when true. */
  gamepadControls: boolean;
  /** Pointer lock is required to swim with the mouse. */
  pointerLock: boolean;
  /** Diagnostics overlay is shown without a URL flag. */
  diagnosticsByDefault: boolean;
  /** Upper bound on renderer pixel ratio. */
  maxPixelRatio: number;
}

export function platformProfile(id: PlatformId): PlatformProfile {
  return id === 'switch'
    ? {
        id,
        gamepadControls: true,
        pointerLock: false,
        diagnosticsByDefault: true,
        maxPixelRatio: 1,
      }
    : {
        id,
        gamepadControls: false,
        pointerLock: true,
        diagnosticsByDefault: false,
        maxPixelRatio: 1.75,
      };
}
