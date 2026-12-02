import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { coreFishGeometry } from '../src/fish/lowPoly/model';
import { CORE_FISH } from '../src/fish/lowPoly/designs';
import {
  ANCHORED_FISH_PARTS,
  anchoredFishGeometry,
  anchoredFishGeometryCoded,
} from '../src/fish/lowPoly/anchored';
import { lionBody, lionProfile } from '../src/environment/cave/CaveVisitors';
import { morayTubeGeometry } from '../src/creatures/Moray';
import { morayHeadParts } from '../src/creatures/MorayHead';
import { BLENDER_MORAY_MESHES } from '../src/fish/lowPoly/blender/fishMeshes';

/**
 * Pass B6: firefish, bumphead parrotfish, seahorse, frogfish and the cave lionfish are authored in
 * Blender (tools/art/lowpoly/fish_anchored.py) and keep the contracts of the code-built shapes
 * they replace: the same poses, pivots, profile and attributes, in the faceted low-poly style.
 */
const box = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};
function colours(g: THREE.BufferGeometry): number {
  const c = g.getAttribute('color'),
    seen = new Set<string>();
  for (let i = 0; i < c.count; i++)
    seen.add([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(3)).join());
  return seen.size;
}

describe('Pass B6 Blender core fish', () => {
  it.each(['firefish-goby', 'parrotfish'] as const)(
    '%s is faceted, to its design length, head towards +X, with every core fish pose',
    (id) => {
      const g = coreFishGeometry(id),
        d = CORE_FISH[id],
        b = box(g),
        size = b.getSize(new THREE.Vector3());
      expect(g.index).toBeNull();
      const triangles = g.getAttribute('position').count / 3;
      expect(triangles).toBeGreaterThan(150);
      expect(triangles).toBeLessThan(1200);
      expect(colours(g)).toBeGreaterThanOrEqual(4);
      expect(colours(g)).toBeLessThanOrEqual(12);
      expect(g.getAttribute('uv').count).toBe(g.getAttribute('position').count);
      // Nose to tail tip close to the design length, the head forward.
      expect(size.x / d.length).toBeGreaterThan(0.95);
      expect(size.x / d.length).toBeLessThan(1.1);
      expect(b.max.x).toBeGreaterThan(0.45 * d.length);
      const morphs = g.morphAttributes.position ?? [],
        poses = morphs.map((a) => a.name);
      expect(poses).toEqual([
        'Stroke_Left',
        'Stroke_Right',
        'Fin_Left',
        'Fin_Right',
      ]);
      // The tail sweeps sideways and the pectoral fins (outboard of the body) beat.
      const [stroke, , fin] = morphs;
      let sz = 0,
        fy = 0;
      for (let i = 0; i < stroke.count; i++) {
        sz += Math.abs(stroke.getZ(i));
        fy += Math.abs(fin.getY(i));
      }
      expect(sz).toBeGreaterThan(0);
      expect(fy).toBeGreaterThan(0);
      g.dispose();
    },
  );

  it('gives the firefish a tall, thin first dorsal and the bumphead its forehead and beak', () => {
    const fire = coreFishGeometry('firefish-goby'),
      fb = box(fire);
    // The pennant stands well above the body's depth.
    expect(fb.max.y).toBeGreaterThan(
      CORE_FISH['firefish-goby'].depth * CORE_FISH['firefish-goby'].length,
    );
    const bump = coreFishGeometry('parrotfish'),
      p = bump.getAttribute('position'),
      L = CORE_FISH.parrotfish.length;
    let foreheadTop = -Infinity,
      beakTip = -Infinity;
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) > 0.3 * L) foreheadTop = Math.max(foreheadTop, p.getY(i));
      beakTip = Math.max(beakTip, p.getX(i));
    }
    expect(foreheadTop).toBeGreaterThan(0.2 * L);
    expect(beakTip).toBeGreaterThan(0.53 * L);
    fire.dispose();
    bump.dispose();
  });
});

