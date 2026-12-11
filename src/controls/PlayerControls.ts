import type { SwimInput } from '../player/swimming';

/**
 * Touch pass: what the application needs from any control scheme. The desktop scheme
 * (`SwimControls`) is engaged while the pointer is locked; the touch scheme (`TouchControls`)
 * is engaged from the Enter buttons and released by its pause button or leaving the page.
 */
export interface PlayerControls {
  yaw: number;
  pitch: number;
  readonly input: SwimInput;
  sensitivity: number;
  invertLook: boolean;
  reducedMotion: boolean;
  /** Engaged: the player is in the world (pointer locked, or touch controls showing). */
  readonly locked: boolean;
  /** Ask to engage; false when this browser cannot (the caller explains why). */
  engage(onError: () => void): boolean;
  /** Pause: leave the engaged state (the `onLock(false)` callback follows). */
  release(): void;
  clear(): void;
  turn(delta: number): void;
  update(dt: number): void;
  dispose(): void;
}
