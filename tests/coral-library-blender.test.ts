import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  coralFamilyForNode,
  coralGeometry,
  coralMotion,
  fitToBox,
  type CoralFamily,
} from '../src/environment/shared/CoralLibrary';
import {
  colonyFamily,
  fieldColonies,
  libraryField,
} from '../src/environment/shared/CoralColonies';
import {
  CORAL_DESIGNS,
  CORAL_MESHES,
  CORAL_SHAPES,
} from '../src/environment/shared/coralMeshes';

/**
 * Pass 022 (Blender rebuild): the shared coral library is authored in Blender
 * (tools/art/lowpoly/coral_library.py): eight families, three slots of two designs, near and far tiers with
 * one growth form, in the envelopes the placements were tuned to.
 */
const FAMILIES: CoralFamily[] = [
  'branching',
  'massive',
  'brain',
  'plate',
  'fan',
  'soft',
  // Pass 027A: compact branching coral and tube sponges.
  'cauliflower',
  'sponge',
];
const SEEDS = [2200, 2271, 2342, 4100, 5103, 7300, 9203, 11, 3, 46211];
const size = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!.getSize(new THREE.Vector3());
};
const colours = (g: THREE.BufferGeometry) => {
  const c = g.getAttribute('color'),
    seen = new Set<string>();
  for (let i = 0; i < c.count; i++)
    seen.add([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(2)).join());
  return seen.size;
};

describe('Pass 022 Blender coral library', () => {
  it('ships every family, variant and tier', () => {
    for (const f of FAMILIES)
      for (let v = 0; v < CORAL_SHAPES; v++)
        for (const w of ['a', 'b'].slice(0, CORAL_DESIGNS))
          for (const d of [0, 1])
            expect(
              CORAL_MESHES[`${f}_${v}${w}_${d}`],
              `${f}_${v}${w}_${d}`,
            ).toBeDefined();
  });

  it.each(FAMILIES)(
    '%s is deterministic, faceted, colour-blocked, in budget and seated at y 0',
    (family) => {
      const variants = new Set<string>();
      for (const seed of SEEDS) {
        const a = coralGeometry({ family, seed }),
          b = coralGeometry({ family, seed }),
          far = coralGeometry({ family, seed, detail: 0 });
        variants.add(a.name);
        expect(Array.from(a.getAttribute('position').array)).toEqual(
          Array.from(b.getAttribute('position').array),
        );
        expect(a.index).toBeNull();
        const triangles = a.getAttribute('position').count / 3,
          farTriangles = far.getAttribute('position').count / 3;
        // The art direction's individual-coral range; the far tier is lighter, same form.
        expect(triangles).toBeGreaterThanOrEqual(100);
        // Pass 027A: continuous, softened branching takes up to 1,500 facets (was 1,100).
        expect(triangles).toBeLessThanOrEqual(1600);
        expect(farTriangles).toBeLessThan(triangles);
        a.computeBoundingBox();
        expect(a.boundingBox!.min.y).toBeCloseTo(0, 3);
        expect(colours(a)).toBeGreaterThanOrEqual(2);
        // Pass 022c: soft base-to-tip gradients (quantised) rather than a few flat blocks.
        expect(colours(a)).toBeLessThanOrEqual(96);
        for (const g of [a, b, far]) g.dispose();
      }
      // Seeds spread over the variants: neighbouring colonies differ.
      expect(variants.size).toBeGreaterThanOrEqual(3);
    },
  );

  it('keeps each family and designed shape recognisable by its growth form', () => {
    const shape = (family: CoralFamily, n: number) =>
      size(coralGeometry({ family, seed: 1, shape: n }));
    for (let n = 0; n < 3; n++) {
      // Fans are a thin plane; plates are broad and low.
      const fan = shape('fan', n),
        plate = shape('plate', n);
      expect(fan.z).toBeLessThan(0.3 * fan.x);
      expect(plate.y).toBeLessThan(Math.max(plate.x, plate.z) * 1.05);
    }
    // Staghorn: the tall open colony stands tall; the spreading one is wider than it is tall.
    const tall = shape('branching', 0),
      broad = shape('branching', 1);
    expect(tall.y).toBeGreaterThan(0.6 * Math.max(tall.x, tall.z));
    expect(Math.max(broad.x, broad.z)).toBeGreaterThan(broad.y);
    // Finger leather coral stands up; the mushroom leather coral's cap is wider than its stalk.
    const finger = shape('soft', 1);
    expect(finger.y).toBeGreaterThan(0.6 * Math.max(finger.x, finger.z));
  });

  it('carves brain ridges into the geometry, not only into the colours', () => {
    for (let n = 0; n < 3; n++) {
      const g = coralGeometry({ family: 'brain', seed: 1, shape: n }),
        p = g.getAttribute('position');
      g.computeBoundingBox();
      const b = g.boundingBox!,
        cx = (b.max.x + b.min.x) / 2,
        cz = (b.max.z + b.min.z) / 2,
        rx = (b.max.x - b.min.x) / 2,
        rz = (b.max.z - b.min.z) / 2,
        h = b.max.y;
      // Relative radius over the upper dome: a smooth dome is ~constant; ridges and channels
      // make it vary.
      const rel: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / h;
        if (y < 0.3) continue;
        rel.push(Math.hypot((p.getX(i) - cx) / rx, (p.getZ(i) - cz) / rz, y));
      }
      const mean = rel.reduce((a, v) => a + v, 0) / rel.length,
        sd = Math.sqrt(
          rel.reduce((a, v) => a + (v - mean) ** 2, 0) / rel.length,
        );
      expect(sd, `brain ${n}`).toBeGreaterThan(0.015);
    }
  });

  it('opens real recessed mouths in every tube sponge', () => {
    for (let n = 0; n < 3; n++) {
      const g = coralGeometry({ family: 'sponge', seed: 1, shape: n }),
        p = g.getAttribute('position');
      g.computeBoundingBox();
      const top = g.boundingBox!.max.y;
      // Interior walls: vertices well below a tube's rim but inside it.
      let inner = 0;
      for (let i = 0; i < p.count; i++)
        if (p.getY(i) > 0.3 * top && p.getY(i) < 0.9 * top) inner++;
      expect(inner, `sponge ${n}`).toBeGreaterThan(20);
    }
  });

  it('anchors soft-coral motion at the base and increases it towards the tips', () => {
    const g = coralMotion(
        coralGeometry({ family: 'soft', seed: 2200 }),
        0.05,
        0.7,
      ),
      p = g.getAttribute('position'),
      m = g.getAttribute('plantMotion');
    g.computeBoundingBox();
    const top = g.boundingBox!.max.y;
    let base = 0,
      tip = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0.05) base = Math.max(base, m.getX(i));
      if (p.getY(i) > 0.9 * top) tip = Math.max(tip, m.getX(i));
    }
    expect(base).toBe(0);
    expect(tip).toBeGreaterThan(0.02);
  });

  it('fits a colony exactly to a given box (the wreck perch contract)', () => {
    const g = fitToBox(
      coralGeometry({ family: 'plate', seed: 9203 }),
      [-0.6, -0.05, -0.8, 0.7, 0.8, 0.6],
    );
    g.computeBoundingBox();
    expect(g.boundingBox!.min.toArray()).toEqual(
      [-0.6, -0.05, -0.8].map((v) => expect.closeTo(v, 4)),
    );
    expect(g.boundingBox!.max.toArray()).toEqual(
      [0.7, 0.8, 0.6].map((v) => expect.closeTo(v, 4)),
    );
  });

  it('maps reef-library coral nodes to their families (tank decorations and album cards)', () => {
    expect(coralFamilyForNode('Coral_Massive_0')).toBe('massive');
    expect(coralFamilyForNode('Coral_Branching_1')).toBe('branching');
    expect(coralFamilyForNode('Coral_Plate_0')).toBe('plate');
    expect(coralFamilyForNode('Soft_Coral_0')).toBe('soft');
    expect(coralFamilyForNode('Sea_Fan_0')).toBe('fan');
    expect(coralFamilyForNode('Turtle_Grass_0')).toBeUndefined();
  });

  it('builds the library from designed meshes only (no legacy primitive coral)', () => {
    const source = readFileSync(
      'src/environment/shared/CoralLibrary.ts',
      'utf8',
    );
    for (const primitive of [
      'IcosahedronGeometry',
      'SphereGeometry',
      'CylinderGeometry',
      'taperedBranch',
    ])
      expect(source).not.toContain(primitive);
  });
});

