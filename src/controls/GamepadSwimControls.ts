import type { SwimInput } from '../player/swimming';
import type { PlayerControls } from './PlayerControls';
import { PITCH_LIMIT } from './SwimControls';

/**
 * NX-001: the Switch (Brewser) control scheme. Like the touch scheme, engaged replaces pointer
 * lock: gamepad A or the Enter buttons engage, PLUS/B release (see Application.pollGamepad).
 * The application polls the pad each frame and passes stick values in through `steer`; stick
 * displacement is a rate, so the look deltas arrive already scaled by dt.
 */
export class GamepadSwimControls implements PlayerControls {
  yaw = 0;
  pitch = -0.06;
  private targetYaw = 0;
  private targetPitch = -0.06;
  private engaged = false;
  private readonly analog: SwimInput = { forward: 0, right: 0 };
  private readonly abort = new AbortController();
  readonly input: SwimInput = { forward: 0, right: 0 };
  sensitivity = 1;
  invertLook = false;
  reducedMotion = false;
  constructor(private readonly onLock: (locked: boolean) => void) {
    window.addEventListener('blur', () => this.release(), {
      signal: this.abort.signal,
    });
  }
  get locked(): boolean {
    return this.engaged;
  }
  engage(): boolean {
    this.set(true);
    return true;
  }
  release(): void {
    this.set(false);
  }
  private set(engaged: boolean): void {
    if (this.engaged === engaged) return;
    this.engaged = engaged;
    this.clear();
    this.onLock(engaged);
  }
  /** One frame of stick input: look deltas (radians) and movement. Ignored while paused. */
  steer(yawDelta: number, pitchDelta: number, movement: SwimInput): void {
    if (!this.engaged) return;
    this.targetYaw += yawDelta;
    this.targetPitch = Math.max(
      -PITCH_LIMIT,
      Math.min(
        PITCH_LIMIT,
        this.targetPitch + pitchDelta * (this.invertLook ? -1 : 1),
      ),
    );
    this.analog.forward = movement.forward;
    this.analog.right = movement.right;
  }
  clear(): void {
    this.input.forward = this.input.right = 0;
    this.analog.forward = this.analog.right = 0;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
  }
  turn(delta: number): void {
    this.yaw += delta;
    this.targetYaw += delta;
  }
  update(dt: number): void {
    const blend = this.reducedMotion ? 1 : -Math.expm1(-22 * dt);
    this.yaw += (this.targetYaw - this.yaw) * blend;
    this.pitch += (this.targetPitch - this.pitch) * blend;
    this.input.forward = this.analog.forward;
    this.input.right = this.analog.right;
  }
  dispose(): void {
    this.abort.abort();
    this.engaged = false;
    this.clear();
  }
}
