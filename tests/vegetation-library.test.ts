import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  anemoneGeometry,
  boundsOf,
  fittedPlant,
  PLANT_FIT_MAX_ANISOTROPY,
  plantGeometry,
  plantKindForNode,
  type PlantKind,
} from '../src/environment/shared/VegetationLibrary';
import {
  VEGETATION_MESHES,
  VEGETATION_VARIANTS,
} from '../src/environment/shared/vegetationMeshes';
import {
  HOST_ANEMONE_BOUNDS,
  hostAnemoneMotion,
} from '../src/creatures/Anemone';
import {
  anemoneColumn,
  anemoneCrown,
} from '../src/environment/kelp/KelpDressing';
import {
  bushyAlgaGeometry,
  strapAlgaGeometry,
} from '../src/environment/shared/LargeLife';

/**
 * Pass 023: the shared faceted aquatic plant and anemone library, authored in Blender
 * (tools/art/lowpoly/vegetation_library.py) and fitted to the templates it replaces.
 */
const KINDS: PlantKind[] = [
  'seagrass',
  'seagrassShort',
  'meadowBlade',
  'caulerpa',
  'redAlga',
  'halimeda',
  'strapAlga',
  'bushyAlga',
];
const colours = (g: THREE.BufferGeometry) => {
  const c = g.getAttribute('color'),
    seen = new Set<string>();
  for (let i = 0; i < c.count; i++)
    seen.add([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(2)).join());
  return seen.size;
};

describe('Pass 023 plant library', () => {
  it('ships every kind and variant, and the anemones', () => {
    for (const k of KINDS)
      for (let v = 0; v < VEGETATION_VARIANTS; v++)
        expect(VEGETATION_MESHES[`${k}_${v}`], `${k}_${v}`).toBeDefined();
    for (const a of ['hostAnemone', 'anemoneColumn', 'anemoneCrown'])
      expect(VEGETATION_MESHES[a]).toBeDefined();
  });

  it.each(KINDS)(
    '%s is deterministic, faceted, colour-blocked and rooted at y 0',
    (kind) => {
      const a = plantGeometry(kind, 41),
        b = plantGeometry(kind, 41);
      expect(Array.from(a.getAttribute('position').array)).toEqual(
        Array.from(b.getAttribute('position').array),
      );
      expect(a.index).toBeNull();
      for (const attr of ['position', 'normal', 'color', 'uv'])
        expect(a.getAttribute(attr).count).toBe(
          a.getAttribute('position').count,
        );
      a.computeBoundingBox();
      expect(a.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(a.boundingBox!.min.y).toBeLessThan(0.05);
      const triangles = a.getAttribute('position').count / 3;
      expect(triangles).toBeGreaterThanOrEqual(100);
      expect(triangles).toBeLessThanOrEqual(2000);
      expect(colours(a)).toBeGreaterThanOrEqual(2);
      expect(colours(a)).toBeLessThanOrEqual(6);
    },
  );

  it('fits a library plant to its template: height and base exactly, proportions kept', () => {
    // Pass 027D: the old exact box fit crushed meadow blades 20-44x flat.
    const flat = new THREE.BoxGeometry(0.03, 1, 0.01);
    flat.translate(0.05, 0.5, -0.02);
    for (const kind of ['meadowBlade', 'caulerpa', 'halimeda'] as const) {
      const g = fittedPlant(kind, 3, flat),
        [x0, y0, z0, x1, y1, z1] = boundsOf(g),
        plain = boundsOf(plantGeometry(kind, 3)),
        sy = (y1 - y0) / (plain[4] - plain[1]),
        sx = (x1 - x0) / (plain[3] - plain[0]),
        sz = (z1 - z0) / (plain[5] - plain[2]);
      expect(y0).toBeCloseTo(0, 4);
      expect(y1).toBeCloseTo(1, 4);
      expect((x0 + x1) / 2).toBeCloseTo(0.05, 4);
      expect((z0 + z1) / 2).toBeCloseTo(-0.02, 4);
      for (const s of [sx, sz]) {
        expect(s / sy).toBeLessThanOrEqual(PLANT_FIT_MAX_ANISOTROPY + 1e-6);
        expect(sy / s).toBeLessThanOrEqual(PLANT_FIT_MAX_ANISOTROPY + 1e-6);
      }
    }
    // A template with natural proportions is still matched exactly.
    const plain = boundsOf(plantGeometry('caulerpa', 3)),
      template = new THREE.BoxGeometry(
        (plain[3] - plain[0]) * 1.2,
        (plain[4] - plain[1]) * 1.1,
        (plain[5] - plain[2]) * 0.9,
      );
    template.translate(0.05, 0.45, -0.02);
    const got = boundsOf(fittedPlant('caulerpa', 3, template)),
      want = boundsOf(template);
    got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 4));
  });

  it('maps every reef-library and composed-section plant template to its kind', () => {
    expect(plantKindForNode('Turtle_Grass_1')).toBe('seagrass');
    expect(plantKindForNode('Habitat_Plant_Grass')).toBe('seagrass');
    expect(plantKindForNode('Habitat_PlantSpot_Grass_')).toBe('seagrass');
    expect(plantKindForNode('Habitat_PlantSpot_GrassShort_')).toBe(
      'seagrassShort',
    );
    expect(plantKindForNode('Meadow_Blade_0')).toBe('meadowBlade');
    expect(plantKindForNode('OuterPlant_blade')).toBe('meadowBlade');
    expect(plantKindForNode('Caulerpa_2')).toBe('caulerpa');
    expect(plantKindForNode('Reef_PlantSpot_Halimeda_')).toBe('halimeda');
    expect(plantKindForNode('Red_Algae_0')).toBe('redAlga');
    expect(plantKindForNode('Habitat_Plant_RedAlga')).toBe('redAlga');
    expect(plantKindForNode('Rock_0')).toBeUndefined();
  });
});

