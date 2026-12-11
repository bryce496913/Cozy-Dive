import { GamepadMapper, firstGamepad, type GamepadFrame } from './gamepad';

/** Polls navigator.getGamepads() each frame; no listeners or DOM owned. */
export class GamepadControls {
  readonly mapper = new GamepadMapper();
  readonly available =
    typeof navigator !== 'undefined' &&
    typeof navigator.getGamepads === 'function';
  poll(dt: number): GamepadFrame {
    return this.mapper.update(
      this.available ? firstGamepad(navigator) : null,
      dt,
    );
  }
  clear(): void {
    this.mapper.reset();
  }
}
