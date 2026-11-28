import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rockMaterial } from '../src/environment/shared/RockSurface';
import { facetTerrain } from '../src/environment/shared/TerrainFacets';

/** Pass 024a: the shared faceted rock material. */
describe('Pass 024 rock material', () => {
  it('is flat-shaded, vertex-coloured and matte', () => {
    const m = rockMaterial(0xdfe6ea);
    expect(m.name).toBe('Pass024_rock');
    expect(m.flatShading).toBe(true);
    expect(m.vertexColors).toBe(true);
    expect(m.roughness).toBeCloseTo(0.92);
    expect(m.color.getHex()).toBe(0xdfe6ea);
    m.dispose();
  });
});

describe('Pass 024b faceted terrain', () => {
  it('keeps the shape, flattens normals per facet and blocks the colours', () => {
    const g = new THREE.PlaneGeometry(4, 4, 8, 8);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++)
      p.setZ(i, 0.3 * Math.sin(p.getX(i) * 1.7) * Math.cos(p.getY(i)));
    const colours = new Float32Array(p.count * 3);
    for (let i = 0; i < colours.length; i++) colours[i] = (i % 97) / 97;
    g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    g.computeBoundingBox();
    const before = g.boundingBox!.clone();
    const f = facetTerrain(g);
    f.computeBoundingBox();
    expect(f.boundingBox!.equals(before)).toBe(true);
    expect(f.index).toBeNull();
    const n = f.getAttribute('normal'),
      c = f.getAttribute('color');
    for (let t = 0; t < n.count; t += 3)
      for (let j = 1; j < 3; j++) {
        expect(n.getX(t + j)).toBeCloseTo(n.getX(t), 5);
        expect(c.getX(t + j)).toBe(c.getX(t));
        expect(Math.round(c.getX(t) * 14)).toBeCloseTo(c.getX(t) * 14, 4);
      }
    f.dispose();
  });
});