describe('Pass 022 composed-section colonies', () => {
  const blob = (x: number, z: number, w: number, h: number) => {
    const g = new THREE.BoxGeometry(w, h, w, 10, 10, 10).toNonIndexed();
    g.translate(x, h / 2, z);
    return g;
  };
  it('splits a field into its colonies and redraws each in place with the library', () => {
    const parts = [
        blob(0, 0, 0.6, 0.5),
        blob(2, 0, 0.8, 0.2),
        blob(0, 3, 0.4, 0.7),
      ],
      field = new THREE.BufferGeometry();
    const merged = parts.flatMap((g) =>
      Array.from(g.getAttribute('position').array),
    );
    field.setAttribute('position', new THREE.Float32BufferAttribute(merged, 3));
    const colonies = fieldColonies(field);
    expect(colonies).toHaveLength(3);
    // A flat massive colony is a plate; a tall one a massive or brain colony.
    const flat = colonies.find(
      (c) => c.box.getSize(new THREE.Vector3()).y < 0.3,
    )!;
    expect(colonyFamily('Massive', flat.box, 1)).toBe('plate');
    const g = libraryField(colonies, 'Massive', 6100, 1);
    g.computeBoundingBox();
    // Every colony is redrawn over its own footprint.
    expect(g.boundingBox!.min.x).toBeLessThan(-0.2);
    expect(g.boundingBox!.max.x).toBeGreaterThan(2.2);
    expect(g.boundingBox!.max.z).toBeGreaterThan(3.1);
    expect(g.getAttribute('color').count).toBe(
      g.getAttribute('position').count,
    );
    g.dispose();
  });
});

describe('Pass 026b natural coral placement', () => {
  it('keeps colony proportions, caps colony size, and shares a palette within a patch', async () => {
    const { MAX_COLONY_SPAN, patchVariant, CORAL_PATCH } =
      await import('../src/environment/shared/CoralColonies');
    // A wide, low old footprint gets a natural-sized colony, not a stretched one.
    const box = new THREE.Box3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(3, 0.9, 2.4),
    );
    const g = libraryField([{ box }], 'Massive', 500, 1),
      s = size(g);
    expect(Math.max(s.x, s.z)).toBeLessThanOrEqual(MAX_COLONY_SPAN + 0.02);
    // Neighbours in one patch share a palette.
    const a = patchVariant(0.2, 0.3, 140014),
      b = patchVariant(CORAL_PATCH - 0.3, CORAL_PATCH - 0.2, 140014);
    expect(a).toBe(b);
    const seen = new Set<number>();
    for (let i = 0; i < 12; i++)
      seen.add(patchVariant(i * CORAL_PATCH + 0.5, 0.5, 140014));
    expect(seen.size).toBeGreaterThan(1);
    g.dispose();
  });
});
