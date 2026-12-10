import type { SwimInput } from '../player/swimming';

/** Touch pass: pure mapping from touches to swim input, testable without a DOM. */

/** How far (CSS px) the thumb travels from where it landed for full speed. */
export const STICK_RADIUS = 56;
/** The fraction of the radius that does nothing, so a resting thumb does not drift. */
export const STICK_DEADZONE = 0.14;
/** Radians turned per CSS pixel dragged, at sensitivity 1 (a phone-width drag is about 1.6 turns). */
export const TOUCH_LOOK_RATE = 0.0042;

/**
 * The thumb pad: displacement from the touch-down point (screen y grows downward) to forward and
 * right in -1..1. The deadzone is removed and the rest rescaled, and the result never exceeds a
 * length of 1, so diagonals are no faster than straight ahead.
 */
export function stickVector(
  dx: number,
  dy: number,
  out: SwimInput,
  radius = STICK_RADIUS,
  deadzone = STICK_DEADZONE,
): SwimInput {
  const distance = Math.hypot(dx, dy),
    reach = Math.min(distance / radius, 1);
  if (!Number.isFinite(reach) || reach <= deadzone) {
    out.forward = out.right = 0;
    return out;
  }
  const strength = (reach - deadzone) / (1 - deadzone);
  out.right = (dx / distance) * strength;
  out.forward = (-dy / distance) * strength;
  return out;
}

/** Where the knob is drawn: the displacement clamped to the pad's radius. */
export function knobOffset(
  dx: number,
  dy: number,
  radius = STICK_RADIUS,
): { x: number; y: number } {
  const distance = Math.hypot(dx, dy);
  if (distance <= radius || distance === 0) return { x: dx, y: dy };
  return { x: (dx / distance) * radius, y: (dy / distance) * radius };
}

/**
 * Dragging to look: a drag is a displacement, like mouse movement, so it is never multiplied by
 * the frame time. Dragging right turns right (yaw decreases); dragging up looks up unless
 * inverted.
 */
export function lookDelta(
  dx: number,
  dy: number,
  sensitivity: number,
  invert: boolean,
  out: { yaw: number; pitch: number },
): { yaw: number; pitch: number } {
  out.yaw = -dx * TOUCH_LOOK_RATE * sensitivity;
  out.pitch = -dy * TOUCH_LOOK_RATE * sensitivity * (invert ? -1 : 1);
  return out;
}

/** Depth buttons: rising and sinking held together cancel out. */
export function depthInput(rising: boolean, sinking: boolean): number {
  return Number(rising) - Number(sinking);
}

/** What can happen to the touch scheme's engaged state. */
export type TouchLifecycleEvent =
  'engage' | 'pause' | 'hidden' | 'blur' | 'pagehide' | 'escape';

/**
 * The touch lifecycle, in place of pointer lock: only `engage` (an Enter button) engages; every
 * other event pauses. `changed` says whether `onLock` fires; held input is cleared on every event,
 * so nothing keeps swimming after a pause or a return to the page.
 */
export function touchTransition(
  engaged: boolean,
  event: TouchLifecycleEvent,
): { engaged: boolean; changed: boolean; clear: true } {
  const next = event === 'engage';
  return { engaged: next, changed: next !== engaged, clear: true };
}

/**
 * Whether a pointermove comes from a finger or pen in contact (touch never hovers; a mouse or pen
 * hovering has no buttons pressed).
 */
export function fingerDown(event: {
  pointerType: string;
  buttons: number;
}): boolean {
  return event.pointerType === 'touch' || (event.buttons & 1) === 1;
}
