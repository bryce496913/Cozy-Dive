import { describe, expect, it } from 'vitest';
import { SECRET, WRECK_CAVE } from '../src/config/passage';
import { crossing } from '../src/player/passage';
import { caveFloor, inTunnelReach } from '../src/environment/cave/CaveTerrain';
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
  it('the links are two-way, and only into a world that is ready', () => {
    const all = { outer: true, kelp: true, cave: true, ice: true, wreck: true };
    const intoCliff = { ...SECRET.outer, z: SECRET.outer.z + 1 };
    expect(crossing('outer', intoCliff, all)?.target).toBe('ice');
    expect(crossing('outer', intoCliff, { ...all, ice: false })).toBeNull();
    const intoWreckWall = { ...WRECK_CAVE.wreck, x: WRECK_CAVE.wreck.x + 1 };
    expect(crossing('wreck', intoWreckWall, all)?.target).toBe('cave');
    const intoCaveWall = { ...WRECK_CAVE.cave, x: WRECK_CAVE.cave.x + 1 };
    expect(crossing('cave', intoCaveWall, all)?.target).toBe('wreck');
    expect(crossing('cave', intoCaveWall, { ...all, wreck: false })).toBeNull();
  });
  it('keeps the relocated cave mouth above the sand with an open approach', () => {
    const p = WRECK_CAVE.cave;
    // Playtest: every crevice-formation mouth sits 1.6 m over its floor, as in the tank.
    expect(p.y - caveFloor(p.x, p.z)).toBeCloseTo(1.6, 0);
    expect(inTunnelReach({ x: p.x - 2.5, y: p.y, z: p.z })).toBe(true);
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
