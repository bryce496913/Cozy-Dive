import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GamepadSwimControls } from '../src/controls/GamepadSwimControls';
import { PITCH_LIMIT } from '../src/controls/SwimControls';

const scope = globalThis as { window?: EventTarget };
let created = false;
beforeAll(() => {
  if (!scope.window) {
    scope.window = new EventTarget();
    created = true;
  }
});
afterAll(() => {
  if (created) delete scope.window;
});

describe('GamepadSwimControls (NX-001)', () => {
  it('engages and releases like touch controls, reporting each change once', () => {
    const changes: boolean[] = [];
    const c = new GamepadSwimControls((locked) => changes.push(locked));
    expect(c.engage()).toBe(true);
    c.engage();
    expect(c.locked).toBe(true);
    c.release();
    c.release();
    expect(changes).toEqual([true, false]);
    c.dispose();
  });
  it('ignores sticks while paused and applies them on the next update', () => {
    const c = new GamepadSwimControls(() => {});
    c.steer(0.5, 0, { forward: 1, right: 0 });
    c.update(1);
    expect(c.input.forward).toBe(0);
    expect(c.yaw).toBe(0);
    c.engage();
    c.reducedMotion = true;
    c.steer(0.5, 0.2, { forward: 0.6, right: -0.4 });
    c.update(1 / 60);
    expect(c.input).toEqual({ forward: 0.6, right: -0.4 });
    expect(c.yaw).toBeCloseTo(0.5);
    expect(c.pitch).toBeCloseTo(-0.06 + 0.2);
    c.dispose();
  });
  it('clamps pitch, honours invert-look, and clears input on release', () => {
    const c = new GamepadSwimControls(() => {});
    c.engage();
    c.reducedMotion = true;
    c.steer(0, 10, { forward: 1, right: 0 });
    c.update(1 / 60);
    expect(c.pitch).toBeCloseTo(PITCH_LIMIT);
    c.invertLook = true;
    c.steer(0, 0.1, { forward: 1, right: 0 });
    c.update(1 / 60);
    expect(c.pitch).toBeCloseTo(PITCH_LIMIT - 0.1);
    c.release();
    expect(c.input).toEqual({ forward: 0, right: 0 });
    c.dispose();
  });
  it('pauses when the window loses focus', () => {
    const c = new GamepadSwimControls(() => {});
    c.engage();
    scope.window!.dispatchEvent(new Event('blur'));
    expect(c.locked).toBe(false);
    c.dispose();
  });
});
