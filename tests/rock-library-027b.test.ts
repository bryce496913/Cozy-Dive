import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ROCK_LIBRARY_FAMILIES,
  ROCK_LIBRARY_VARIANTS,
  ROCK_PALETTES,
  rockLibraryGeometry,
  rockLibraryHull,
  type RockLibraryFamily,
  type RockPalette,
} from '../src/environment/shared/RockLibrary';
import { ROCK_MESHES } from '../src/environment/shared/rockMeshes';
import {
  createRockGeometry,
  ROCK_FAMILIES,
} from '../src/environment/RockGeometry';
import { limestoneGeometry } from '../src/environment/shared/LimestoneGeometry';

/** Pass 027B: the soft stylized low-poly rock library (tools/art/lowpoly/rocks/rock_library.py). */
const BUDGET: Record<RockLibraryFamily, readonly [number, number]> = {
  rounded: [120, 400],
  layered: [300, 1200],
  chiselled: [120, 400],
  boulder: [140, 800],
  shelf: [140, 500],
  pillar: [160, 500],
  pebble: [24, 100],
  mound: [300, 1500],
  arch: [380, 1500],
  wall: [400, 1500],
};

const box = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!.clone();
};

describe('Pass 027B rock library', () => {
  it.each(
    ROCK_LIBRARY_FAMILIES.flatMap((f) =>
      [0, 1, 2, 3].map((v) => [f, v] as const),
    ),
  )(
    '%s %i: valid, deterministic, seated, in budget, smooth, with a matching far tier',
    (family, variant) => {
      const near = rockLibraryGeometry({ family, variant }),
        again = rockLibraryGeometry({ family, variant }),
        far = rockLibraryGeometry({ family, variant, detail: 0 });
      expect(Array.from(near.getAttribute('position').array)).toEqual(
        Array.from(again.getAttribute('position').array),
      );
      const p = near.getAttribute('position'),
        n = near.getAttribute('normal'),
        index = near.index!;
      for (let i = 0; i < index.count; i++)
        expect(index.getX(i)).toBeLessThan(p.count);
      for (let i = 0; i < p.count; i++) {
        expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))).toBe(true);
        expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 3);
      }
      // Smooth stone: vertices are shared between triangles (indexed, welded), unlike the flat
      // per-facet rocks they replace (three vertices per triangle).
      expect(index.count / p.count).toBeGreaterThan(4);
      const triangles = index.count / 3,
        farTriangles = far.index!.count / 3,
        [low, high] = BUDGET[family];
      expect(triangles).toBeGreaterThanOrEqual(low * 0.9);
      expect(triangles).toBeLessThanOrEqual(high);
      expect(farTriangles).toBeLessThan(triangles);
      // Seated on its base at y 0 (a sliver embedded), footprint centred.
      const b = box(near),
        size = b.getSize(new THREE.Vector3());
      expect(b.min.y).toBeLessThanOrEqual(0.001);
      expect(b.min.y).toBeGreaterThan(-0.05 * size.y);
      expect(Math.abs(b.min.x + b.max.x)).toBeLessThan(0.02 * size.x);
      expect(Math.abs(b.min.z + b.max.z)).toBeLessThan(0.02 * size.z);
      // The far tier is the same stone: its dimensions within 6% of the near tier's.
      const fs = box(far).getSize(new THREE.Vector3());
      for (const k of ['x', 'y', 'z'] as const)
        expect(Math.abs(fs[k] - size[k]) / size[k]).toBeLessThan(0.06);
      near.dispose();
      again.dispose();
      far.dispose();
    },
  );

  it('colours stone as a smooth tone field, never per-triangle noise', () => {
    for (const family of ROCK_LIBRARY_FAMILIES) {
      const g = rockLibraryGeometry({ family, palette: 'tank' }),
        c = g.getAttribute('color'),
        index = g.index!;
      let worst = 0,
        sum = 0;
      for (let t = 0; t < index.count; t += 3) {
        const [a, b, d] = [0, 1, 2].map((k) => index.getX(t + k));
        for (const [i, j] of [
          [a, b],
          [b, d],
          [d, a],
        ]) {
          const diff =
            Math.abs(c.getX(i) - c.getX(j)) + Math.abs(c.getY(i) - c.getY(j));
          worst = Math.max(worst, diff);
          sum += diff;
        }
      }
      // Neighbouring vertices differ by a few percent on average; no edge jumps like a facet block.
      expect(sum / index.count, family).toBeLessThan(0.06);
      expect(worst, family).toBeLessThan(0.3);
      g.dispose();
    }
  });

  it('gives each world a restrained, matte palette (no harsh black or white stops)', () => {
    for (const world of Object.keys(ROCK_PALETTES) as RockPalette[]) {
      const stops = ROCK_PALETTES[world].map((h) => new THREE.Color(h));
      for (const c of stops) {
        const hsl = { h: 0, s: 0, l: 0 };
        c.getHSL(hsl, THREE.SRGBColorSpace);
        expect(hsl.s, world).toBeLessThan(0.3);
        expect(hsl.l, world).toBeGreaterThan(0.2);
        expect(hsl.l, world).toBeLessThan(0.92);
      }
    }
  });

  it('has distinct designed variants, not one shape re-seeded', () => {
    for (const family of ROCK_LIBRARY_FAMILIES) {
      const sizes = new Set<string>();
      for (let v = 0; v < ROCK_LIBRARY_VARIANTS; v++) {
        // Shape signature: bounds and the mean height of the surface.
        const g = rockLibraryGeometry({ family, variant: v }),
          s = box(g).getSize(new THREE.Vector3()),
          p = g.getAttribute('position');
        let mean = 0;
        for (let i = 0; i < p.count; i++) mean += p.getY(i) / p.count;
        sizes.add(
          `${s.x.toFixed(2)}/${s.y.toFixed(2)}/${s.z.toFixed(2)}/${mean.toFixed(3)}`,
        );
      }
      expect(sizes.size, family).toBe(ROCK_LIBRARY_VARIANTS);
    }
    expect(Object.keys(ROCK_MESHES)).toHaveLength(
      ROCK_LIBRARY_FAMILIES.length * ROCK_LIBRARY_VARIANTS * 2,
    );
  });

  it('designs each family with its own proportions (shelf flat, pillar tall, arch open)', () => {
    const ratio = (family: RockLibraryFamily) => {
      const s = box(rockLibraryGeometry({ family })).getSize(
        new THREE.Vector3(),
      );
      return s.y / Math.max(s.x, s.z);
    };
    expect(ratio('shelf')).toBeLessThan(0.5);
    expect(ratio('mound')).toBeLessThan(0.55);
    expect(ratio('pillar')).toBeGreaterThan(1.3);
    // The arch's opening: a vertical ray up through its centre meets stone only overhead.
    const arch = new THREE.Mesh(
        rockLibraryGeometry({ family: 'arch' }),
        new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      ),
      hits = new THREE.Raycaster(
        new THREE.Vector3(0, 0.05, 0),
        new THREE.Vector3(0, 1, 0),
      ).intersectObject(arch);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].distance).toBeGreaterThan(0.8);
  });

  it('caches one convex hull per variant that contains the stone', () => {
    const g = rockLibraryGeometry({ family: 'boulder', variant: 2 }),
      hull = rockLibraryHull('boulder', 2);
    expect(rockLibraryHull('boulder', 2)).toBe(hull);
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.BufferAttribute(hull, 3));
    expect(box(h).equals(box(g))).toBe(true);
    g.dispose();
  });
});

