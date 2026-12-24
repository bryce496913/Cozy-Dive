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
    ray = query.castOnce(
      new THREE.Vector3(0.3, 5, 0.2),
      new THREE.Vector3(0, -1, 0),
      9,
    ),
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
    ray: ray && [...ray.point.toArray(), ...ray.normal.toArray(), ray.kind],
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
