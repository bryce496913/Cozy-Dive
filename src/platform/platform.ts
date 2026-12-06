/**
 * Explicit build-time platform selection. The browser is the default target;
 * the experimental Switch build sets VITE_PLATFORM=switch via `vite --mode switch`.
 * No user-agent sniffing: a runtime that impersonates Chrome would defeat it.
 * Resolution stays with the existing graphics-detail preference (DPR ≤ 1.75;
 * the Switch reports a DPR of 1).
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
}

export function platformProfile(id: PlatformId): PlatformProfile {
  return id === 'switch'
    ? {
        id,
        gamepadControls: true,
        pointerLock: false,
        diagnosticsByDefault: true,
      }
    : {
        id,
        gamepadControls: false,
        pointerLock: true,
        diagnosticsByDefault: false,
      };
}