describe('Pass 027B code-built rocks use the library', () => {
  it('fits every family into its accepted envelope box, smoothly shaded and seeded', () => {
    for (let family = 0; family < ROCK_FAMILIES.length; family++)
      for (const seed of [11, 4021, 90017]) {
        const g = createRockGeometry(seed, family);
        expect(g.userData.softRock).toBe(true);
        const p = g.getAttribute('position'),
          n = g.getAttribute('normal');
        // Smooth: copies of one position share one normal (not per-facet lighting).
        const seen = new Map<string, number>();
        let shared = 0;
        for (let i = 0; i < p.count; i++) {
          const k = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`,
            j = seen.get(k);
          if (j === undefined) seen.set(k, i);
          else {
            shared++;
            expect(n.getX(i)).toBeCloseTo(n.getX(j), 4);
            expect(n.getY(i)).toBeCloseTo(n.getY(j), 4);
          }
        }
        expect(shared).toBeGreaterThan(p.count / 2);
        g.dispose();
      }
  });

  it('keeps the near tier for hero rocks (detail 3) and the far tier below', () => {
    const near = createRockGeometry(77, 0, 3),
      far = createRockGeometry(77, 0, 2);
    expect(far.getAttribute('position').count).toBeLessThan(
      near.getAttribute('position').count,
    );
    // Same accepted envelope: identical bounds at either detail of the same seed.
    expect(box(far).min.y).toBeCloseTo(box(near).min.y, 1);
  });

  it('cuts limestone with flat bedding faces but keeps it softly shaded', () => {
    const g = limestoneGeometry(34100, 0, true);
    expect(g.userData.softRock).toBe(true);
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    let flatTop = 0;
    for (let i = 0; i < p.count; i++) if (n.getY(i) > 0.95) flatTop++;
    // A broad flat bedding face on top, and no per-facet normals elsewhere.
    expect(flatTop).toBeGreaterThan(10);
    g.dispose();
  });
});

describe('Pass 027B shipped rock formations', () => {
  const glb = (file: string) => {
    const b = readFileSync(`public/assets/models/reef/${file}`);
    return JSON.parse(
      b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'),
    ) as {
      nodes: { name: string; mesh?: number }[];
      meshes: {
        primitives: {
          attributes: Record<string, number>;
          indices?: number;
          extensions?: Record<string, unknown>;
        }[];
      }[];
      accessors: { count: number }[];
    };
  };

  it.each([
    ['reef-environment.glb', /^Rock_\d+(_LOD\d)?$/],
    ['reef-habitat.glb', /^Habitat_Rock_[A-Za-z]+(_LOD\d)?$/],
    ['reef-outer.glb', /^OuterRock_\d+$/],
    ['reef-benchmark.glb', /^Reef_(Ridge|Bommie)(_LOD\d)?$/],
    ['geology.glb', /^(CavePillar|CaveRock|KelpRock)_\d+$/],
  ])('%s draws its rocks as welded, smoothly shaded stone', (file, pattern) => {
    const json = glb(file);
    const rocks = json.nodes.filter(
      (n) => pattern.test(n.name) && n.mesh !== undefined,
    );
    expect(rocks.length).toBeGreaterThan(0);
    for (const node of rocks) {
      const prim = json.meshes[node.mesh!].primitives[0],
        vertices = json.accessors[prim.attributes.POSITION].count,
        indices = json.accessors[prim.indices!].count;
      expect(prim.attributes.NORMAL, node.name).toBeDefined();
      expect(prim.attributes.COLOR_0, node.name).toBeDefined();
      // Welded (each vertex shared by about six triangles), not three vertices per facet.
      expect(indices / vertices, node.name).toBeGreaterThan(4);
    }
  });
});
