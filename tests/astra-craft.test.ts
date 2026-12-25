import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TANK } from '../src/config/office';
import { tankJoints } from '../src/environment/Aquarium';
import {
  aquariumHardware,
  clockCase,
  keycaps,
  secondHand,
} from '../src/environment/office/OfficeCraft';
import {
  generatorSet,
  holdPlating,
  mainEngine,
  tankBank,
} from '../src/environment/wreck/WreckInterior';
import { hullX, SHIP } from '../src/environment/wreck/WreckLayout';
import {
  wreckFittings,
  wreckInterior,
  wreckMaze,
  wreckMazeBoxes,
} from '../src/environment/wreck/WreckMaze';
import { Fittings } from '../src/environment/wreck/WreckParts';

const triangles = (g: THREE.BufferGeometry) =>
  (g.index?.count ?? g.getAttribute('position').count) / 3;
const bounds = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};
const finite = (g: THREE.BufferGeometry) =>
  Object.values(g.attributes).every((a) =>
    Array.from(a.array).every(Number.isFinite),
  );

describe('Astra A11: craftsmanship', () => {
  it('draws the engine, generator and tanks inside the solids that stop a swimmer', () => {
    const boxes = wreckMazeBoxes();
    for (const [build, index] of [
      [mainEngine, 9],
      [generatorSet, 10],
      [tankBank, 11],
    ] as const) {
      const f = new Fittings(),
        [a, b] = boxes[index];
      build(f, boxes[index]);
      const g = f.build(),
        box = bounds(g),
        solid = new THREE.Box3(
          new THREE.Vector3(...a),
          new THREE.Vector3(...b),
        );
      // Handwheels and flanges stand a hand's breadth proud; the bulk fills the box.
      expect(solid.clone().expandByScalar(0.12).containsBox(box)).toBe(true);
      const size = box.getSize(new THREE.Vector3()),
        room = solid.getSize(new THREE.Vector3());
      expect(size.x / room.x).toBeGreaterThan(0.85);
      expect(size.y / room.y).toBeGreaterThan(0.85);
      expect(size.z / room.z).toBeGreaterThan(0.85);
      g.dispose();
    }
  });

  it('keeps the wreck fittings on the ship, sound and within their budget', () => {
    const inside = wreckInterior(),
      outside = wreckFittings();
    expect(finite(inside) && finite(outside)).toBe(true);
    expect(triangles(inside)).toBeLessThan(15000);
    expect(triangles(outside)).toBeLessThan(17000);
    const hold = bounds(inside),
      ship = bounds(outside);
    expect(Math.max(-hold.min.x, hold.max.x)).toBeLessThanOrEqual(SHIP.half);
    expect(hold.max.y).toBeLessThan(SHIP.deck + SHIP.hatch.coaming + 0.5);
    // The stem rakes forward of `bowZ` at deck height, and the strake follows it round.
    expect(hullX(ship.min.z + 0.1, SHIP.deck)).toBeGreaterThan(0);
    expect(ship.max.z).toBeLessThan(SHIP.sternZ + 2);
    // Exactly the same every time: nothing here is random.
    const again = wreckInterior();
    expect(again.getAttribute('position').array).toEqual(
      inside.getAttribute('position').array,
    );
    [inside, outside, again].forEach((g) => g.dispose());
  });

  it('draws no plating where a swimmer can pass', () => {
    // Under the crew's partitions: 0.7 m of open water, crossed only by the doorway posts.
    const boxes = wreckMazeBoxes(),
      f = new Fittings();
    holdPlating(f, boxes.slice(12));
    const g = f.build(),
      p = g.getAttribute('position'),
      jambs = [-1.15, 1.15, 1.65];
    expect(bounds(g).min.y).toBeCloseTo(3.74);
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) < 4.449)
        expect(
          Math.min(...jambs.map((x) => Math.abs(p.getX(i) - x))),
        ).toBeLessThan(0.05);
    g.dispose();
  });

  it('releases both wreck meshes and their shared material once', () => {
    const maze = wreckMaze(),
      root = new THREE.Group();
    root.add(maze.mesh, maze.fittings);
    let released = 0;
    expect(maze.mesh.material).toBe(maze.fittings.material);
    for (const item of [
      maze.mesh.geometry,
      maze.fittings.geometry,
      maze.mesh.material as THREE.Material,
    ])
      item.addEventListener('dispose', () => released++);
    maze.dispose();
    expect(released).toBe(3);
    expect(root.children).toHaveLength(0);
  });

  it('builds the tank hood on the rim, clear of the glass the reef is seen through', () => {
    const { x, y, z } = TANK.size;
    let parts = 0;
    aquariumHardware((_key, g, at, _color, [rx, ry, rz] = [0, 0, 0]) => {
      g.rotateX(rx).rotateY(ry).rotateZ(rz);
      g.translate(at[0], at[1], at[2]);
      const b = bounds(g);
      parts++;
      expect(b.min.y).toBeGreaterThanOrEqual(-0.001);
      // Between foot and head only the corner posts and the lead behind may be drawn.
      if (b.min.y < y - 0.05 && b.max.y > 0.02) {
        const post = b.min.x > x / 2 - 0.02 || b.max.x < -x / 2 + 0.02;
        expect(post || b.max.z < -z / 2).toBe(true);
      }
      g.dispose();
    });
    expect(parts).toBeGreaterThan(40);
  });

  it('shapes keycaps and the clock with their faces outward', () => {
    const keys = keycaps([{ x: 0, z: 0, w: 0.02, d: 0.02 }]),
      n = keys.getAttribute('normal');
    expect(triangles(keys)).toBe(10);
    expect(n.getY(0)).toBeCloseTo(1);
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeGreaterThan(0);
    const ring = clockCase(0.15),
      p = ring.getAttribute('position'),
      rn = ring.getAttribute('normal');
    // The rim's outer wall faces away from the clock's centre.
    for (let i = 0; i < p.count; i++)
      if (Math.hypot(p.getX(i), p.getY(i)) > 0.1665)
        expect(p.getX(i) * rn.getX(i) + p.getY(i) * rn.getY(i)).toBeGreaterThan(
          0,
        );
    const hand = secondHand(0.12);
    expect(bounds(hand).max.y).toBeCloseTo(0.1);
    [keys, ring, hand].forEach((g) => g.dispose());
  });

  it('keeps the tank joints against the glass, beyond a swimmer', () => {
    const mesh = tankJoints(),
      p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const wall = Math.min(18 - Math.abs(p.getX(i)), 14 - Math.abs(p.getZ(i)));
      expect(wall).toBeGreaterThanOrEqual(-1e-5);
      expect(wall).toBeLessThanOrEqual(0.2401);
    }
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  });

  it('keeps every collider of the tank’s ornaments, the chest lid’s included', () => {
    const b = readFileSync('public/assets/models/ornaments/reef-props.glb'),
      json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as {
        nodes: { name: string; mesh?: number }[];
        meshes: { primitives: { attributes: { POSITION: number } }[] }[];
        accessors: { min: number[]; max: number[] }[];
      },
      box = (name: string) => {
        const node = json.nodes.find((n) => n.name === name)!,
          at = json.meshes[node.mesh!].primitives[0].attributes.POSITION;
        return json.accessors[at];
      };
    expect(
      json.nodes.filter((n) => n.name.startsWith('COLLIDER_')).length,
    ).toBeGreaterThan(200);
    // The new lid is the size of the hull that moves with it (which is centred on itself).
    const hull = box('DYNAMIC_ChestLid'),
      lid = box('Lid_Wood');
    for (let i = 0; i < 3; i++)
      expect(lid.max[i] - lid.min[i]).toBeCloseTo(hull.max[i] - hull.min[i], 1);
  });
});
