import { describe, expect, it } from 'vitest';
import { BLENDER_SMALL_MESHES } from '../src/creatures/lowPoly/blender/smallMeshes';
import { BLENDER_SMALL_MESHES_B7 } from '../src/creatures/lowPoly/blender/smallMeshesB7';
import { BLENDER_SMALL_MESHES_B8 } from '../src/creatures/lowPoly/blender/smallMeshesB8';
import { ReefAsset } from '../validation/ReefAsset';

const library = (name: string) =>
  new ReefAsset(`public/assets/models/creatures/${name}.glb`);
const extent = (p: ArrayLike<number>) => {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], p[i]);
    hi[i % 3] = Math.max(hi[i % 3], p[i]);
  }
  return { lo, hi, size: hi.map((v, k) => v - lo[k]) };
};

describe('miniatures touch-up', () => {
  // Triangles are bounded by how many are drawn at once: worms by the hundred, one pipefish.
  it.each([
    ['christmasTreeWorm', BLENDER_SMALL_MESHES_B8.christmasTreeWorm, 320],
    ['seaButterfly', BLENDER_SMALL_MESHES.seaButterfly, 320],
    ['combJelly', BLENDER_SMALL_MESHES_B7.combJelly, 400],
    ['salp', BLENDER_SMALL_MESHES_B7.salp, 500],
    ['shrimp', BLENDER_SMALL_MESHES_B7.shrimp, 1000],
  ] as const)('%s keeps to its triangle budget', (_, mesh, budget) => {
    const triangles = mesh.position.length / 9;
    expect(triangles).toBeGreaterThan(200);
    expect(triangles).toBeLessThanOrEqual(budget);
  });

  it('the worms stay inside the space their burrows were placed for', () => {
    const { lo, hi } = extent(
      BLENDER_SMALL_MESHES_B8.christmasTreeWorm.position,
    );
    expect(lo[1]).toBeCloseTo(-0.007, 3);
    expect(hi[1]).toBeLessThan(0.058);
    expect(Math.max(-lo[0], hi[0])).toBeLessThan(0.034);
    expect(Math.max(-lo[2], hi[2])).toBeLessThan(0.018);
  });

  it.each([
    ['rare-minis', 'Pikachu_Nudibranch', 1000],
    ['reef-minis', 'Harlequin_Shrimp', 1600],
    ['reef-minis', 'Ghost_Pipefish', 1100],
  ] as const)(
    '%s: %s has its new detail within budget, facing +Z on its foot',
    (file, node, budget) => {
      const mesh = library(file).primitive(node),
        { lo, size } = extent(mesh.positions);
      expect(mesh.indices.length / 3).toBeGreaterThan(600);
      expect(mesh.indices.length / 3).toBeLessThanOrEqual(budget);
      expect(size[2]).toBeGreaterThan(size[0]);
      expect(Math.abs(lo[1])).toBeLessThan(0.003);
    },
  );

  it.each([
    ['ice-minis', 'Glyptonotus_Antarcticus', 6300, 2],
    ['kelp-minis', 'Red_Octopus', 4500, 3],
    ['kelp-minis', 'Weedy_Seadragon', 3700, 2],
    ['cave-minis', 'Wonderpus', 4500, 4],
  ] as const)(
    '%s: %s is lighter and keeps every pose, with no tear between neighbours',
    (file, node, budget, poses) => {
      const asset = library(file),
        mesh = asset.primitive(node),
        morphs = asset.morphPositions(node),
        { size } = extent(mesh.positions),
        largest = Math.max(...size);
      expect(mesh.indices.length / 3).toBeLessThanOrEqual(budget);
      expect(morphs).toHaveLength(poses);
      for (const m of morphs) {
        let moved = 0;
        for (let i = 0; i < m.length; i += 3)
          moved = Math.max(moved, Math.hypot(m[i], m[i + 1], m[i + 2]));
        expect(moved).toBeGreaterThan(0);
        expect(moved).toBeLessThan(largest);
        // Vertices that share a place at rest (a colour seam) must move together.
        const seen = new Map<string, number>();
        for (let i = 0; i < m.length; i += 3) {
          const key = [0, 1, 2]
              .map((k) => mesh.positions[i + k].toFixed(5))
              .join(),
            j = seen.get(key);
          if (j === undefined) seen.set(key, i);
          else
            expect(
              Math.hypot(m[i] - m[j], m[i + 1] - m[j + 1], m[i + 2] - m[j + 2]),
            ).toBeLessThan(largest * 0.02);
        }
      }
    },
  );

  it.each(['Nudibranch_2', 'Nudibranch_3', 'Nudibranch_5'])(
    '%s: the gill plume grows out of the back, not above it',
    (node) => {
      const { positions: p, indices } = library('nudibranchs').primitive(node);
      // Join vertices by place, then find loose parts.
      const parent = new Map<string, string>(),
        find = (a: string): string => {
          let r = a;
          while (parent.get(r) !== r) r = parent.get(r)!;
          return r;
        },
        key = (i: number) =>
          [0, 1, 2].map((k) => Math.round(p[i * 3 + k] * 2e4)).join();
      for (let i = 0; i < p.length / 3; i++) parent.set(key(i), key(i));
      for (let t = 0; t < indices.length; t += 3)
        for (const k of [1, 2])
          parent.set(find(key(indices[t + k])), find(key(indices[t])));
      const parts = new Map<string, number[]>();
      for (let i = 0; i < p.length / 3; i++) {
        const r = find(key(i));
        parts.set(r, [
          ...(parts.get(r) ?? []),
          p[i * 3],
          p[i * 3 + 1],
          p[i * 3 + 2],
        ]);
      }
      const boxes = [...parts.values()].map(extent),
        body = boxes.reduce((a, b) => (b.size[2] > a.size[2] ? b : a)),
        plume = boxes.filter((b) => b !== body && b.hi[2] < -0.05);
      expect(plume.length).toBeGreaterThan(0);
      expect(Math.min(...plume.map((b) => b.lo[1]))).toBeLessThan(
        body.hi[1] - 0.003,
      );
    },
  );
});
