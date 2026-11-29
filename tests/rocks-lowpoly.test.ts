import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { rockMaterial } from '../src/environment/shared/RockSurface';
import { facetTerrain } from '../src/environment/shared/TerrainFacets';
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
  it('builds every family as deterministic broad flat planes, its own collider', () => {
    for (let family = 0; family < ROCK_FAMILIES.length; family++) {
      const a = createRockGeometry(5000 + family, family),
        b = createRockGeometry(5000 + family, family);
      expect(a.name).toBe(ROCK_FAMILIES[family]);
      expect(Array.from(a.getAttribute('position').array)).toEqual(
        Array.from(b.getAttribute('position').array),
      );
      const triangles = a.getAttribute('position').count / 3;
      expect(triangles).toBeGreaterThanOrEqual(12);
      expect(triangles).toBeLessThan(80);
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
        // Every drawn vertex is on the collider surface: no invisible walls, no soft rock.
        expect(gap).toBeGreaterThan(-1e-5);
        expect(gap).toBeLessThan(1e-5);
      }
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

  it('names the natural material families, all flat and map-free', () => {
    for (const family of Object.keys(NATURAL_FAMILIES) as NaturalFamily[]) {
      const m = naturalMaterial(family);
      expect(m.flatShading).toBe(true);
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
