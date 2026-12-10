import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/config/world';
import { WRECK } from '../src/config/wreck';
import {
  DECK_TOP,
  SHIP,
  fromShip,
  wreckColliders,
  wreckFloor,
  wreckShade,
} from '../src/environment/wreck/WreckLayout';
import {
  wreckMazeBoxes,
  wreckMazeColliders,
} from '../src/environment/wreck/WreckMaze';
import {
  ColliderGrid,
  TerrainCollisionWorld,
} from '../src/player/terrainCollision';

const at = (x: number, y: number, z: number): Vec3 =>
  fromShip({ x, y, z }, { x: 0, y: 0, z: 0 });

function follow(local: readonly Vec3[]): { end: Vec3; target: Vec3 } {
  const world = new TerrainCollisionWorld(
      new ColliderGrid([...wreckColliders(), ...wreckMazeColliders()]),
      WRECK.bounds,
      wreckFloor,
    ),
    points = local.map((p) => at(p.x, p.y, p.z)),
    state = {
      position: { ...points[0] },
      velocity: { x: 0, y: 0, z: 0 },
    };
  for (const target of points.slice(1)) {
    const start = { ...state.position },
      n = Math.max(
        10,
        Math.ceil(
          Math.hypot(
            target.x - start.x,
            target.y - start.y,
            target.z - start.z,
          ) / 0.08,
        ),
      );
    for (let i = 1; i <= n; i++) {
      const from = { ...state.position };
      state.position.x = start.x + ((target.x - start.x) * i) / n;
      state.position.y = start.y + ((target.y - start.y) * i) / n;
      state.position.z = start.z + ((target.z - start.z) * i) / n;
      world.move(state, from.x, from.y, from.z);
    }
  }
  const result = { end: state.position, target: points.at(-1)! };
  return result;
}

const expectRoute = (route: readonly Vec3[]) => {
  for (const points of [route, [...route].reverse()]) {
    const { end, target } = follow(points);
    expect(
      Math.hypot(end.x - target.x, end.y - target.y, end.z - target.z),
      `ended ${end.x.toFixed(2)},${end.y.toFixed(2)},${end.z.toFixed(2)} wanted ${target.x.toFixed(2)},${target.y.toFixed(2)},${target.z.toFixed(2)}`,
    ).toBeLessThan(0.2);
  }
};

const PRIMARY: Vec3[] = [
  { x: 0, y: 8.2, z: -34.4 },
  { x: 0, y: 5, z: -34.4 },
  { x: 0, y: 5, z: -28.4 },
  { x: 3.2, y: 5, z: -23.1 },
  { x: 3.2, y: 5, z: -20.5 },
  { x: 4.05, y: 2.45, z: -20.5 },
  { x: 4.05, y: 2.45, z: -28.9 },
  { x: -3.2, y: 2.45, z: -29.3 },
  { x: -3.2, y: 2.45, z: -32.1 },
  { x: 3.2, y: 2.45, z: -35 },
  { x: 3.2, y: 2.45, z: -38 },
  { x: 3.2, y: 2.8, z: -40 },
  { x: 6.2, y: 2.8, z: -40 },
];

const BRIDGE: Vec3[] = [
  { x: 0, y: DECK_TOP + 1.2, z: SHIP.bridge.foreZ - 2 },
  { x: 0, y: DECK_TOP + 1.2, z: SHIP.bridge.foreZ + 0.8 },
  { x: 0, y: SHIP.bridge.top - 0.5, z: -14.5 },
  { x: 0, y: SHIP.bridge.top + 1.2, z: -14.5 },
  { x: 0, y: SHIP.wheelhouse.top + 1.0, z: -15.4 },
];

const DISCOVERY: Vec3[] = [
  { x: 0, y: 5, z: -29 },
  { x: 0, y: 5, z: -26.5 },
  { x: 2.5, y: 5, z: -23.5 },
  { x: 2.5, y: 4.1, z: -22 },
  { x: -4.05, y: 4.1, z: -22 },
  { x: -6.2, y: 3.2, z: -22 },
];

describe('Pass 029D expanded shipwreck', () => {
  it('is a 42.5 m freighter with enlarged beam and distinct interior zones', () => {
    expect(SHIP.sternZ - SHIP.bowZ).toBeCloseTo(42.5, 5);
    expect(SHIP.half * 2).toBeCloseTo(9.6, 5);
    expect(SHIP.engine.aftZ - SHIP.engine.foreZ).toBeGreaterThan(8);
    expect(SHIP.crew.aftZ - SHIP.crew.foreZ).toBeGreaterThan(8);
    expect(wreckMazeBoxes().length).toBeGreaterThanOrEqual(15);
  });

  it('swims hatch, both hold levels and the primary breach in both directions', () => {
    expectRoute(PRIMARY);
  });

  it('swims through either front window of the deckhouse both ways', () => {
    const w = SHIP.bridge.frontWindow,
      y = (w.low + w.high) / 2,
      z = SHIP.bridge.foreZ;
    for (const side of [-1, 1]) {
      const x =
        side * ((SHIP.bridge.half - w.corner + SHIP.bridge.door.half) / 2);
      expectRoute([
        { x, y, z: z - 2 },
        { x, y, z: z + 1.6 },
      ]);
    }
  });
  it('swims through the deckhouse side and back windows both ways', () => {
    const b = SHIP.bridge,
      w = b.frontWindow,
      y = (w.low + w.high) / 2,
      sideSpan = (b.aftZ - b.foreZ - w.corner) / b.sidePanes,
      backSpan = (b.half * 2) / b.backPanes;
    for (const side of [-1, 1])
      for (let i = 0; i < b.sidePanes; i++) {
        const z = b.foreZ + w.corner + sideSpan * (i + 0.5);
        expectRoute([
          { x: side * (b.half + 1.6), y, z },
          { x: side * (b.half - 1.4), y, z },
        ]);
      }
    for (let i = 0; i < b.backPanes; i++) {
      const x = -b.half + backSpan * (i + 0.5);
      expectRoute([
        { x, y, z: b.aftZ + 1.8 },
        { x, y, z: b.aftZ - 1.2 },
      ]);
    }
  });
  it('swims from the main deck through bridge and wheelhouse to the overlook both ways', () => {
    expectRoute(BRIDGE);
  });

  it('swims the crew corridor to the machinery-side alternative exit both ways', () => {
    expectRoute(DISCOVERY);
  });

  it('recognizes machinery, crew, bridge and wheelhouse as dark interiors', () => {
    expect(wreckShade(at(-1.5, 2.5, -25))).toBeGreaterThan(0.8);
    expect(wreckShade(at(0, 5.3, -25))).toBeGreaterThan(0.8);
    expect(
      wreckShade(
        at(0, DECK_TOP + 1.4, (SHIP.bridge.foreZ + SHIP.bridge.aftZ) / 2),
      ),
    ).toBeGreaterThan(0.8);
    expect(
      wreckShade(
        at(
          0,
          SHIP.bridge.top + 1.2,
          (SHIP.wheelhouse.foreZ + SHIP.wheelhouse.aftZ) / 2,
        ),
      ),
    ).toBeGreaterThan(0.8);
  });
});
