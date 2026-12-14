import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  packAttributes,
  packLargeGeometry,
} from '../src/environment/shared/packAttributes';

function soup(vertices: number, colour: (i: number) => number) {
  const g = new THREE.BufferGeometry(),
    p = new Float32Array(vertices * 3),
    n = new Float32Array(vertices * 3),
    c = new Float32Array(vertices * 3);
  for (let i = 0; i < vertices; i++) {
    const a = i * 0.37;
    p.set([i, i * 0.5, -i], i * 3);
    n.set([Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6], i * 3);
    c.set([colour(i), colour(i + 1), colour(i + 2)], i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return { g, p, n, c };
}

describe('packAttributes (iPhone memory)', () => {
  it('stores normals and unit colours as 8-bit values that read back the same', () => {
    const { g, p, n, c } = soup(200, (i) => (i % 17) / 16);
    const saved = packAttributes(g);
    expect(g.getAttribute('normal').array).toBeInstanceOf(Int8Array);
    expect(g.getAttribute('color').array).toBeInstanceOf(Uint8Array);
    // Positions are untouched: collision and raycasts read them.
    expect(g.getAttribute('position').array).toBe(p);
    const normal = g.getAttribute('normal'),
      colour = g.getAttribute('color');
    for (let i = 0; i < 200; i++) {
      expect(normal.getX(i)).toBeCloseTo(n[i * 3], 1);
      expect(normal.getY(i)).toBeCloseTo(n[i * 3 + 1], 1);
      expect(Math.abs(colour.getX(i) - c[i * 3])).toBeLessThan(0.003);
    }
    // 9 of every 12 bytes saved for both attributes.
    expect(saved).toBe(200 * 3 * 3 * 2);
  });
  it('keeps tints beyond 0..1 as half floats', () => {
    const { g } = soup(50, (i) => (i % 5) * 0.4 - 0.3);
    packAttributes(g);
    const colour = g.getAttribute('color');
    expect(colour).toBeInstanceOf(THREE.Float16BufferAttribute);
    expect(colour.getX(4)).toBeCloseTo(1.3, 2);
    expect(colour.getX(0)).toBeCloseTo(-0.3, 2);
  });
  it('packs once: a second call changes nothing', () => {
    const { g } = soup(20, () => 0.5);
    packAttributes(g);
    const normal = g.getAttribute('normal');
    expect(packAttributes(g)).toBe(0);
    expect(g.getAttribute('normal')).toBe(normal);
  });
  it('packs only meshes at or above the size floor', () => {
    const big = soup(100, () => 0.5).g,
      small = soup(99, () => 0.5).g,
      root = new THREE.Group();
    root.add(
      new THREE.Mesh(big, new THREE.MeshBasicMaterial()),
      new THREE.Mesh(big, new THREE.MeshBasicMaterial()),
      new THREE.Mesh(small, new THREE.MeshBasicMaterial()),
    );
    packLargeGeometry(root, 100);
    expect(big.getAttribute('normal').array).toBeInstanceOf(Int8Array);
    expect(small.getAttribute('normal').array).toBeInstanceOf(Float32Array);
  });
});
