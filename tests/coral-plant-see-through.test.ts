import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  coralGeometry,
  coralMaterial,
} from '../src/environment/shared/CoralLibrary';

/** Edges with a face on one side only: where a surface is a sheet, not a closed solid. */
function openEdges(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position'),
    point = (i: number) =>
      [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(4)).join(),
    edges = new Map<string, number>();
  for (let i = 0; i + 2 < p.count; i += 3)
    for (let k = 0; k < 3; k++) {
      const key = [point(i + k), point(i + ((k + 1) % 3))].sort().join('/');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  return [...edges.values()].filter((n) => n === 1).length;
}

describe('corals never look see-through', () => {
  it('draws the shared coral surface on both faces', () => {
    const m = coralMaterial();
    expect(m.side).toBe(THREE.DoubleSide);
    expect(m.transparent).toBe(false);
    expect(m.depthWrite).toBe(true);
    m.dispose();
  });

  it('needs to: plates and sponges are open sheets, seen from inside as well as outside', () => {
    // Documents why the surface is double-sided (a single-sided one drew these hollow).
    for (const family of ['plate', 'sponge'] as const) {
      const g = coralGeometry({ family, seed: 1 });
      expect(openEdges(g), family).toBeGreaterThan(0);
      g.dispose();
    }
  });
});
