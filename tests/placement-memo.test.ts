import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ATTACHMENT_PROFILES,
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
  placeAsset,
  type AttachmentRequest,
} from '../src/environment/shared/SurfaceAttachment';
import {
  PlacementMemo,
  surfacePrint,
} from '../src/environment/shared/PlacementMemo';
import { drain } from '../src/environment/shared/AttachmentPlacement';
import { packPlacements } from '../tools/build/packPlacements';
import {
  unpackPlacements,
  type Settled,
} from '../src/environment/shared/PackedPlacements';

/** Astra A13: growth put back from memory is the growth that was worked out. */
// Both sides, as the surface query itself sees them.
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
/** Fresh meshes for each visit, as a rebuilt place has. */
const terrain = (bump = 0) => {
  const g = new THREE.PlaneGeometry(12, 12, 40, 40).rotateX(-Math.PI / 2),
    p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++)
    p.setY(i, 0.12 * Math.sin(p.getX(i) + bump) * Math.cos(p.getZ(i) * 0.8));
  const floor = new THREE.Mesh(g, material),
    rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 3), material);
  rock.position.set(2, 0.2, -1);
  for (const m of [floor, rock]) m.updateMatrixWorld(true);
  return { floor, rock };
};
const requests = (count: number): AttachmentRequest[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `coral-${i}`,
    profile: ATTACHMENT_PROFILES[i % 3 ? 'massive' : 'branching'],
    x: 0.68 * Math.sqrt(i) * Math.sin(i * 2.4),
    z: 0.68 * Math.sqrt(i) * Math.cos(i * 2.4),
    top: 6,
    span: 0.3 + (i % 4) * 0.12,
    height: 0.4,
    yaw: i,
    reach: 0.4,
  }));
function visit(
  memo?: PlacementMemo,
  options: { bump?: number; stopAfter?: number; settle?: boolean } = {},
) {
  const { floor, rock } = terrain(options.bump),
    query = new SurfaceQuery([], memo);
  query.add({ mesh: floor, kind: 'rock', id: `floor#${floor.id}` });
  query.add({ mesh: rock, kind: 'rock', id: `rock#${rock.id}` });
  if (options.settle) drain(query.settle(0));
  const index = new OccupancyIndex(),
    report = new PlacementReport(),
    list = requests(60).slice(0, options.stopAfter),
    placed = list.map(
      (r) =>
        placeAsset([r, { ...r, span: r.span * 0.8 }], query, index, report)
          ?.record,
    ),
    ray = query.once([0.3, 5, 0.2], () => query.below(0.3, 0.2, 5, 9)?.point.y),
    // What a later animal or colony would find in the way.
    room = requests(60).map((r) =>
      placeAsset(
        [{ ...r, id: `later-${r.id}` }],
        query,
        index,
      )?.record.position.toArray(),
    );
  const result = {
    placed: placed.map(
      (r) =>
        r && {
          ...r,
          support: r.support.split('#')[0],
          matrix: r.matrix.toArray(),
          position: r.position.toArray(),
          contact: r.contact.toArray(),
          normal: r.normal.toArray(),
          quaternion: r.quaternion.toArray(),
          direction: r.direction.toArray(),
        },
    ),
    ray,
    room,
    report: JSON.stringify(report),
    // The support named is this visit's mesh, not the last one's.
    current: placed.every(
      (r) => !r || [`floor#${floor.id}`, `rock#${rock.id}`].includes(r.support),
    ),
  };
  query.dispose();
  return result;
}

describe('Astra A13 placement memory', () => {
  it('puts back exactly what was worked out, without casting again', () => {
    const memo = new PlacementMemo(),
      plain = visit(),
      first = visit(memo);
    expect(plain.placed.filter(Boolean).length).toBeGreaterThan(20);
    expect(first).toEqual(plain);
    expect(memo.replayed).toBe(0);
    const again = visit(memo);
    expect(again).toEqual(plain);
    expect(again.current).toBe(true);
    expect(memo.recorded).toBe(0);
    expect(memo.replayed).toBeGreaterThan(100);
  });
  it('works everything out afresh when a surface has changed', () => {
    const memo = new PlacementMemo();
    visit(memo);
    expect(visit(memo, { bump: 0.4 })).toEqual(visit(undefined, { bump: 0.4 }));
    expect(memo.replayed).toBe(0);
    // And remembers the new one.
    visit(memo, { bump: 0.4 });
    expect(memo.recorded).toBe(0);
  });
  it('continues from a different or abandoned visit without trusting the rest', () => {
    const memo = new PlacementMemo();
    visit(memo, { stopAfter: 25 });
    expect(visit(memo)).toEqual(visit());
    expect(memo.replayed).toBeGreaterThan(20);
    expect(memo.recorded).toBeGreaterThan(20);
  });
  it('lets only one build at a time use it', () => {
    const memo = new PlacementMemo(),
      one = new SurfaceQuery([], memo),
      two = new SurfaceQuery([], memo);
    expect(one.memo).toBe(memo);
    expect(two.memo).toBeUndefined();
    one.dispose();
    two.dispose();
    const three = new SurfaceQuery([], memo);
    expect(three.memo).toBe(memo);
    three.dispose();
  });
  it('lays surfaces out in slices to the same result', () => {
    expect(visit(undefined, { settle: true })).toEqual(visit());
  });
  it('prints a surface by its shape, place and instances', () => {
    const { floor } = terrain(),
      print = surfacePrint(floor, 'sand');
    expect(surfacePrint(terrain().floor, 'sand')).toBe(print);
    expect(surfacePrint(floor, 'rock')).not.toBe(print);
    floor.position.x = 1e-4;
    floor.updateMatrixWorld(true);
    expect(surfacePrint(floor, 'sand')).not.toBe(print);
  });
});

