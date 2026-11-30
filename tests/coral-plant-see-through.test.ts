import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  coralGeometry,
  coralMaterial,
} from '../src/environment/shared/CoralLibrary';

/** Signed volume of a triangle soup: negative when its faces wind inwards. */
function signedVolume(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position'),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  let v = 0;
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    v += a.dot(b.cross(c)) / 6;
  }
  return v;
}

describe('corals never look see-through', () => {
  it('draws the shared coral surface on both faces', () => {
    const m = coralMaterial();
    expect(m.side).toBe(THREE.DoubleSide);
    expect(m.transparent).toBe(false);
    expect(m.depthWrite).toBe(true);
    m.dispose();
  });

  it('needs to: some authored plate shapes wind inwards, and sponges are open-mouthed', () => {
    // Documents why the surface is double-sided (a single-sided one drew these hollow).
    const plate = coralGeometry({ family: 'plate', seed: 1 });
    expect(signedVolume(plate)).toBeLessThan(0);
    plate.dispose();
  });
});
