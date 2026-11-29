import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ATTACHMENT_PROFILES,
  MAX_CANDIDATES,
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
  attach,
  footprintSupport,
  growthOrientation,
  occupantOf,
  protectedZone,
  type AttachmentRequest,
  type SurfaceKind,
} from '../src/environment/shared/SurfaceAttachment';

/** Pass 027C: the shared surface attachment system (src/environment/shared/SurfaceAttachment.ts). */
const mesh = (g: THREE.BufferGeometry, parent?: THREE.Object3D) => {
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  if (parent) parent.add(m);
  return m;
};
const floor = (y = 0, size = 20) =>
  mesh(
    new THREE.PlaneGeometry(size, size)
      .rotateX(-Math.PI / 2)
      .translate(0, y, 0),
  );
const query = (...meshes: [THREE.Mesh, SurfaceKind][]) =>
  new SurfaceQuery(
    meshes.map(([m, kind], i) => ({ mesh: m, kind, id: `s${i}` })),
  );
const request = (over: Partial<AttachmentRequest> = {}): AttachmentRequest => ({
  id: 'a',
  profile: ATTACHMENT_PROFILES.massive,
  x: 0,
  z: 0,
  top: 10,
  span: 0.6,
  height: 0.5,
  yaw: 0.3,
  reach: 0.5,
  ...over,
});
/** Surface tolerance: 1 mm, float rounding of ray hits on metre-scale meshes. */
const EPS = 1e-3;

describe('Pass 027C surface queries', () => {
  it('finds the visible surface and its normal on flat, rounded and sloped meshes', () => {
    const q = query([floor(0.25), 'sand']);
    const flat = q.below(1, 2, 5)!;
    expect(flat.point.y).toBeCloseTo(0.25, 5);
    expect(flat.normal.y).toBeCloseTo(1, 5);
    // A rounded boulder: the surface under an off-centre point is lower than its bounding top.
    const ball = mesh(new THREE.SphereGeometry(1, 48, 24));
    const top = query([ball, 'rock']).below(0.6, 0, 5)!;
    expect(top.point.y).toBeCloseTo(Math.sqrt(1 - 0.36), 1);
    expect(top.point.y).toBeLessThan(0.85);
    expect(top.normal.x).toBeGreaterThan(0.4);
    // A slope tilted 30 degrees about z.
    const slope = floor(0, 4);
    slope.rotation.z = Math.PI / 6;
    const s = query([slope, 'rock']).below(0, 0, 5)!;
    expect(Math.acos(s.normal.y)).toBeCloseTo(Math.PI / 6, 3);
  });

  it('accounts for parent transforms, scaling, nesting and instancing', () => {
    const parent = new THREE.Group();
    parent.position.set(5, 2, -3);
    parent.scale.set(2, 3, 2);
    const child = new THREE.Group();
    child.rotation.y = 0.7;
    parent.add(child);
    const box = mesh(new THREE.BoxGeometry(1, 1, 1), child);
    const h = query([box, 'rock']).below(5, -3, 20)!;
    expect(h.point.y).toBeCloseTo(2 + 1.5, 5);
    expect(h.normal.y).toBeCloseTo(1, 5);
    const inst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
      2,
    );
    inst.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-4, 0, 0));
    inst.setMatrixAt(
      1,
      new THREE.Matrix4().compose(
        new THREE.Vector3(4, 1, 0),
        new THREE.Quaternion(),
        new THREE.Vector3(1, 2, 1),
      ),
    );
    inst.computeBoundingSphere();
    inst.computeBoundingBox();
    const q = new SurfaceQuery([{ mesh: inst, kind: 'rock', id: 'i' }]);
    expect(q.below(4, 0, 20)!.point.y).toBeCloseTo(2, 5);
    expect(q.below(-4, 0, 20)!.point.y).toBeCloseTo(0.5, 5);
  });

  it('finds vertical walls and concave surfaces with sideways rays', () => {
    // Rocks are drawn front-faced: the wall faces the ray's side (+x).
    const wall = floor(0, 4);
    wall.rotation.z = -Math.PI / 2;
    const q = query([wall, 'caveWall']);
    const h = q.cast(new THREE.Vector3(3, 0, 0), new THREE.Vector3(-1, 0, 0))!;
    expect(h.point.x).toBeCloseTo(0, 5);
    expect(h.normal.x).toBeCloseTo(1, 5);
    // Inside a hollow sphere (a concave cave): the ray from the centre meets the inner face.
    const hollow = new THREE.Mesh(
      new THREE.SphereGeometry(2, 32, 16),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    );
    const inner = query([hollow, 'caveWall']).cast(
      new THREE.Vector3(),
      new THREE.Vector3(0, -1, 0),
    )!;
    expect(inner.point.y).toBeCloseTo(-2, 1);
    expect(inner.normal.y).toBeGreaterThan(0.9);
  });
});