describe('Pass B6 Blender seahorse and frogfish parts', () => {
  it.each(ANCHORED_FISH_PARTS)(
    '%s keeps the coded part’s place and size in its pivot space',
    (name) => {
      const g = anchoredFishGeometry(name),
        old = anchoredFishGeometryCoded(name),
        a = box(g),
        b = box(old),
        sa = a.getSize(new THREE.Vector3()),
        sb = b.getSize(new THREE.Vector3()),
        largest = Math.max(sb.x, sb.y, sb.z);
      expect(
        a
          .getCenter(new THREE.Vector3())
          .distanceTo(b.getCenter(new THREE.Vector3())),
      ).toBeLessThan(0.2 * largest);
      const ratio = Math.max(sa.x, sa.y, sa.z) / largest;
      expect(ratio).toBeGreaterThan(0.75);
      expect(ratio).toBeLessThan(1.35);
      for (const attr of ['position', 'normal', 'color', 'uv'])
        expect(g.getAttribute(attr).count).toBe(
          g.getAttribute('position').count,
        );
      g.dispose();
      old.dispose();
    },
  );

  it('gives both animals readable eyes and solid, closed bodies', () => {
    for (const name of ['HorseBody', 'FrogBody'] as const) {
      const g = anchoredFishGeometry(name);
      // Eyes, body and its markings: several solid colour blocks.
      expect(colours(g)).toBeGreaterThanOrEqual(4);
      // Closed faceted volumes: every edge is shared by two faces (no open, see-through sheets).
      const p = g.getAttribute('position'),
        key = (i: number) =>
          [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(4)).join(),
        edges = new Map<string, number>();
      for (let t = 0; t < p.count; t += 3)
        for (const [i, j] of [
          [t, t + 1],
          [t + 1, t + 2],
          [t + 2, t],
        ]) {
          const e = [key(i), key(j)].sort().join('|');
          edges.set(e, (edges.get(e) ?? 0) + 1);
        }
      const open = [...edges.values()].filter((n) => n < 2).length;
      expect(open / edges.size).toBeLessThan(0.02);
      g.dispose();
    }
  });
});

describe('Pass B6 Blender lionfish', () => {
  it('follows the profile its spines and fans are posed against, facing +Z', () => {
    const g = lionBody(),
      b = box(g),
      [back] = lionProfile(0.02);
    expect(b.max.z).toBeGreaterThan(0.13);
    expect(b.max.z).toBeLessThan(0.16);
    expect(b.min.z).toBeLessThan(-0.25);
    // The back reaches the profile's crown (the brow tentacles rise above it).
    expect(b.max.y).toBeGreaterThan(back);
    expect(colours(g)).toBeGreaterThanOrEqual(4);
    expect(g.getAttribute('normal').count).toBe(
      g.getAttribute('position').count,
    );
    g.dispose();
  });
});

describe('Pass B6b Blender moray', () => {
  it('builds the body in tube space: cross-section in x/y, morayT along z, plain olive facets', () => {
    const g = morayTubeGeometry(BLENDER_MORAY_MESHES.morayTube),
      b = box(g),
      t = g.getAttribute('morayT');
    expect(b.min.z).toBeCloseTo(0, 2);
    expect(b.max.z).toBeCloseTo(1, 2);
    // The thickest ring matches the code tube's radius (0.169 m at the head end).
    expect(b.max.x).toBeGreaterThan(0.15);
    expect(b.max.x).toBeLessThan(0.18);
    for (let i = 0; i < t.count; i++)
      expect(t.getX(i)).toBeCloseTo(g.getAttribute('position').getZ(i), 5);
    // A giant moray: olive all over (a paler throat and belly), no pattern.
    // Creature remake: charcoal and slate bands, a pale throat, each in three facet steps.
    expect(colours(g)).toBeGreaterThanOrEqual(2);
    expect(colours(g)).toBeLessThanOrEqual(9);
    g.dispose();
  });

  it('gives the head and jaw faceted skins, eyes and teeth in a light mesh', () => {
    const parts = morayHeadParts(),
      all = [parts.headSkin, ...parts.head, parts.jawSkin, ...parts.jaw];
    const triangles = all.reduce(
      (n, g) => n + g.getAttribute('position').count / 3,
      0,
    );
    expect(triangles).toBeGreaterThan(300);
    expect(triangles).toBeLessThan(2000);
    // Eyes, teeth, nostrils and gills are their own colours on the detail mesh.
    expect(colours(parts.head[0])).toBeGreaterThanOrEqual(4);
    // The snout reaches the head frame's tip; the jaw sits behind its hinge.
    expect(box(parts.headSkin).max.z).toBeGreaterThan(0.33);
    expect(box(parts.jawSkin).min.z).toBeGreaterThan(-0.12 + 0.07 - 0.01);
    all.forEach((g) => g.dispose());
  });
});
