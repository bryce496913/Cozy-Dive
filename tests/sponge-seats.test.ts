import { afterAll, expect, it } from 'vitest';
import * as THREE from 'three';
import { Aquarium } from '../src/environment/Aquarium';
import { seatSponge, SPONGE_SEATS } from '../src/environment/spongeSeats';
import { ReefAsset } from '../validation/ReefAsset';

/**
 * Model and performance pass: no clump of the reef's sponges hangs clear of the rock. Measured on
 * the shipped formations and the tank's own seabed.
 */
const benchmark = new ReefAsset('public/assets/models/reef/reef-benchmark.glb'),
  habitat = new ReefAsset('public/assets/models/reef/reef-habitat.glb'),
  aquarium = new Aquarium();
afterAll(() => aquarium.dispose());
/** Under this from the surface (m), or in it, a point counts as seated. */
const TOUCH = 0.03;

const geometry = (name: string): THREE.BufferGeometry => {
  const p = (name.startsWith('Reef_') ? benchmark : habitat).primitive(name),
    g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.positions.slice(), 3));
  g.setIndex(new THREE.BufferAttribute(p.indices, 1));
  return g;
};
const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
  rocks = [...benchmark.doc.nodes, ...habitat.doc.nodes]
    .filter(
      (n) =>
        n.mesh !== undefined &&
        /^(Reef_(Ridge|Bommie)|Habitat_Rock_[A-Za-z]+)$/.test(n.name),
    )
    .map((n) => new THREE.Mesh(geometry(n.name), both));
rocks.forEach((m) => m.geometry.computeBoundingBox());
aquarium.sand.updateMatrixWorld(true);
const ground = aquarium.sand.geometry.clone();
ground.applyMatrix4(aquarium.sand.matrixWorld);

/** The surface's triangles near a box. */
function surface(near: THREE.Box3): THREE.Triangle[] {
  const out: THREE.Triangle[] = [];
  for (const g of [...rocks.map((m) => m.geometry), ground]) {
    const p = g.getAttribute('position'),
      n = g.index ? g.index.count : p.count,
      at = (i: number) => (g.index ? g.index.getX(i) : i);
    for (let i = 0; i < n; i += 3) {
      const t = new THREE.Triangle();
      t.setFromAttributeAndIndices(p, at(i), at(i + 1), at(i + 2));
      if (near.intersectsTriangle(t)) out.push(t);
    }
  }
  return out;
}
const ray = new THREE.Raycaster(),
  WAYS = [
    [0, 1, 0],
    [1, 0.3, 0.2],
    [-1, 0.2, 0.3],
    [0.2, 0.3, 1],
    [0.3, 0.2, -1],
  ].map((d) => new THREE.Vector3(...d).normalize());
/** Inside a formation, by the first face met along most of five ways out. */
const inside = (p: THREE.Vector3): boolean =>
  rocks.some(
    (rock) =>
      rock.geometry.boundingBox!.containsPoint(p) &&
      WAYS.filter((d) => {
        ray.set(p, d);
        const hit = ray.intersectObject(rock, false)[0];
        return hit?.face && hit.face.normal.dot(d) > 0;
      }).length >= 3,
  );
/** Which share of these points sits on or in the rock or sand. */
function seated(points: THREE.Vector3[]): number {
  const box = new THREE.Box3().setFromPoints(points).expandByScalar(0.1),
    faces = surface(box),
    on = new THREE.Vector3();
  return (
    points.filter(
      (p) =>
        faces.some((t) => t.closestPointToPoint(p, on).distanceTo(p) < TOUCH) ||
        inside(p),
    ).length / points.length
  );
}
/** The mesh's separate clumps of tubes: pieces under 9 cm apart, as their largest piece. */
function clumps(g: THREE.BufferGeometry): THREE.Vector3[][] {
  const p = g.getAttribute('position'),
    root = Array.from({ length: p.count }, (_, i) => i),
    find = (i: number): number => {
      while (root[i] !== i) i = root[i] = root[root[i]];
      return i;
    },
    welded = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)]
      .map((v) => Math.round(v * 500))
      .join();
    const other = welded.get(key);
    if (other === undefined) welded.set(key, i);
    else root[find(i)] = find(other);
  }
  for (let i = 0; i < g.index!.count; i += 3) {
    root[find(g.index!.getX(i))] = find(g.index!.getX(i + 1));
    root[find(g.index!.getX(i))] = find(g.index!.getX(i + 2));
  }
  const pieces = new Map<number, THREE.Vector3[]>();
  for (let i = 0; i < p.count; i++) {
    const r = find(i);
    if (!pieces.has(r)) pieces.set(r, []);
    pieces.get(r)!.push(new THREE.Vector3().fromBufferAttribute(p, i));
  }
  const list = [...pieces.values()].map((main) => ({
    main,
    box: new THREE.Box3().setFromPoints(main),
  }));
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++)
      if (list[i].box.clone().expandByScalar(0.09).intersectsBox(list[j].box)) {
        list[i].box.union(list[j].box);
        if (list[j].main.length > list[i].main.length)
          list[i].main = list[j].main;
        list.splice(j, 1);
        j = i;
      }
  return list.map(({ main }) => main);
}

const NAMES = [
  'Reef_Sponge',
  ...habitat.doc.nodes
    .map((n) => n.name)
    .filter((n) => /^Habitat_Sponge_[A-Za-z]+$/.test(n)),
];
it('knows every sponge mesh it moves', () => {
  expect(NAMES).toHaveLength(8);
  for (const name of Object.keys(SPONGE_SEATS)) expect(NAMES).toContain(name);
});

it.each(NAMES)('%s: every clump sits on the rock', (name) => {
  const g = geometry(name);
  seatSponge(name, g);
  const all = clumps(g);
  expect(all.length).toBeGreaterThan(3);
  // One hanging clear has no point on the rock at all; a small foot has a few in a hundred.
  for (const main of all) {
    const every = Math.max(1, Math.floor(main.length / 40)),
      points = main.filter((_, i) => i % every === 0);
    expect(
      seated(points),
      `${name} at ${main[0].toArray().map((v) => v.toFixed(2))}`,
    ).toBeGreaterThan(0.05);
  }
});

it('moves the same clumps at every detail level, and only those', () => {
  for (const [name, seats] of Object.entries(SPONGE_SEATS))
    for (const suffix of ['', '_LOD1', '_LOD2']) {
      if (suffix === '_LOD2' && name === 'Reef_Sponge') continue;
      const was = geometry(name + suffix),
        now = was.clone();
      seatSponge(name, now);
      const a = was.getAttribute('position'),
        b = now.getAttribute('position'),
        moved = new Set<string>();
      for (let i = 0; i < a.count; i++) {
        const by = [
          b.getX(i) - a.getX(i),
          b.getY(i) - a.getY(i),
          b.getZ(i) - a.getZ(i),
        ];
        if (Math.hypot(...by) < 1e-4) continue;
        const k = seats.findIndex(({ move }) =>
          move.every((m, axis) => Math.abs(m - by[axis]) < 1e-4),
        );
        // Never two moves at once.
        expect(k, `${name}${suffix}`).toBeGreaterThanOrEqual(0);
        moved.add(String(k));
      }
      expect(moved.size, `${name}${suffix}`).toBe(seats.length);
      expect(Math.max(...seats.map((s) => Math.hypot(...s.move)))).toBeLessThan(
        0.25,
      );
    }
});