describe('Pass 027C attachment', () => {
  it('seats the root on the visible surface by the controlled embed depth', () => {
    const q = query([floor(0.4), 'rock']),
      index = new OccupancyIndex(),
      r = attach(request(), q, index)!;
    expect(r.contact.y).toBeCloseTo(0.4, 5);
    const depth = r.contact.y - r.position.y;
    expect(depth).toBeCloseTo(ATTACHMENT_PROFILES.massive.embed * 0.5, 4);
    expect(r.gap).toBeLessThan(EPS);
    expect(r.support01).toBe(1);
    expect(index.size).toBe(1);
  });

  it('rejects unsuitable substrate and slopes, and finds a supported spot nearby', () => {
    const report = new PlacementReport();
    // Hard coral on sand only: no candidate is suitable.
    expect(
      attach(request(), query([floor(), 'sand']), new OccupancyIndex(), report),
    ).toBeUndefined();
    expect(report.reasons.substrate).toBe(1);
    // A steep 70-degree face is too steep for massive coral but fine for a sea fan.
    const steep = floor(0, 6);
    steep.rotation.z = (70 * Math.PI) / 180;
    const q = query([steep, 'rock']);
    expect(attach(request(), q, new OccupancyIndex(), report)).toBeUndefined();
    expect(report.reasons.slope).toBe(1);
    expect(
      attach(
        request({ profile: ATTACHMENT_PROFILES.fan, span: 0.3 }),
        q,
        new OccupancyIndex(),
      ),
    ).toBeDefined();
    expect(report.evaluated).toBe(2);
  });

  it('detects an unsupported broad footprint on a narrow peak but lets a narrow root attach', () => {
    // A thin pillar: its top is 0.12 m across.
    const pillar = mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 1, 16).translate(0, 0.5, 0),
    );
    const q = query([pillar, 'rock']);
    const broad = attach(
      request({ span: 0.8, reach: 0 }),
      q,
      new OccupancyIndex(),
      new PlacementReport(),
    );
    expect(broad).toBeUndefined();
    const fan = attach(
      request({ profile: ATTACHMENT_PROFILES.fan, span: 0.6, reach: 0 }),
      q,
      new OccupancyIndex(),
    );
    expect(fan).toBeDefined();
    // Directly: a wide footprint over the pillar edge loses most of its support.
    const top = q.below(0, 0, 5)!;
    expect(
      footprintSupport(q, top.point, top.normal, 0.3, 0.02).support,
    ).toBeLessThan(0.3);
    // (A sample exactly on the cap's centre vertex may miss by float rounding.)
    expect(
      footprintSupport(q, top.point, top.normal, 0.03, 0.02).support,
    ).toBeGreaterThan(0.9);
  });

  it('detects base height variation (a step under the footprint)', () => {
    const low = floor(0, 10),
      high = mesh(new THREE.BoxGeometry(5, 0.3, 10).translate(2.5, 0.15, 0));
    const q = query([low, 'rock'], [high, 'rock']);
    const at = q.below(0.05, 0, 5)!;
    const s = footprintSupport(q, at.point, at.normal, 0.3, 0.02);
    expect(s.support).toBeLessThan(0.75);
  });

  it('orients each family between world up and the surface normal, within its tilt', () => {
    const n = new THREE.Vector3(Math.sin(1), Math.cos(1), 0); // 57 degrees off vertical
    const axis = (f: keyof typeof ATTACHMENT_PROFILES) =>
      new THREE.Vector3(0, 1, 0).applyQuaternion(
        growthOrientation(n, ATTACHMENT_PROFILES[f], 0.4),
      );
    const tilt = (f: keyof typeof ATTACHMENT_PROFILES) => Math.acos(axis(f).y);
    expect(tilt('kelp')).toBeLessThanOrEqual(
      ATTACHMENT_PROFILES.kelp.maxTilt + 1e-9,
    );
    expect(tilt('plate')).toBeLessThan(tilt('massive'));
    expect(tilt('fan')).toBeGreaterThan(tilt('branching'));
    for (const f of Object.keys(
      ATTACHMENT_PROFILES,
    ) as (keyof typeof ATTACHMENT_PROFILES)[]) {
      expect(tilt(f)).toBeLessThanOrEqual(
        ATTACHMENT_PROFILES[f].maxTilt + 1e-9,
      );
      expect(axis(f).x).toBeGreaterThanOrEqual(0); // leans towards the slope's outward side
    }
    // Overhangs and walls stay finite and upright-limited.
    const q = growthOrientation(
      new THREE.Vector3(0, -1, 0),
      ATTACHMENT_PROFILES.massive,
      0,
    );
    for (const v of q.toArray()) expect(Number.isFinite(v)).toBe(true);
  });

  it('is deterministic and bounded', () => {
    const q = query([floor(), 'rock']);
    const run = () => {
      const index = new OccupancyIndex(),
        out: number[] = [];
      for (let i = 0; i < 12; i++) {
        const r = attach(
          request({
            id: `c${i}`,
            x: (i % 4) * 0.3,
            z: Math.floor(i / 4) * 0.3,
            reach: 0.6,
          }),
          q,
          index,
        );
        out.push(r ? r.position.x + r.position.z * 10 : NaN);
      }
      return out;
    };
    expect(run()).toEqual(run());
    const before = q.queries;
    const report = new PlacementReport();
    // Fully blocked: every candidate is tried once, then it is skipped.
    const index = new OccupancyIndex();
    index.add(protectedZone('den', 0, 0, 0, 5));
    expect(attach(request(), q, index, report)).toBeUndefined();
    expect(report.retries).toBe(MAX_CANDIDATES - 1);
    expect(report.reasons.occupied).toBe(1);
    expect(q.queries - before).toBeLessThanOrEqual(MAX_CANDIDATES * 18);
  });
});

