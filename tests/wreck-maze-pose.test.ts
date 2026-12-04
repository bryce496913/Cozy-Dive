import { describe, expect, it } from 'vitest';
import type { ConvexCollider } from '../src/player/collision';
import { fromShip, wreckColliders } from '../src/environment/wreck/WreckLayout';
import {
  wreckMazeBoxes,
  wreckMazeColliders,
} from '../src/environment/wreck/WreckMaze';
import { HoldPatrol, wreckHabitat } from '../src/environment/wreck/WreckLife';

/** Pass 029 cleanup: the hold's maze sits where the ship lies (list, trim, burial). */
type V = { x: number; y: number; z: number };
const RADIUS = 0.4;
/** Within `r` of a convex solid (inside its surface pushed out by `r`). */
const near = (c: ConvexCollider, p: V, r: number) =>
  c.planes.every((q) => q.x * p.x + q.y * p.y + q.z * p.z - q.offset <= r);

// The route in the ship's frame: down the hatch, aft over the upper level, through the
// baffle's starboard gap, down the after drop, forward zig-zagging along the bottom, out
// of the starboard breach.
const ROUTE: V[] = [
  { x: 0, y: 8.2, z: -34.4 },
  { x: 0, y: 5.0, z: -34.4 },
  { x: 0, y: 5.0, z: -28.4 },
  { x: 3.2, y: 5.0, z: -23.1 },
  { x: 3.2, y: 5.0, z: -20.5 },
  { x: 4.05, y: 2.45, z: -20.5 },
  { x: 4.05, y: 2.45, z: -28.9 },
  { x: -3.2, y: 2.45, z: -29.3 },
  { x: -3.2, y: 2.45, z: -32.1 },
  { x: 3.2, y: 2.45, z: -35.0 },
  { x: 3.2, y: 2.45, z: -38.0 },
  { x: 3.2, y: 2.8, z: -40.0 },
  { x: 6.2, y: 2.8, z: -40.0 },
];
function blocked(route: V[], solids: ConvexCollider[]): V[] {
  const hits: V[] = [];
  for (let i = 0; i + 1 < route.length; i++)
    for (let k = 0; k <= 20; k++) {
      const a = route[i],
        b = route[i + 1],
        t = k / 20,
        p = fromShip(
          {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            z: a.z + (b.z - a.z) * t,
          },
          { x: 0, y: 0, z: 0 },
        );
      if (solids.some((c) => near(c, p, RADIUS))) hits.push(p);
    }
  return hits;
}

describe('Pass 029 cleanup: the hold maze follows the ship', () => {
  const maze = wreckMazeColliders();
  it('its colliders are placed with the ship (not left in the ship frame)', () => {
    const boxes = wreckMazeBoxes();
    // The tween deck: its centre, moved by the ship's pose, is where its collider is.
    const [a, b] = boxes[0],
      centre = fromShip(
        { x: 0, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2 },
        { x: 0, y: 0, z: 0 },
      );
    expect(near(maze[0], centre, 0)).toBe(true);
    // And the unposed centre is not inside it (the pose moves it by more than its thickness).
    expect(
      near(maze[0], { x: 0, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2 }, 0),
    ).toBe(false);
  });
  it('a swimmer gets from the hatch to the breach, and back, clear of every solid', () => {
    const solids = [...wreckColliders(), ...maze];
    expect(blocked(ROUTE, solids)).toEqual([]);
    expect(blocked([...ROUTE].reverse(), solids)).toEqual([]);
  });
  it("the grouper's patrol keeps its body clear of the maze and hull", () => {
    const solids = [...wreckColliders(), ...maze],
      g = new HoldPatrol();
    for (let i = 0; i < 1800; i++) {
      g.update(1 / 30, false);
      // Its centre stays at least half its body's depth off every solid, and its nose and
      // tail (1.2 m along its heading) stay out of them.
      const p = g.pose.position,
        dx = Math.cos(g.pose.yaw) * 1.2,
        dz = -Math.sin(g.pose.yaw) * 1.2;
      for (const q of [
        p,
        { x: p.x + dx, y: p.y, z: p.z + dz },
        { x: p.x - dx, y: p.y, z: p.z - dz },
      ])
        expect(
          solids.findIndex((c) => near(c, q, 0.3)),
          JSON.stringify([q, i]),
        ).toBe(-1);
    }
  });
  it('the fish steer round the maze too', () => {
    expect(wreckHabitat().rocks.length).toBe(
      wreckColliders().length + maze.length,
    );
  });
});
