import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RemoraRiders } from '../src/environment/shared/RemoraRiders';
import { ReefAsset } from '../validation/ReefAsset';

const asset = new ReefAsset('public/assets/models/creatures/wreck-extras.glb');
/** Bounds of a node at rest (`stroke` undefined) or fully in one of its strokes. */
const bounds = (node: string, stroke?: number) => {
  const p = asset.primitive(node).positions,
    m = stroke === undefined ? undefined : asset.morphPositions(node)[stroke],
    lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) {
    const v = p[i] + (m ? m[i] : 0);
    lo[i % 3] = Math.min(lo[i % 3], v);
    hi[i % 3] = Math.max(hi[i % 3], v);
  }
  return { lo, hi };
};

describe("the wreck's tiger shark and batfish", () => {
  // The space each took before its rebuild (x, y, z in metres), strokes included.
  it.each([
    ['Tiger_Shark', [-1.071, 0.049, -2.6], [1.071, 1.45, 1.7], 0.02],
    ['Batfish', [-0.061, -0.07, -0.19], [0.061, 0.44, 0.14], 0.002],
  ] as const)('%s stays in its earlier space', (node, lo, hi, slack) => {
    for (const stroke of [undefined, 0, 1]) {
      const b = bounds(node, stroke);
      for (let k = 0; k < 3; k++) {
        expect(b.lo[k]).toBeGreaterThan(lo[k] - slack);
        expect(b.hi[k]).toBeLessThan(hi[k] + slack);
      }
      // And fills it: neither shrank.
      expect(b.hi[2] - b.lo[2]).toBeGreaterThan((hi[2] - lo[2]) * 0.95);
      expect(b.hi[1] - b.lo[1]).toBeGreaterThan((hi[1] - lo[1]) * 0.95);
    }
  });
  it.each([
    ['Tiger_Shark', 1200, 2500],
    ['Batfish', 600, 900],
  ] as const)('%s keeps its detail within budget', (node, least, most) => {
    const triangles = asset.primitive(node).indices.length / 3;
    expect(triangles).toBeGreaterThan(least);
    expect(triangles).toBeLessThan(most);
  });
  it.each(['Tiger_Shark', 'Batfish'])(
    '%s sweeps its tail and holds its head still',
    (node) => {
      const p = asset.primitive(node).positions,
        [left, right] = asset.morphPositions(node),
        { lo, hi } = bounds(node),
        length = hi[2] - lo[2];
      let tail = 0;
      for (let i = 0; i < p.length; i += 3) {
        const along = (p[i + 2] - lo[2]) / length;
        if (along < 0.05) tail = Math.max(tail, Math.abs(left[i]));
        if (along > 0.8 && Math.abs(p[i + 1] - (lo[1] + hi[1]) / 2) < 0.1) {
          expect(Math.abs(left[i])).toBeLessThan(length * 0.005);
          expect(Math.abs(right[i])).toBeLessThan(length * 0.005);
        }
      }
      expect(tail).toBeGreaterThan(length * 0.05);
    },
  );
  it("the tiger shark's remora rides on its back, not above it", () => {
    const { positions, indices } = asset.primitive('Tiger_Shark'),
      g = new THREE.BufferGeometry(),
      host = new THREE.Group(),
      world = new THREE.Group();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(Array.from(positions), 3),
    );
    g.setIndex(Array.from(indices));
    const body = new THREE.Mesh(g);
    host.name = 'Tiger shark';
    host.add(body);
    world.add(host);
    const riders = new RemoraRiders(world, ['Tiger shark'], []);
    (riders as unknown as { template: THREE.Mesh }).template = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.46),
    );
    riders.update(1, true, false);
    const seat = host.children[1].position,
      hit = new THREE.Raycaster(
        new THREE.Vector3(seat.x, 5, seat.z),
        new THREE.Vector3(0, -1, 0),
      ).intersectObject(body)[0];
    expect(hit).toBeDefined();
    expect(seat.y).toBeCloseTo(hit.point.y, 3);
  });
});