describe('Pass 027C shared occupancy', () => {
  const up = new THREE.Vector3(0, 1, 0);
  const at = (
    f: keyof typeof ATTACHMENT_PROFILES,
    x: number,
    span = 0.6,
    id = `${f}${x}`,
  ) =>
    occupantOf(id, ATTACHMENT_PROFILES[f], new THREE.Vector3(x, 0, 0), up, {
      span,
      height: span * 0.8,
    });

  it('keeps hard colonies from merging but lets their growth touch', () => {
    const index = new OccupancyIndex();
    index.add(at('branching', 0));
    expect(index.conflict(at('branching', 0.3))).toBeDefined();
    expect(index.conflict(at('branching', 0.5))).toBeUndefined();
  });

  it('keeps plants out of coral bodies, both ways round', () => {
    const coralFirst = new OccupancyIndex();
    coralFirst.add(at('massive', 0));
    expect(coralFirst.conflict(at('algae', 0.15, 0.3))).toBeDefined();
    expect(coralFirst.conflict(at('algae', 0.3, 0.3))).toBeUndefined();
    const plantFirst = new OccupancyIndex();
    plantFirst.add(at('algae', 0.15, 0.3));
    expect(plantFirst.conflict(at('massive', 0))).toBeDefined();
  });

  it('allows dense seagrass, but never duplicated roots', () => {
    const index = new OccupancyIndex();
    index.add(at('seagrass', 0, 0.3));
    expect(index.conflict(at('seagrass', 0.15, 0.3))).toBeUndefined();
    expect(index.conflict(at('seagrass', 0.02, 0.3))).toBeDefined();
  });

  it('keeps flexible growth (with its motion) clear of hard bodies', () => {
    const index = new OccupancyIndex();
    index.add(at('massive', 0));
    expect(index.conflict(at('fan', 0.35, 0.6))).toBeDefined();
    expect(index.conflict(at('fan', 0.6, 0.6))).toBeUndefined();
  });

  it('protects habitat clearances, ignores other heights, and removes cleanly', () => {
    const index = new OccupancyIndex();
    index.add(protectedZone('anemone-host', 0, 0.2, 0, 0.4));
    expect(index.conflict(at('branching', 0.5))).toBeDefined();
    // Far above the zone: no conflict.
    const high = { ...at('branching', 0.3), y0: 3, y1: 4 };
    expect(index.conflict(high)).toBeUndefined();
    index.remove('anemone-host');
    expect(index.size).toBe(0);
    expect(index.conflict(at('branching', 0.5))).toBeUndefined();
    index.add(at('branching', 0));
    index.clear();
    expect(index.size).toBe(0);
  });
});
