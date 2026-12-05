import { describe, expect, it } from 'vitest';
import { WRECK } from '../src/config/wreck';
import type { Vec3 } from '../src/config/world';
import { WreckEnvironment } from '../src/environment/wreck/WreckEnvironment';
import {
  DECK_TOP,
  SHIP,
  SHIP_LIE,
  SHIP_SPAN,
  fromShip,
  wreckFloor,
  wreckShade,
} from '../src/environment/wreck/WreckLayout';
import {
  ColliderGrid,
  TerrainCollisionWorld,
} from '../src/player/terrainCollision';

/**
 * Pass 029D: the enlarged wreck's new rooms, swum with the real swimmer collision: the engine
 * room (through the hold's after bulkhead), the ladder up into the deckhouse's crew corridor, the
 * stair up into the wheelhouse and out of its broken front windows.
 */
const at = (x: number, y: number, z: number): Vec3 =>
  fromShip({ x, y, z }, { x: 0, y: 0, z: 0 });
const environment = new WreckEnvironment();
const world = new TerrainCollisionWorld(
  new ColliderGrid(environment.colliders),
  WRECK.bounds,
  wreckFloor,
);
function swim(a: Vec3, b: Vec3): Vec3 {
  const state = { position: { ...a }, velocity: { x: 0, y: 0, z: 0 } },
    n = 240;
  for (let i = 1; i <= n; i++) {
    const from = { ...state.position };
    state.position.x = from.x + (b.x - a.x) / n;
    state.position.y = from.y + (b.y - a.y) / n;
    state.position.z = from.z + (b.z - a.z) / n;
    world.move(state, from.x, from.y, from.z);
  }
  return state.position;
}
/** Swim a route leg by leg; every leg must arrive (within 0.2 m). */
function route(points: Vec3[]): void {
  for (let i = 0; i + 1 < points.length; i++) {
    const end = swim(points[i], points[i + 1]),
      miss = Math.hypot(
        end.x - points[i + 1].x,
        end.y - points[i + 1].y,
        end.z - points[i + 1].z,
      );
    expect(miss, `leg ${i}`).toBeLessThan(0.2);
  }
}
const floor = SHIP.hold.floor,
  l = SHIP.ladder,
  rh = SHIP.roofHole,
  lx = (l.x0 + l.x1) / 2,
  lz = (l.z0 + l.z1) / 2,
  rx = (rh.x0 + rh.x1) / 2,
  rz = (rh.z0 + rh.z1) / 2,
  wheel = SHIP.bridge.top + 0.22 + 0.9;
// The hold's after drop (lower level) → the engine room's doorway → up the ladder → the corridor
// → out of the deckhouse door.
const DISCOVERY: Vec3[] = [
  at(0, floor + 1.4, -25),
  at(0, floor + 1.4, -23.4),
  at(lx, floor + 1.4, lz),
  at(lx, DECK_TOP + 1.0, lz),
  at(0, DECK_TOP + 1.0, -21.6),
  at(0, DECK_TOP + 1.0, -24.5),
];
// The corridor → up the stair hole → the wheelhouse → out of its broken front windows.
const BRIDGE: Vec3[] = [
  at(rx, DECK_TOP + 1.0, rz),
  at(rx, wheel, rz),
  at(0, wheel, -20.4),
  at(0, wheel, -23),
];

describe('Pass 029D: the enlarged wreck', () => {
  it('is a fifth larger and still fits the cavern, under its roof', () => {
    expect(SHIP_LIE.scale).toBeGreaterThanOrEqual(1.2);
    expect(SHIP_LIE.scale).toBeLessThanOrEqual(1.25);
    expect(SHIP_SPAN.bowZ).toBeGreaterThan(WRECK.walls.farZ + 6);
    expect(SHIP_SPAN.sternZ).toBeLessThan(WRECK.walls.nearZ - 6);
    expect(SHIP_SPAN.half).toBeLessThan(WRECK.walls.x - 10);
    expect(at(0, SHIP.mast.top, SHIP.mast.z).y).toBeLessThan(
      WRECK.ceiling - 0.5,
    );
    expect(at(0, SHIP.funnel.top, SHIP.funnel.z).y).toBeLessThan(
      WRECK.ceiling - 0.5,
    );
  });
  it('the discovery route: hold → engine room → crew corridor → out of the door, and back', () => {
    route(DISCOVERY);
    route([...DISCOVERY].reverse());
  });
  it('the bridge route: up into the wheelhouse and out of its broken windows, and back', () => {
    route(BRIDGE);
    route([...BRIDGE].reverse());
  });
  it('the new rooms are dark inside (the torch comes on)', () => {
    expect(wreckShade(at(-1, floor + 2, -22))).toBe(1);
    expect(wreckShade(at(0, wheel, -19.8))).toBeGreaterThan(0.9);
  });
  it('the engine and the deckhouse stay solid where they should', () => {
    // Straight into the engine from beside it stops at its casing.
    const into = swim(
      at(-0.5, floor + 1.4, -22.1),
      at(2.4, floor + 1.4, -22.1),
    );
    expect(into.x).toBeLessThan(at(0.6, floor + 1.4, -22.1).x);
  });
});
