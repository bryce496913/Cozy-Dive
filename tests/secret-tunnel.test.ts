import { describe, expect, it } from 'vitest';
import { SECRET } from '../src/config/passage';
import { crossing } from '../src/player/passage';
import { wreckMazeBoxes } from '../src/environment/wreck/WreckMaze';
import { SHIP } from '../src/environment/wreck/WreckLayout';

describe('Playtest: the secret tunnel and the wreck maze', () => {
  const ready = { outer: true, kelp: false };
  it('swimming into the ice mouth comes out of the hole in the outer reef cliff', () => {
    const inside = { x: SECRET.ice.x - 1, y: SECRET.ice.y, z: SECRET.ice.z };
    const c = crossing('ice', inside, ready);
    expect(c?.target).toBe('outer');
    expect(c?.to.origin).toEqual(SECRET.outer);
    // Not from in front of the mouth, nor while the outer waters are not ready.
    expect(
      crossing('ice', { ...inside, x: SECRET.ice.x + 1 }, ready),
    ).toBeNull();
    expect(crossing('ice', inside, { outer: false, kelp: false })).toBeNull();
  });
  it('the maze stays inside the hold', () => {
    for (const [a, b] of wreckMazeBoxes()) {
      expect(a[2]).toBeGreaterThanOrEqual(SHIP.hold.foreZ - 1e-9);
      expect(b[2]).toBeLessThanOrEqual(SHIP.hold.aftZ + 1e-9);
      expect(b[1]).toBeLessThanOrEqual(SHIP.deck + 1e-9);
      expect(Math.max(Math.abs(a[0]), Math.abs(b[0]))).toBeLessThan(SHIP.half);
    }
  });
});
