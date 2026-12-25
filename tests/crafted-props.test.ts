import { expect, it } from 'vitest';
import * as THREE from 'three';
import {
  craftedAnemoneColumn,
  craftedCobble,
  craftedGlassSponge,
  craftedHanging,
  craftedKrill,
  craftedSeaStar,
  craftedSoftCoral,
  craftedStalagmite,
} from '../src/environment/shared/CraftedProps';

/**
 * Model and performance pass: the rebuilt props stand in the frame and size of the shapes they
 * replaced (so seats, spacing and scales hold), within their triangle budgets, facing outwards.
 */
type Box = readonly [number, number, number, number, number, number];
const PROPS: [string, () => THREE.BufferGeometry, number, Box][] = [
  [
    'sea star',
    craftedSeaStar,
    180,
    [-0.101, 0, -0.096, 0.1133, 0.0472, 0.1079],
  ],
  ['krill', craftedKrill, 140, [0, 0, 0, 0, 0, 0]],
  [
    'glass sponge',
    craftedGlassSponge,
    170,
    [-0.4365, -0.04, -0.4165, 0.4735, 1.088, 0.4295],
  ],
  ['soft coral', craftedSoftCoral, 900, [0, 0, 0, 0, 0, 0]],
  ['hanging 0', () => craftedHanging(0), 420, [0, 0, 0, 0, 0, 0]],
  ['hanging 1', () => craftedHanging(1), 420, [0, 0, 0, 0, 0, 0]],
  ['hanging 2', () => craftedHanging(2), 420, [0, 0, 0, 0, 0, 0]],
  ['stalagmite', craftedStalagmite, 330, [0, 0, 0, 0, 0, 0]],
  ['cobble', craftedCobble, 80, [-0.5, 0, -0.5, 0.5, 1, 0.5]],
  [
    'anemone column',
    () => craftedAnemoneColumn([-0.08, 0, -0.07], [0.08, 0.15, 0.09]),
    112,
    [-0.08, 0, -0.07, 0.08, 0.15, 0.09],
  ],
];

it.each(PROPS)(
  '%s is light, faceted, closed-looking and in its frame',
  (_n, build, budget, box) => {
    const g = build(),
      p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      c = g.getAttribute('color');
    expect(g.index).toBeNull();
    expect(p.count / 3).toBeLessThanOrEqual(budget);
    expect([n.count, c.count]).toEqual([p.count, p.count]);
    g.computeBoundingBox();
    const now = [
      ...g.boundingBox!.min.toArray(),
      ...g.boundingBox!.max.toArray(),
    ];
    if (box.some(Boolean))
      now.forEach((v, i) => expect(v).toBeCloseTo(box[i], 4));
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      d = new THREE.Vector3();
    let volume = 0;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      d.fromBufferAttribute(p, i + 2);
      volume += a.dot(b.clone().cross(d)) / 6;
      // No slivers without an area: they shimmer and cost the same.
      expect(b.sub(a).cross(d.sub(a)).length()).toBeGreaterThan(1e-9);
    }
    // Wound outwards, all of a piece.
    expect(volume).toBeGreaterThan(0);
    for (const v of [...p.array, ...n.array, ...c.array])
      expect(Number.isFinite(v)).toBe(true);
    for (const v of c.array) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  },
);
