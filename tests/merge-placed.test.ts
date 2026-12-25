import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { mergePlaced } from '../src/environment/shared/mergePlaced';
import { packAttributes } from '../src/environment/shared/packAttributes';
import {
  coralGeometry,
  coralSize,
  type CoralFamily,
} from '../src/environment/shared/CoralLibrary';

/** Model and performance pass: gardens written in one go are the gardens that were merged. */
const parts = () =>
  (['branching', 'massive', 'plate'] as const).map((family, i) => ({
    geometry: coralGeometry({ family, seed: 40 + i }),
    matrix: new THREE.Matrix4().compose(
      new THREE.Vector3(i * 2, -1, 3 - i),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2 * i, i, 0.1)),
      new THREE.Vector3(1, 0.7 + i * 0.2, 1.1),
    ),
    tint: new THREE.Color(1, 0.8, 0.6),
  }));
/** The way it was done before: a copy of each, transformed, tinted and merged. */
function merged(list: ReturnType<typeof parts>): THREE.BufferGeometry {
  return mergeGeometries(
    list.map(({ geometry, matrix, tint }) => {
      const g = geometry.clone().applyMatrix4(matrix),
        c = g.getAttribute('color');
      for (let i = 0; i < c.count; i++)
        c.setXYZ(i, c.getX(i) * tint.r, c.getY(i) * tint.g, c.getZ(i) * tint.b);
      return g;
    }),
  )!;
}
function furthest(a: THREE.BufferGeometry, b: THREE.BufferGeometry, n: string) {
  const x = a.getAttribute(n),
    y = b.getAttribute(n);
  let most = x.count === y.count ? 0 : Infinity;
  for (let i = 0; i < x.count; i++)
    for (let k = 0; k < 3; k++)
      most = Math.max(
        most,
        Math.abs(x.getComponent(i, k) - y.getComponent(i, k)),
      );
  return most;
}

describe('placed copies merged in one go', () => {
  it('match clones transformed, tinted and merged one by one', () => {
    const list = parts(),
      want = merged(list),
      got = mergePlaced(list, false);
    for (const n of ['position', 'normal', 'color'])
      expect(furthest(want, got, n), n).toBeLessThan(2e-6);
  });
  it('pack normals and colours as packAttributes does', () => {
    const list = parts(),
      want = merged(list),
      got = mergePlaced(list, true);
    packAttributes(want);
    for (const n of ['position', 'normal', 'color']) {
      expect(got.getAttribute(n).array.constructor, n).toBe(
        want.getAttribute(n).array.constructor,
      );
      expect(furthest(want, got, n), n).toBeLessThan(1.01 / 127);
    }
  });
  it('tell every copy its bounds, and carry further attributes', () => {
    const list = parts(),
      boxes: THREE.Box3[] = [];
    list.forEach(({ geometry }, i) =>
      geometry.setAttribute(
        'phase',
        new THREE.BufferAttribute(
          new Float32Array(geometry.getAttribute('position').count).fill(i),
          1,
        ),
      ),
    );
    const got = mergePlaced(list, true, (box) => boxes.push(box.clone())),
      phase = got.getAttribute('phase');
    expect(boxes).toHaveLength(list.length);
    let at = 0;
    list.forEach(({ geometry, matrix }, i) => {
      const own = geometry.clone().applyMatrix4(matrix);
      own.computeBoundingBox();
      expect(boxes[i].min.distanceTo(own.boundingBox!.min)).toBeLessThan(1e-5);
      expect(boxes[i].max.distanceTo(own.boundingBox!.max)).toBeLessThan(1e-5);
      expect(phase.getX(at)).toBe(i);
      at += own.getAttribute('position').count;
    });
  });
});

describe('coral size', () => {
  it('is what the built coral measures, without building it', () => {
    const families: CoralFamily[] = [
      'branching',
      'massive',
      'brain',
      'plate',
      'soft',
      'cauliflower',
      'sponge',
    ];
    for (const family of families)
      for (const seed of [3, 71, 902]) {
        const build = { family, seed },
          g = coralGeometry(build);
        g.computeBoundingBox();
        const size = g.boundingBox!.getSize(new THREE.Vector3());
        expect(
          coralSize(build).distanceTo(size),
          `${family} ${seed}`,
        ).toBeLessThan(1e-5);
      }
  });
});
