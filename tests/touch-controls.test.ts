import { describe, expect, it } from 'vitest';
import {
  STICK_DEADZONE,
  STICK_RADIUS,
  TOUCH_LOOK_RATE,
  depthInput,
  fingerDown,
  knobOffset,
  lookDelta,
  stickVector,
  touchTransition,
  type TouchLifecycleEvent,
} from '../src/controls/touchInput';
import { movementDirection, type SwimInput } from '../src/player/swimming';

const input = (): SwimInput => ({ forward: 0, right: 0 });

describe('thumb pad mapping', () => {
  it('pushing up swims forward, right strafes right, like W and D', () => {
    expect(stickVector(0, -STICK_RADIUS, input()).forward).toBeCloseTo(1);
    expect(stickVector(0, STICK_RADIUS, input()).forward).toBeCloseTo(-1);
    expect(stickVector(STICK_RADIUS, 0, input()).right).toBeCloseTo(1);
    expect(stickVector(-STICK_RADIUS, 0, input()).right).toBeCloseTo(-1);
  });
  it('ignores a resting thumb inside the deadzone', () => {
    const out = stickVector(STICK_RADIUS * STICK_DEADZONE * 0.9, 0, input());
    expect(out).toEqual({ forward: 0, right: 0 });
    expect(stickVector(0, 0, input())).toEqual({ forward: 0, right: 0 });
  });
  it('rises smoothly from the deadzone edge to full speed', () => {
    const half = stickVector(0, -STICK_RADIUS * 0.57, input()).forward;
    expect(half).toBeGreaterThan(0.4);
    expect(half).toBeLessThan(0.6);
  });
  it('never exceeds full speed, however far or diagonal the drag', () => {
    for (const [dx, dy] of [
      [500, -500],
      [STICK_RADIUS, -STICK_RADIUS],
      [-900, 30],
    ]) {
      const out = stickVector(dx, dy, input());
      expect(Math.hypot(out.forward, out.right)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it('rejects non-finite input', () => {
    expect(stickVector(NaN, 4, input())).toEqual({ forward: 0, right: 0 });
  });
  it('keeps the knob inside the pad', () => {
    const k = knobOffset(300, 400);
    expect(Math.hypot(k.x, k.y)).toBeCloseTo(STICK_RADIUS);
    expect(knobOffset(10, -5)).toEqual({ x: 10, y: -5 });
  });
});

describe('drag to look', () => {
  const out = { yaw: 0, pitch: 0 };
  it('drag right turns right (yaw falls); drag up looks up', () => {
    lookDelta(100, 0, 1, false, out);
    expect(out.yaw).toBeCloseTo(-100 * TOUCH_LOOK_RATE);
    lookDelta(0, -100, 1, false, out);
    expect(out.pitch).toBeGreaterThan(0);
  });
  it('inverts vertical look only, and scales by sensitivity', () => {
    lookDelta(40, -100, 2, true, out);
    expect(out.pitch).toBeCloseTo(-200 * TOUCH_LOOK_RATE);
    expect(out.yaw).toBeCloseTo(-80 * TOUCH_LOOK_RATE);
  });
  it('is a displacement: the same drag turns the same at any frame rate', () => {
    // Split one 120 px drag into frames of different sizes: the total never depends on dt.
    const total = (steps: number) => {
      let yaw = 0;
      for (let i = 0; i < steps; i++)
        yaw += lookDelta(120 / steps, 0, 1, false, out).yaw;
      return yaw;
    };
    expect(total(2)).toBeCloseTo(total(9));
    expect(total(1)).toBeCloseTo(total(144));
  });
});

describe('depth buttons and combined movement', () => {
  it('maps the buttons, cancelling when both are held', () => {
    expect(depthInput(true, false)).toBe(1);
    expect(depthInput(false, true)).toBe(-1);
    expect(depthInput(true, true)).toBe(0);
    expect(depthInput(false, false)).toBe(0);
  });
  it('rises straight up with the button alone', () => {
    const d = movementDirection({ forward: 0, right: 0, up: 1 }, 0.4, 0, {
      x: 0,
      y: 0,
      z: 0,
    });
    expect(d.y).toBeCloseTo(1);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(0);
  });
  it('normalises full stick plus a depth button to one unit', () => {
    const d = movementDirection({ forward: 1, right: 0, up: -1 }, 0, 0, {
      x: 0,
      y: 0,
      z: 0,
    });
    expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1);
    expect(d.y).toBeLessThan(0);
  });
  it('leaves keyboard input (no up) as before', () => {
    const v = { x: 0, y: 0, z: 0 };
    expect(movementDirection({ forward: 0, right: 0 }, 0, 0, v)).toEqual({
      x: 0,
      y: 0,
      z: 0,
    });
  });
});

describe('touch lifecycle (in place of pointer lock)', () => {
  it('only Enter engages', () => {
    expect(touchTransition(false, 'engage')).toEqual({
      engaged: true,
      changed: true,
      clear: true,
    });
    expect(touchTransition(true, 'engage').changed).toBe(false);
  });
  it('pause, Escape, a hidden tab, blur and leaving the page all pause and clear', () => {
    const pausing: TouchLifecycleEvent[] = [
      'pause',
      'escape',
      'hidden',
      'blur',
      'pagehide',
    ];
    for (const event of pausing) {
      expect(touchTransition(true, event)).toEqual({
        engaged: false,
        changed: true,
        clear: true,
      });
      // Already paused: nothing fires again, but held input is still dropped.
      expect(touchTransition(false, event)).toEqual({
        engaged: false,
        changed: false,
        clear: true,
      });
    }
  });
});

describe('adopting a finger whose touch-down was missed', () => {
  it('treats any touch move, or a pressed mouse or pen, as a finger down', () => {
    expect(fingerDown({ pointerType: 'touch', buttons: 0 })).toBe(true);
    expect(fingerDown({ pointerType: 'pen', buttons: 1 })).toBe(true);
    expect(fingerDown({ pointerType: 'mouse', buttons: 1 })).toBe(true);
  });
  it('ignores a hovering mouse or pen', () => {
    expect(fingerDown({ pointerType: 'mouse', buttons: 0 })).toBe(false);
    expect(fingerDown({ pointerType: 'pen', buttons: 2 })).toBe(false);
  });
});
