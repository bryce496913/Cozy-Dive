import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { debrisGeometry } from '../src/environment/shared/Debris';

/** A tube open at both ends, unwelded, as the library's rubble is. */
const source = () =>
  new THREE.CylinderGeometry(0.03, 0.02, 0.07, 6, 2, true)
    .rotateZ(Math.PI / 2)
    .translate(0.01, 0.012, -0.004)
    .toNonIndexed();

/** Signed volume, and how many edges are not shared by exactly two opposed faces. */
function solid(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'),
    index = g.index!,
    edges = new Map<string, number>(),
    [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let volume = 0;
  for (let i = 0; i < index.count; i += 3) {
    const at = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
    a.fromBufferAttribute(p, at[0]);
    b.fromBufferAttribute(p, at[1]);
    c.fromBufferAttribute(p, at[2]);
    volume += a.dot(b.cross(c)) / 6;
    for (let k = 0; k < 3; k++) {
      const from = at[k]!,
        to = at[(k + 1) % 3]!,
        key = `${Math.min(from, to)}-${Math.max(from, to)}`;
      edges.set(key, (edges.get(key) ?? 0) + (from < to ? 1 : -1));
    }
  }
  return {
    volume,
    open: [...edges.values()].filter((sum) => sum !== 0).length,
  };
}

describe('loose shells and rubble', () => {
  it.each(['Shell_2', 'Rubble_0', 'Rubble_1'])(
    '%s is closed, faces outward and fills the box of the piece it replaces',
    (name) => {
      const from = source(),
        g = debrisGeometry(name, from)!,
        { volume, open } = solid(g);
      from.computeBoundingBox();
      expect(open).toBe(0);
      expect(volume).toBeGreaterThan(0);
      for (const side of ['min', 'max'] as const)
        for (const axis of ['x', 'y', 'z'] as const)
          expect(g.boundingBox![side][axis]).toBeCloseTo(
            from.boundingBox![side][axis],
            6,
          );
      expect(g.index!.count / 3).toBeLessThan(200);
      g.dispose();
    },
  );
  it('leaves the clam and the cowrie as they are', () => {
    expect(debrisGeometry('Shell_0', source())).toBeNull();
    expect(debrisGeometry('Shell_1', source())).toBeNull();
  });
});