describe('growth shipped with its place', () => {
  const solve = () => {
    const memo = new PlacementMemo(),
      result = visit(memo);
    return { memo, result, packed: packPlacements(memo.contents()) };
  };
  /** Largest distance between where two visits put things. */
  const apart = (
    a: ReturnType<typeof visit>['placed'],
    b: ReturnType<typeof visit>['placed'],
  ) =>
    Math.max(
      ...a.map((r, i) =>
        r
          ? Math.max(
              ...r.matrix.map((v, k) =>
                Math.abs(v - (b[i]?.matrix[k] ?? Infinity)),
              ),
            )
          : b[i]
            ? Infinity
            : 0,
      ),
    );

  it('is read back whole on a first visit, where it was worked out', () => {
    const { memo, result, packed } = solve(),
      shipped = new PlacementMemo(packed),
      first = visit(shipped);
    expect(shipped.recorded).toBe(0);
    expect(shipped.replayed).toBe(memo.size);
    expect(first.current).toBe(true);
    expect(first.placed.map((r) => r?.support)).toEqual(
      result.placed.map((r) => r?.support),
    );
    expect(apart(result.placed, first.placed)).toBeLessThan(1e-3);
    expect(first.ray).toBeCloseTo(result.ray!, 6);
    // Smaller than the numbers it stands for.
    expect(packed.length).toBeLessThan(memo.size * 12);
  });
  it('is given up for the real answer when the place has changed since', () => {
    const { packed } = solve(),
      stale = new PlacementMemo(packed);
    expect(visit(stale, { bump: 0.4 })).toEqual(
      visit(undefined, { bump: 0.4 }),
    );
    expect(stale.replayed).toBe(0);
    // A part that still fits is kept, and the rest worked out.
    const cut = new PlacementMemo();
    visit(cut, { stopAfter: 25 });
    const partly = new PlacementMemo(packPlacements(cut.contents())),
      whole = visit(partly);
    expect(partly.replayed).toBeGreaterThan(20);
    expect(partly.recorded).toBeGreaterThan(20);
    expect(apart(solve().result.placed, whole.placed)).toBeLessThan(1e-3);
  });
  it('keeps every measurement and slope through packing', () => {
    const seat = (i: number): Settled => {
        const n = new THREE.Vector3(
          Math.sin(i * 1.3),
          Math.cos(i * 0.7),
          Math.sin(i * 2.9),
        ).normalize();
        return {
          last: 'noSurface',
          attempts: (i % 7) + 1,
          seat: {
            attempt: i % 7,
            support: i * 11,
            distance: i / 13,
            normal: n.toArray(),
          },
        };
      },
      values = [
        undefined,
        0,
        -3.25,
        41.5,
        { last: 'slope', attempts: 9, reasons: { noSurface: 8, slope: 1 } },
        ...Array.from({ length: 300 }, (_, i) => seat(i)),
      ],
      { values: back, keys } = unpackPlacements(
        packPlacements({
          surfaces: [5],
          keys: values.map((_, i) => i),
          values,
        }),
      );
    expect(keys).toHaveLength(values.length);
    expect(back.slice(0, 4)).toEqual([undefined, 0, -3.25, 41.5]);
    expect(back[4]).toEqual({ last: 'slope', attempts: 9 });
    for (let i = 0; i < 300; i++) {
      const want = seat(i).seat!,
        got = (back[i + 5] as Settled).seat!;
      expect(got.attempt).toBe(want.attempt);
      expect(got.support).toBe(want.support);
      expect(Math.abs(got.distance - want.distance)).toBeLessThan(1 / 16000);
      const dot = got.normal.reduce((s, v, k) => s + v * want.normal[k], 0);
      expect(Math.acos(Math.min(1, dot))).toBeLessThan(1.2e-3);
    }
  });
});

describe('Astra A13 long rays', () => {
  it('meet the same surface whether or not they start inside its box', () => {
    const { floor, rock } = terrain(),
      query = new SurfaceQuery([
        { mesh: floor, kind: 'sand', id: 'floor' },
        { mesh: rock, kind: 'rock', id: 'rock' },
      ]),
      caster = new THREE.Raycaster();
    let met = 0,
      missed = 0;
    for (let i = 0; i < 4000; i++) {
      const from = new THREE.Vector3(
          9 * Math.sin(i * 1.7),
          1 + (i % 9),
          9 * Math.cos(i * 2.3),
        ),
        to = new THREE.Vector3(3 * Math.sin(i), 0, 3 * Math.cos(i * 0.7)),
        d = to.sub(from).normalize();
      caster.set(from, d);
      caster.far = 40;
      const want = caster.intersectObjects([floor, rock], false)[0],
        got = query.cast(from, d, 40);
      if (want) met++;
      if (
        !!got !== !!want ||
        (want && got!.point.distanceTo(want.point) > 1e-3)
      )
        missed++;
    }
    // The walk has always taken even steps, so a few rays in a thousand cut a cell's corner
    // unseen; clipping it to the support's box must not add to that (measured the same,
    // ray for ray, as without the clip).
    expect(missed).toBeLessThanOrEqual(20);
    expect(met).toBeGreaterThan(2000);
  });
});
