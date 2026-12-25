import { expect, it } from 'vitest';
import * as THREE from 'three';
import {
  distantShape,
  hasPlantShape,
  plantShapeId,
  type DistantId,
} from '../src/environment/shared/distantShape';
import { DISTANT_SHAPES } from '../src/environment/shared/distantShapes';
import {
  plantGeometry,
  type PlantKind,
} from '../src/environment/shared/VegetationLibrary';
import {
  craftedHanging,
  craftedKrill,
  craftedSeaStar,
  craftedSoftCoral,
  craftedStalagmite,
} from '../src/environment/shared/CraftedProps';
import { urchinShape } from '../src/environment/kelp/KelpShapes';

/** The light stand-ins of the smallest copies: tools/art/lowpoly/distant_shapes.mjs. */
const triangles = (g: THREE.BufferGeometry) =>
  (g.index ? g.index.count : g.getAttribute('position').count) / 3;
/** The area seen from along an axis, both sides counted, and its mean colour. */
function seen(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'),
    c = g.getAttribute('color'),
    at = (i: number) => (g.index ? g.index.getX(i) : i),
    [a, b, d] = Array.from({ length: 3 }, () => new THREE.Vector3()),
    colour = [0, 0, 0];
  let area = 0;
  for (let i = 0; i < triangles(g) * 3; i += 3) {
    a.fromBufferAttribute(p, at(i));
    b.fromBufferAttribute(p, at(i + 1)).sub(a);
    d.fromBufferAttribute(p, at(i + 2)).sub(a);
    const s = b.cross(d).length() / 2;
    area += s;
    for (let k = 0; k < 3; k++) colour[k] += s * c.getComponent(at(i), k);
  }
  return { area, colour: colour.map((v) => v / area) };
}
const size = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

const PLANTS: PlantKind[] = [
  'seagrass',
  'seagrassShort',
  'caulerpa',
  'redAlga',
  'halimeda',
  'bushyAlga',
];
const plants = new Map<string, THREE.BufferGeometry>();
for (const kind of PLANTS)
  for (let seed = 0; seed < 60; seed++) {
    const g = plantGeometry(kind, seed);
    plants.set(g.name, g);
  }
const PAIRS: [string, DistantId, () => THREE.BufferGeometry][] = [
  ...[...plants.values()].map(
    (g): [string, DistantId, () => THREE.BufferGeometry] => [
      g.name,
      plantShapeId(g),
      () => g,
    ],
  ),
  ['urchin', 'kelpUrchin', urchinShape],
  ['sea star', 'seaStar', craftedSeaStar],
  ['krill', 'krill', craftedKrill],
  ['soft coral', 'iceSoftCoral', craftedSoftCoral],
  ['cave formation 0', 'caveHanging0', () => craftedHanging(0)],
  ['cave formation 1', 'caveHanging1', () => craftedHanging(1)],
  ['cave formation 2', 'caveHanging2', () => craftedHanging(2)],
  ['stalagmite', 'caveStalagmite', craftedStalagmite],
];

it('has a stand-in for every variant of the plants it covers', () => {
  expect(plants.size).toBe(PLANTS.length * 3);
  for (const g of plants.values()) expect(hasPlantShape(g), g.name).toBe(true);
  expect(hasPlantShape(plantGeometry('strapAlga', 1))).toBe(false);
});

it.each(PAIRS)(
  'the distant %s is light, in the same place, size and colour',
  (_name, id, build) => {
    const near = build(),
      far = distantShape(id, near),
      a = size(near),
      b = size(far),
      largest = a.getSize(new THREE.Vector3()).length();
    expect(triangles(far)).toBeLessThan(triangles(near) * 0.75);
    expect(triangles(far)).toBeLessThanOrEqual(260);
    // Its foot stays on the ground and its reach the same: nothing jumps as it is swapped.
    expect(Math.abs(b.min.y - a.min.y)).toBeLessThan(largest * 0.06);
    for (const [now, was] of [
      [b.min, a.min],
      [b.max, a.max],
    ])
      expect(now.distanceTo(was)).toBeLessThan(largest * 0.24);
    const [was, now] = [seen(near), seen(far)];
    expect(now.area / was.area).toBeGreaterThan(0.3);
    was.colour.forEach((v, k) =>
      expect(Math.abs(now.colour[k] - v)).toBeLessThan(0.12),
    );
    for (const name of Object.keys(near.attributes))
      expect(far.getAttribute(name).itemSize, name).toBe(
        near.getAttribute(name).itemSize,
      );
  },
);

it('follows a plant fitted to another box, and takes on its sway', () => {
  const near = plantGeometry('caulerpa', 0);
  const p = near.getAttribute('position'),
    motion = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) motion[i * 4] = p.getY(i) ** 2;
  near.setAttribute('plantMotion', new THREE.BufferAttribute(motion, 4));
  const id = plantShapeId(near),
    plain = size(distantShape(id, near)).getSize(new THREE.Vector3());
  near.scale(0.5, 0.8, 0.5);
  near.computeBoundingBox();
  const far = distantShape(id, near),
    fitted = size(far).getSize(new THREE.Vector3()),
    m = far.getAttribute('plantMotion'),
    q = far.getAttribute('position');
  expect(fitted.x / plain.x).toBeCloseTo(0.5, 5);
  expect(fitted.y / plain.y).toBeCloseTo(0.8, 5);
  for (let i = 0; i < q.count; i++) {
    const h = q.getY(i) / 0.8;
    expect(Math.abs(m.getX(i) - h * h)).toBeLessThan(0.25);
    if (h < 0.02) expect(m.getX(i)).toBeLessThan(0.01);
  }
});

it('keeps every stand-in finite and within its own model’s box', () => {
  for (const [id, { v, of, unit }] of Object.entries(DISTANT_SHAPES)) {
    expect(v.length % 3, id).toBe(0);
    for (let i = 0; i < v.length; i++) {
      const k = i % 3,
        slack = 0.13 * Math.hypot(of[3] - of[0], of[4] - of[1], of[5] - of[2]);
      expect(v[i] / (1000 * unit), id).toBeGreaterThanOrEqual(of[k] - slack);
      expect(v[i] / (1000 * unit), id).toBeLessThanOrEqual(of[k + 3] + slack);
    }
  }
});
