import { describe, expect, it } from 'vitest';
import {
  GamepadMapper,
  STANDARD_BUTTONS,
  applyDeadZone,
  firstGamepad,
  type GamepadLike,
} from '../src/platform/gamepad';

const pad = (axes: number[], pressed: number[] = []): GamepadLike => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({
    pressed: pressed.includes(i),
    value: pressed.includes(i) ? 1 : 0,
  })),
});

describe('applyDeadZone', () => {
  const out = { x: 0, y: 0 };
  it('zeroes input inside the radial dead zone', () => {
    expect(applyDeadZone(0.1, 0.1, 0.18, out)).toEqual({ x: 0, y: 0 });
  });
  it('rescales so output is continuous from the zone edge to 1', () => {
    expect(applyDeadZone(0.19, 0, 0.18, out).x).toBeCloseTo(0.0122, 3);
    expect(applyDeadZone(1, 0, 0.18, out).x).toBeCloseTo(1);
  });
  it('clamps magnitude above 1 (square-gate sticks) and keeps direction', () => {
    applyDeadZone(1, 1, 0.18, out);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(1);
    expect(out.x).toBeCloseTo(out.y);
  });
  it('treats NaN axes and a dead zone of 1 as neutral', () => {
    expect(applyDeadZone(Number.NaN, 0.5, 0.18, out).y).toBeCloseTo(
      (0.5 - 0.18) / 0.82,
    );
    expect(applyDeadZone(Number.NaN, 0, 0.18, out)).toEqual({ x: 0, y: 0 });
    expect(applyDeadZone(1, 0, 1, out)).toEqual({ x: 0, y: 0 });
  });
});

describe('GamepadMapper', () => {
  it('maps left stick up to forward and right to strafe', () => {
    const f = new GamepadMapper().update(pad([1, -1, 0, 0]), 1 / 60);
    expect(f.input.forward).toBeGreaterThan(0.7);
    expect(f.input.right).toBeGreaterThan(0.7);
  });
  it('maps ZR to ascend and ZL to descend; both cancel', () => {
    const m = new GamepadMapper();
    expect(
      m.update(pad([0, 0, 0, 0], [STANDARD_BUTTONS.zr]), 0.016).input.up,
    ).toBe(1);
    expect(
      m.update(pad([0, 0, 0, 0], [STANDARD_BUTTONS.zl]), 0.016).input.up,
    ).toBe(-1);
    expect(
      m.update(
        pad([0, 0, 0, 0], [STANDARD_BUTTONS.zl, STANDARD_BUTTONS.zr]),
        0.016,
      ).input.up,
    ).toBe(0);
  });
  it('right stick right turns right (negative yaw) and up looks up', () => {
    const f = new GamepadMapper().update(pad([0, 0, 1, -1]), 0.1);
    expect(f.yawDelta).toBeLessThan(0);
    expect(f.pitchDelta).toBeGreaterThan(0);
  });
  it('look rotation is frame-rate independent', () => {
    const at30 = new GamepadMapper(),
      at120 = new GamepadMapper();
    let yaw30 = 0,
      yaw120 = 0;
    for (let i = 0; i < 30; i++)
      yaw30 += at30.update(pad([0, 0, 0.6, 0]), 1 / 30).yawDelta;
    for (let i = 0; i < 120; i++)
      yaw120 += at120.update(pad([0, 0, 0.6, 0]), 1 / 120).yawDelta;
    expect(yaw30).toBeCloseTo(yaw120, 10);
  });
  it('scales look with sensitivity', () => {
    const m = new GamepadMapper();
    const base = m.update(pad([0, 0, 1, 0]), 0.1).yawDelta;
    m.tuning.sensitivity = 2;
    expect(m.update(pad([0, 0, 1, 0]), 0.1).yawDelta).toBeCloseTo(base * 2);
  });
  it('reports button presses only on the rising edge', () => {
    const m = new GamepadMapper();
    expect(
      m.update(pad([], [STANDARD_BUTTONS.plus]), 0.016).pressed.has('plus'),
    ).toBe(true);
    expect(
      m.update(pad([], [STANDARD_BUTTONS.plus]), 0.016).pressed.has('plus'),
    ).toBe(false);
    m.update(pad([]), 0.016);
    expect(
      m.update(pad([], [STANDARD_BUTTONS.plus]), 0.016).pressed.has('plus'),
    ).toBe(true);
  });
  it('clears all input when the pad disconnects', () => {
    const m = new GamepadMapper();
    m.update(pad([0, -1, 1, 0], [STANDARD_BUTTONS.zr]), 0.016);
    const f = m.update(null, 0.016);
    expect(f.connected).toBe(false);
    expect(f.input).toEqual({ forward: 0, right: 0, up: 0 });
    expect(f.yawDelta).toBe(0);
  });
  it('tolerates missing axes and buttons', () => {
    const f = new GamepadMapper().update({ axes: [], buttons: [] }, 0.016);
    expect(f.input).toEqual({ forward: -0, right: 0, up: 0 });
  });
});

describe('firstGamepad', () => {
  it('handles absent API, empty slots and throwing implementations', () => {
    expect(firstGamepad(undefined)).toBeNull();
    expect(firstGamepad({})).toBeNull();
    const p = pad([0, 0]);
    expect(firstGamepad({ getGamepads: () => [null, p] })).toBe(p);
    expect(
      firstGamepad({
        getGamepads: () => {
          throw new Error('denied');
        },
      }),
    ).toBeNull();
  });
});
