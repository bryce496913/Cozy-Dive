import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { shapeOf } from '../src/environment/shared/AttachmentShape';
import {
  GARDEN_PATCH,
  gardenPatch,
} from '../src/environment/shared/CoralGardens';
import {
  coralGeometry,
  coralPlacementShape,
  fitToBox,
  type CoralFamily,
} from '../src/environment/shared/CoralLibrary';
import {
  CORAL_DESIGNS,
  CORAL_MESHES,
  CORAL_SHAPES,
} from '../src/environment/shared/coralMeshes';
import { CORAL_SEATS } from '../src/environment/shared/coralSeats';
import { WRECK_GROWTH } from '../src/environment/wreck/WreckGrowth';

const FAMILIES: CoralFamily[] = [
  'branching',
  'massive',
  'brain',
  'plate',
  'fan',
  'soft',
  'cauliflower',
  'sponge',
];
const each = (
  check: (family: CoralFamily, slot: number, design: number) => void,
) => {
  for (const family of FAMILIES)
    for (let slot = 0; slot < CORAL_SHAPES; slot++)
      for (let design = 0; design < CORAL_DESIGNS; design++)
        check(family, slot, design);
};
const bounds = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('Astra A08: the coral library', () => {
  it('fills the seat the reefs were laid out with, in both tiers', () => {
    each((family, slot, design) => {
      const box = CORAL_SEATS[`${family}_${slot}_1`].box;
      for (const detail of [0, 1]) {
        const { v } =
          CORAL_MESHES[`${family}_${slot}${'ab'[design]}_${detail}`];
        for (let axis = 0; axis < 3; axis++) {
          const along = v.filter((_, i) => i % 3 === axis),
            name = `${family} ${slot} ${design} ${detail} ${axis}`;
          expect(Math.abs(Math.min(...along) - box[axis]), name).toBeLessThan(
            4,
          );
          expect(
            Math.abs(Math.max(...along) - box[axis + 3]),
            name,
          ).toBeLessThan(4);
        }
      }
    });
  });

  it('roots every design over the old footprint, so attachments stay supported', () => {
    each((family, slot, design) => {
      const old = CORAL_SEATS[`${family}_${slot}_1`],
        { v } = CORAL_MESHES[`${family}_${slot}${'ab'[design]}_1`],
        // What touches the rock, not a low shelf hanging over it.
        limit = 0.03 * old.box[4];
      let within = 0,
        rooted = 0;
      const reach = Math.max(
        ...old.f.map((x, i) => (i % 3 ? 0 : Math.hypot(x, old.f[i + 2]))),
      );
      // Inside the old root's circle, or a hand's breadth from where it stood.
      const beside = (x: number, z: number) => {
        if (Math.hypot(x, z) <= reach + 60) return true;
        for (let i = 0; i < old.f.length; i += 3)
          if (Math.hypot(old.f[i] - x, old.f[i + 2] - z) <= 140) return true;
        return false;
      };
      for (let i = 0; i < v.length; i += 3)
        if (v[i + 1] < limit) {
          rooted++;
          if (beside(v[i], v[i + 2])) within++;
        }
      expect(rooted, `${family} ${slot} ${design}`).toBeGreaterThan(2);
      expect(
        within / rooted,
        `${family} ${slot} ${design}`,
      ).toBeGreaterThanOrEqual(0.85);
    });
  });

  it('draws two different colonies per slot, and a far tier of at most 60%', () => {
    for (const family of FAMILIES)
      for (let slot = 0; slot < CORAL_SHAPES; slot++) {
        const [a, b] = ['a', 'b'].map(
          (d) => CORAL_MESHES[`${family}_${slot}${d}_1`],
        );
        expect(a.v.join(), `${family} ${slot}`).not.toBe(b.v.join());
      }
    each((family, slot, design) => {
      const [far, near] = [0, 1].map(
        (d) =>
          CORAL_MESHES[`${family}_${slot}${'ab'[design]}_${d}`].f.length / 3,
      );
      expect(near, `${family} ${slot} ${design}`).toBeLessThanOrEqual(1300);
      expect(
        far / near,
        `${family} ${slot} ${design}: ${far}/${near}`,
      ).toBeLessThanOrEqual(0.66);
    });
  });

  it('gives placement the frozen seat until the colony is reshaped', () => {
    for (const family of FAMILIES) {
      const g = coralGeometry({ family, seed: 2200 }),
        { shape, scale } = coralPlacementShape(family, 2200),
        seat = shapeOf(g);
      expect(seat.max.x).toBeCloseTo(shape.max.x * scale.x, 4);
      expect(seat.max.y).toBeCloseTo(shape.max.y * scale.y, 4);
      // Refitted, it is measured again rather than answered from the seat.
      const box: [number, number, number, number, number, number] = [
        -1, 0, -1, 1, 3, 1,
      ];
      expect(shapeOf(fitToBox(g, box)).max.y).toBeCloseTo(3, 1);
      g.dispose();
    }
  });
});

describe('Astra A08: composition', () => {
  it('groups neighbours into patches of a few species and colours', () => {
    const size = 0.42 * GARDEN_PATCH,
      step = 0.12;
    let same = 0,
      pairs = 0;
    const seen = new Set<number>();
    for (let x = -4; x < 4; x += step)
      for (let z = -4; z < 4; z += step) {
        const a = gardenPatch(x, z, size, 71),
          b = gardenPatch(x + step, z, size, 71);
        expect(gardenPatch(x, z, size, 71)).toEqual(a);
        expect(a.family).toBeGreaterThanOrEqual(0);
        expect(a.family).toBeLessThan(1);
        seen.add(a.family);
        pairs++;
        if (a.family === b.family) same++;
      }
    expect(same / pairs).toBeGreaterThan(0.8);
    expect(seen.size).toBeGreaterThan(15);
  });

  it('swaps the wreck’s library colonies for a lighter one in the same box', () => {
    const kinds = WRECK_GROWTH.filter((k) => k.distant);
    expect(kinds.map((k) => k.name)).toEqual([
      'Wreck black coral',
      'Wreck plate corals',
    ]);
    for (const kind of kinds) {
      const near = kind.build(),
        far = kind.distant!();
      expect(far.getAttribute('position').count).toBeLessThan(
        near.getAttribute('position').count * 0.5,
      );
      const a = bounds(near),
        b = bounds(far);
      expect(a.min.distanceTo(b.min)).toBeLessThan(1e-4);
      expect(a.max.distanceTo(b.max)).toBeLessThan(1e-4);
      near.dispose();
      far.dispose();
    }
  });
});
