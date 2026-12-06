import type { SwimInput } from '../player/swimming';

/**
 * Standard-mapping Gamepad normalization (W3C "standard" layout). Brewser's
 * actual button indices must be confirmed on hardware; see docs/switch.
 * Nintendo labels: A=right face, B=bottom face, X=top face, Y=left face.
 */
export const STANDARD_BUTTONS = {
  bottom: 0, // Nintendo B
  right: 1, // Nintendo A
  left: 2, // Nintendo Y
  top: 3, // Nintendo X
  zl: 6,
  zr: 7,
  minus: 8,
  plus: 9,
} as const;

export interface GamepadTuning {
  deadZone: number;
  /** Radians per second at full right-stick deflection. */
  lookRate: number;
  sensitivity: number;
}
export const DEFAULT_GAMEPAD_TUNING: GamepadTuning = {
  deadZone: 0.18,
  lookRate: 2.2,
  sensitivity: 1,
};

export interface StickValue {
  x: number;
  y: number;
}

/** Radial dead zone with rescaling so output starts at 0 at the edge of the zone. */
export function applyDeadZone(
  x: number,
  y: number,
  deadZone: number,
  out: StickValue,
): StickValue {
  const fx = Number.isFinite(x) ? x : 0,
    fy = Number.isFinite(y) ? y : 0;
  const magnitude = Math.hypot(fx, fy);
  if (magnitude <= deadZone || deadZone >= 1) {
    out.x = out.y = 0;
    return out;
  }
  const clamped = Math.min(1, magnitude);
  const scale = (clamped - deadZone) / (1 - deadZone) / magnitude;
  out.x = fx * scale;
  out.y = fy * scale;
  return out;
}

export interface GamepadLike {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

export interface GamepadFrame {
  input: SwimInput;
  /** Look deltas for this frame, in radians (already scaled by dt). */
  yawDelta: number;
  pitchDelta: number;
  /** Rising-edge button presses this frame. */
  pressed: Set<keyof typeof STANDARD_BUTTONS>;
  connected: boolean;
}

const pressedAt = (pad: GamepadLike, index: number): boolean =>
  Boolean(pad.buttons[index]?.pressed);

/**
 * Converts one gamepad snapshot into swim input. Stick displacement is a rate,
 * so look deltas *are* multiplied by dt (unlike mouse movement).
 */
export class GamepadMapper {
  readonly frame: GamepadFrame = {
    input: { forward: 0, right: 0, up: 0 },
    yawDelta: 0,
    pitchDelta: 0,
    pressed: new Set(),
    connected: false,
  };
  private readonly left: StickValue = { x: 0, y: 0 };
  private readonly right: StickValue = { x: 0, y: 0 };
  private previous = new Set<number>();
  private current = new Set<number>();
  constructor(public tuning: GamepadTuning = { ...DEFAULT_GAMEPAD_TUNING }) {}

  update(pad: GamepadLike | null, dt: number): GamepadFrame {
    const f = this.frame;
    f.pressed.clear();
    if (!pad) {
      this.reset();
      return f;
    }
    f.connected = true;
    applyDeadZone(
      pad.axes[0] ?? 0,
      pad.axes[1] ?? 0,
      this.tuning.deadZone,
      this.left,
    );
    applyDeadZone(
      pad.axes[2] ?? 0,
      pad.axes[3] ?? 0,
      this.tuning.deadZone,
      this.right,
    );
    f.input.forward = -this.left.y;
    f.input.right = this.left.x;
    f.input.up =
      Number(pressedAt(pad, STANDARD_BUTTONS.zr)) -
      Number(pressedAt(pad, STANDARD_BUTTONS.zl));
    const step =
      this.tuning.lookRate * this.tuning.sensitivity * Math.max(0, dt);
    // Positive yaw looks left; pushing the stick right must reduce yaw.
    f.yawDelta = -this.right.x * step;
    f.pitchDelta = -this.right.y * step;
    const swap = this.previous;
    this.previous = this.current;
    this.current = swap;
    this.current.clear();
    for (const [name, index] of Object.entries(STANDARD_BUTTONS)) {
      if (!pressedAt(pad, index)) continue;
      this.current.add(index);
      if (!this.previous.has(index))
        f.pressed.add(name as keyof typeof STANDARD_BUTTONS);
    }
    return f;
  }
  reset(): void {
    const f = this.frame;
    f.connected = false;
    f.input.forward = f.input.right = f.input.up = 0;
    f.yawDelta = f.pitchDelta = 0;
    f.pressed.clear();
    this.previous.clear();
    this.current.clear();
  }
}

/** First connected pad from navigator.getGamepads(), tolerating absent API. */
export function firstGamepad(
  nav: { getGamepads?: () => ArrayLike<GamepadLike | null> } | undefined,
): GamepadLike | null {
  try {
    const pads = nav?.getGamepads?.();
    if (!pads) return null;
    for (let i = 0; i < pads.length; i++) if (pads[i]) return pads[i];
  } catch {
    return null;
  }
  return null;
}