describe('Pass 023 anemones', () => {
  it('builds the host anemone at the authored size, its centre open for the clownfish', () => {
    const g = anemoneGeometry('hostAnemone', HOST_ANEMONE_BOUNDS),
      got = boundsOf(g);
    got.forEach((v, i) => expect(v).toBeCloseTo(HOST_ANEMONE_BOUNDS[i], 4));
    // Above the oral disc, no tentacle crowds the middle: room for the fish to nestle.
    const p = g.getAttribute('position'),
      top = HOST_ANEMONE_BOUNDS[4];
    let crowded = 0;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 0.6 * top && Math.hypot(p.getX(i), p.getZ(i)) < 0.06)
        crowded++;
    expect(crowded).toBe(0);
    expect(colours(g)).toBeGreaterThanOrEqual(3);
  });

  it('anchors the host tentacles and bends their tips, neighbours slightly out of phase', () => {
    const g = hostAnemoneMotion(
        anemoneGeometry('hostAnemone', HOST_ANEMONE_BOUNDS),
      ),
      p = g.getAttribute('position'),
      m = g.getAttribute('anemoneMotion');
    let base = 0,
      tip = 0;
    const phases = new Set<string>();
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0.4) base = Math.max(base, m.getX(i));
      if (p.getY(i) > 0.85) {
        tip = Math.max(tip, m.getX(i));
        phases.add(m.getY(i).toFixed(1));
      }
    }
    expect(base).toBe(0);
    expect(tip).toBeGreaterThan(0.5);
    expect(phases.size).toBeGreaterThan(10);
  });

  it('keeps the kelp and Antarctic anemone column and crown in their frames', () => {
    const column = boundsOf(anemoneColumn()),
      crown = boundsOf(anemoneCrown());
    [-0.09, 0, -0.09, 0.09, 0.091, 0.09].forEach((v, i) =>
      expect(column[i]).toBeCloseTo(v, 3),
    );
    [-0.0933, -0.0053, -0.0933, 0.0933, 0.079, 0.0933].forEach((v, i) =>
      expect(crown[i]).toBeCloseTo(v, 3),
    );
  });
});

describe('Pass 023 large algae (sea cave and Antarctic)', () => {
  it.each([
    ['strap', strapAlgaGeometry],
    ['bushy', bushyAlgaGeometry],
  ] as const)(
    'keeps the %s alga anchored: sway 0 at the holdfast, growing to the tip',
    (_n, build) => {
      const g = build(2, 7, [0.2, 0.15, 0.05], [0.5, 0.4, 0.2]),
        p = g.getAttribute('position'),
        s = g.getAttribute('sway');
      let low = 1,
        high = 0;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) < 0.02) low = Math.min(low, s.getX(i));
        high = Math.max(high, s.getX(i));
      }
      expect(low).toBeLessThan(0.02);
      // The tips sway most (the bushy alga's fronds stop short of its nominal height).
      expect(high).toBeGreaterThan(0.75);
      expect(g.getAttribute('color').count).toBe(p.count);
    },
  );
});
