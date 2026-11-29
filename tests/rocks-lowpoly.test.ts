import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rockMaterial } from '../src/environment/shared/RockSurface';
import {
  facetTerrain,
  softTerrain,
  terrainSurface,
} from '../src/environment/shared/TerrainFacets';
import {
  createRockGeometry,
  ROCK_FAMILIES,
} from '../src/environment/RockGeometry';
import { rockCollider } from '../src/environment/rockCollider';
import {
  NATURAL_FAMILIES,
  naturalMaterial,
  rockCluster,
  type NaturalFamily,
} from '../src/environment/shared/NaturalMaterials';

/** Pass 024a: the shared rock material (Pass 027B: smoothly shaded soft low-poly stone). */
describe('Pass 024 rock material', () => {
  it('is smoothly shaded, vertex-coloured and matte', () => {
    const m = rockMaterial(0xdfe6ea);
    expect(m.name).toBe('Pass024_rock');
    expect(m.flatShading).toBe(false);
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
    const f = facetTerrain(g, 14);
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

describe('Pass 027B soft terrain', () => {
  const bumpy = () => {
    const g = new THREE.PlaneGeometry(4, 4, 8, 8);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++)
      p.setZ(i, 0.3 * Math.sin(p.getX(i) * 1.7) * Math.cos(p.getY(i)));
    const colours = new Float32Array(p.count * 3);
    for (let i = 0; i < colours.length; i++) colours[i] = (i % 97) / 97;
    g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    return g;
  };

  it('keeps the shape and smooth colours, sharing one normal per position', () => {
    const g = bumpy();
    g.computeBoundingBox();
    const before = g.boundingBox!.clone(),
      source = g.getAttribute('color').array.slice(),
      index = Array.from(g.index!.array);
    const f = softTerrain(g, 0);
    f.computeBoundingBox();
    expect(f.boundingBox!.equals(before)).toBe(true);
    const n = f.getAttribute('normal'),
      c = f.getAttribute('color'),
      p = f.getAttribute('position');
    // Colours are the source's per-vertex gradients, not a per-triangle mean.
    for (let i = 0; i < c.count; i++)
      expect(c.getX(i)).toBeCloseTo(source[index[i] * 3], 6);
    // Every copy of a position carries the same unit normal (no per-facet lighting).
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4);
      const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`,
        j = seen.get(k);
      if (j === undefined) seen.set(k, i);
      else {
        expect(n.getX(i)).toBeCloseTo(n.getX(j), 6);
        expect(n.getY(i)).toBeCloseTo(n.getY(j), 6);
      }
    }
    f.dispose();
  });

  it('keeps only a hint of each facet by default (a broad polygonal character)', () => {
    const smooth = softTerrain(bumpy(), 0),
      hinted = softTerrain(bumpy()),
      a = smooth.getAttribute('normal'),
      b = hinted.getAttribute('normal');
    let moved = 0,
      worst = 0;
    for (let i = 0; i < a.count; i++) {
      const dot =
        a.getX(i) * b.getX(i) + a.getY(i) * b.getY(i) + a.getZ(i) * b.getZ(i);
      if (dot < 0.99999) moved++;
      worst = Math.max(worst, Math.acos(Math.min(1, dot)));
    }
    expect(moved).toBeGreaterThan(0);
    // Gentle: no normal leaves its smooth direction by more than ~10 degrees here.
    expect(worst).toBeLessThan(0.18);
  });

  it('keeps ice crisply faceted and softens natural stone', () => {
    const stone = new THREE.MeshStandardMaterial(),
      ice = new THREE.MeshStandardMaterial();
    ice.userData.hardFacets = true;
    expect(terrainSurface(bumpy(), stone).userData.softTerrain).toBe(true);
    expect(terrainSurface(bumpy(), ice).userData.faceted).toBe(true);
    const glow = new THREE.MeshStandardMaterial({ transparent: true }),
      g = bumpy();
    expect(terrainSurface(g, glow)).toBe(g);
  });
});

describe('Pass 025 faceted tank decorations', () => {
  it('ships reef-props as flat vertex-coloured facets with no images, colliders kept', async () => {
    const { readFileSync } = await import('node:fs');
    const b = readFileSync('public/assets/models/ornaments/reef-props.glb'),
      json = JSON.parse(
        b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'),
      ) as {
        images?: unknown[];
        nodes: { name: string; mesh?: number }[];
        meshes: { primitives: { attributes: Record<string, number> }[] }[];
      };
    expect(json.images ?? []).toHaveLength(0);
    const node = (n: string) => json.nodes.find((x) => x.name === n);
    for (const name of ['Arch_Stone', 'Statue_Stone', 'Bark_And_Bore']) {
      const mesh = json.meshes[node(name)!.mesh!];
      expect(mesh.primitives[0].attributes.COLOR_0, name).toBeDefined();
    }
    expect(
      json.nodes.filter((n) => n.name.startsWith('COLLIDER_')).length,
    ).toBeGreaterThan(50);
    expect(node('DYNAMIC_ChestLid')).toBeDefined();
  });
});

describe('Pass 024c shared rock language', () => {
  it('builds every family as a deterministic designed library stone, inside its own collider', () => {
    for (let family = 0; family < ROCK_FAMILIES.length; family++) {
      const a = createRockGeometry(5000 + family, family),
        b = createRockGeometry(5000 + family, family);
      expect(a.name).toBe(ROCK_FAMILIES[family]);
      expect(Array.from(a.getAttribute('position').array)).toEqual(
        Array.from(b.getAttribute('position').array),
      );
      // Pass 027B: a library stone in its budget (24-1,200 triangles), not a 12-80 facet hull.
      expect(a.userData.softRock).toBe(true);
      const triangles = a.getAttribute('position').count / 3;
      expect(triangles).toBeGreaterThanOrEqual(24);
      expect(triangles).toBeLessThanOrEqual(1200);
      const normal = a.getAttribute('normal');
      for (let i = 0; i < normal.count; i++)
        expect(
          Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)),
        ).toBeCloseTo(1, 3);
      const collider = rockCollider(a, new THREE.Matrix4()),
        p = a.getAttribute('position'),
        v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const gap = Math.min(
          ...collider.planes.map(
            (pl) => pl.offset - (pl.x * v.x + pl.y * v.y + pl.z * v.z),
          ),
        );
        // Every drawn vertex is inside its collider, and the collider is the drawn stone's own
        // convex hull, so it never stands far off the visible rock (no invisible walls).
        expect(gap).toBeGreaterThan(-5e-4);
      }
      collider.planes.forEach((pl) => {
        let nearest = Infinity;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          nearest = Math.min(
            nearest,
            Math.abs(pl.offset - (pl.x * v.x + pl.y * v.y + pl.z * v.z)),
          );
        }
        expect(nearest).toBeLessThan(5e-4);
      });
      a.dispose();
      b.dispose();
    }
  });

  it('gives the families distinct proportions (shelf flat, tall narrow)', () => {
    const size = (f: number) => {
      const g = createRockGeometry(77, f);
      g.computeBoundingBox();
      const s = new THREE.Vector3();
      g.boundingBox!.getSize(s);
      g.dispose();
      return s;
    };
    const shelf = size(4),
      tall = size(5);
    expect(shelf.y / Math.max(shelf.x, shelf.z)).toBeLessThan(0.55);
    expect(tall.y / Math.max(tall.x, tall.z)).toBeGreaterThan(1.3);
  });

  it('groups a cluster: a main mass and seated supporting stones, none floating', () => {
    const g = rockCluster(42, 1.2);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeLessThan(0);
    expect(g.boundingBox!.min.y).toBeGreaterThan(-0.3);
    const c = g.getAttribute('position').count / 3;
    expect(c).toBeGreaterThan(40);
    expect(
      Array.from(rockCluster(42, 1.2).getAttribute('position').array),
    ).toEqual(Array.from(g.getAttribute('position').array));
    g.dispose();
  });

  it('names the natural material families, all smoothly shaded and map-free', () => {
    for (const family of Object.keys(NATURAL_FAMILIES) as NaturalFamily[]) {
      const m = naturalMaterial(family);
      expect(m.flatShading).toBe(false);
      expect(m.map).toBeNull();
      expect(m.normalMap).toBeNull();
      m.dispose();
    }
  });
});

describe('Pass 025b object language', () => {
  it('chamfers a box without changing its size or centre', async () => {
    const { chamferedBox, chamferIfBox } =
      await import('../src/environment/shared/ObjectGeometry');
    const g = chamferedBox(0.8, 0.4, 0.3);
    g.computeBoundingBox();
    const s = new THREE.Vector3();
    g.boundingBox!.getSize(s);
    expect(s.x).toBeCloseTo(0.8, 6);
    expect(s.y).toBeCloseTo(0.4, 6);
    expect(s.z).toBeCloseTo(0.3, 6);
    // 6 faces, 12 edge chamfers and 8 corner facets.
    expect(g.getAttribute('position').count / 3).toBeGreaterThanOrEqual(44);
    const moved = new THREE.BoxGeometry(1, 2, 3).translate(0.5, 1, -2),
      c = chamferIfBox(moved);
    c.computeBoundingBox();
    expect(c.boundingBox!.min.toArray()).toEqual(
      [0, 0, -3.5].map((v) => expect.closeTo(v, 6)),
    );
    const turned = new THREE.BoxGeometry(1, 2, 3).rotateY(0.4);
    expect(chamferIfBox(turned)).toBe(turned);
  });
});

describe('Pass 026 chest garden', () => {
  it('frames the chest from behind and the sides, never across its front approach', async () => {
    const { Aquarium } = await import('../src/environment/Aquarium');
    const { CHEST_GARDEN } = await import('../src/environment/ChestGarden');
    const aquarium = new Aquarium();
    try {
      const garden = aquarium.root.getObjectByName('Chest garden');
      if (!garden) throw Error('no garden');
      // Instanced, like every tank plant (the plant shader reads each instance's origin).
      let tufts = 0;
      garden.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) {
          expect(o.geometry.getAttribute('plantMotion')).toBeDefined();
          tufts += o.count;
        }
      });
      expect(tufts).toBe(CHEST_GARDEN.length);
      // Nothing in front of the chest: every tuft is behind it or well out to a side.
      for (const t of CHEST_GARDEN)
        expect(t.at[1] < 0 || Math.abs(t.at[0]) > 1.3).toBe(true);
      // Plants only: the garden is not a collider (it is drawn, never solid).
      expect(garden.userData.collider).toBeUndefined();
    } finally {
      aquarium.dispose();
    }
  }, 60_000);
});
