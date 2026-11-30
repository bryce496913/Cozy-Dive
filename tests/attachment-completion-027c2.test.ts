import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  auditRoots,
  summariseAudit,
} from '../src/environment/shared/AttachmentDiagnostics';
import {
  shapeOf,
  sphereOverlap,
  worldSpheres,
} from '../src/environment/shared/AttachmentShape';
import {
  attachInstances,
  attachEnvironment,
  environmentQuery,
} from '../src/environment/shared/AttachmentPlacement';
import {
  coralGeometry,
  coralPlacementShape,
} from '../src/environment/shared/CoralLibrary';
import {
  ATTACHMENT_PROFILES,
  MAX_CANDIDATES,
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
  attach,
  bodyPenetration,
  placeAsset,
  protectedZone,
  transformedFootprint,
  type AttachmentRequest,
} from '../src/environment/shared/SurfaceAttachment';

/**
 * Pass 027C.2: independent geometry regression tests. Each builds a small scene of real meshes
 * and checks the shared attachment system against the geometry itself (ray hits, box contents,
 * sphere proxies), not against its own spacing formulas.
 */
const basic = new THREE.MeshBasicMaterial();
function box(
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
  rotate?: THREE.Euler,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic);
  mesh.position.set(x, y, z);
  if (rotate) mesh.rotation.copy(rotate);
  mesh.updateMatrixWorld(true);
  return mesh;
}
const floor = () => box(8, 1, 8, 0, -0.5, 0);
const request = (
  shape: ReturnType<typeof coralPlacementShape>,
  family: 'branching' | 'plate' | 'brain' | 'fan' | 'massive',
  extra: Partial<AttachmentRequest> = {},
): AttachmentRequest => {
  const size = shape.shape.max.clone().sub(shape.shape.min),
    k = 0.6 / Math.max(size.x, size.z),
    scale = shape.scale.clone().multiplyScalar(k);
  return {
    id: `${family}-test`,
    profile: ATTACHMENT_PROFILES[family],
    x: 0,
    z: 0,
    top: 3,
    span: Math.max(size.x * scale.x, size.z * scale.z),
    height: size.y * scale.y,
    yaw: 0,
    reach: 0,
    shape: shape.shape,
    scale,
    ...extra,
  };
};

describe('A. a valid root cannot hide a body through the rock', () => {
  it.each(['branching', 'plate', 'brain', 'fan'] as const)(
    '%s: accepted on open ground, rejected (penetration) with a boulder through its body',
    (family) => {
      const shape = coralPlacementShape(family, 4242, 1),
        open = new SurfaceQuery([{ mesh: floor(), kind: 'rock', id: 'floor' }]);
      const ok = attach(request(shape, family), open, new OccupancyIndex());
      expect(ok, 'open ground').toBeDefined();
      expect(ok!.penetration).toBeLessThanOrEqual(
        ATTACHMENT_PROFILES[family].maxPenetration,
      );
      // An overhanging ledge reaching into the colony's upper body from one side (along its
      // wider axis), clear of the root and its footprint: the root is valid, the body is not.
      const h = ok!.height,
        wide =
          shape.shape.max.x - shape.shape.min.x >=
          shape.shape.max.z - shape.shape.min.z,
        boulder = wide
          ? box(2, h * 0.4, 2, 1.02, h * 0.65, 0)
          : box(2, h * 0.4, 2, 0, h * 0.65, 1.02),
        crowded = new SurfaceQuery([
          { mesh: floor(), kind: 'rock', id: 'floor' },
          { mesh: boulder, kind: 'rock', id: 'boulder' },
        ]),
        report = new PlacementReport();
      const bad = attach(
        request(shape, family),
        crowded,
        new OccupancyIndex(),
        report,
      );
      expect(bad, 'boulder through the body').toBeUndefined();
      // Caught by the body check, or, where the ledge also overhangs a broad base (the brain
      // coral's dome), by the footprint check first: either way not accepted.
      expect(
        (report.candidateReasons.penetration ?? 0) +
          (report.candidateReasons.unsupported ?? 0),
      ).toBeGreaterThan(0);
      // The body really is blocked (independent check through the same transform).
      expect(bodyPenetration(crowded, shape.shape, ok!.matrix)).toBeGreaterThan(
        ATTACHMENT_PROFILES[family].maxPenetration,
      );
    },
  );
  it('a large plant whose blades pass through a rock face is rejected', () => {
    const g = new THREE.CylinderGeometry(0.02, 0.15, 0.8, 6);
    g.translate(0, 0.4, 0);
    const shape = shapeOf(g),
      wall = box(0.2, 2, 2, 0.12, 1, 0),
      q = new SurfaceQuery([
        { mesh: floor(), kind: 'sand', id: 'floor' },
        { mesh: wall, kind: 'rock', id: 'wall' },
      ]);
    const r = attach(
      {
        id: 'blade',
        profile: ATTACHMENT_PROFILES.seagrass,
        x: -0.05,
        z: 0,
        top: 3,
        span: 0.3,
        height: 0.8,
        yaw: 0,
        reach: 0,
        shape,
      },
      q,
      new OccupancyIndex(),
    );
    expect(r).toBeUndefined();
  });
});

describe('B. the final transformed footprint is what is validated', () => {
  it('a broad base supported before rotation loses support on a ledge edge after it', () => {
    // A ledge whose edge runs through the colony: half its broad base hangs over a 0.5 m drop.
    const ledge = box(2, 1, 4, -1, -0.5, 0),
      drop = box(4, 1, 4, 0, -1.5, 0),
      q = new SurfaceQuery([
        { mesh: ledge, kind: 'rock', id: 'ledge' },
        { mesh: drop, kind: 'rock', id: 'drop' },
      ]),
      shape = coralPlacementShape('massive', 77, 1),
      m = new THREE.Matrix4().compose(
        new THREE.Vector3(-0.02, 0, 0),
        new THREE.Quaternion(),
        shape.scale
          .clone()
          .multiplyScalar(0.8 / (shape.shape.max.x - shape.shape.min.x)),
      ),
      f = transformedFootprint(
        q,
        shape.shape,
        m,
        new THREE.Vector3(0, 1, 0),
        0.02,
        0.02,
        'ledge',
      );
    // Some of the base is on the ledge, a meaningful part over the drop: reported, not hidden.
    expect(f.supported + f.embedded).toBeGreaterThan(0);
    expect(f.missing + f.gaps).toBeGreaterThan(0);
    expect(f.fraction).toBeLessThan(ATTACHMENT_PROFILES.massive.minSupport);
  });
  it('rejects a colony whose base sits on a steep slope when held near level', () => {
    const slope = box(6, 1, 6, 0, -0.5, 0, new THREE.Euler(0, 0, 0.9)),
      q = new SurfaceQuery([{ mesh: slope, kind: 'rock', id: 'slope' }]),
      shape = coralPlacementShape('plate', 9, 1),
      report = new PlacementReport();
    const r = attach(request(shape, 'plate'), q, new OccupancyIndex(), report);
    // Too steep for a plate table (51 degrees), whichever way it is put.
    expect(r).toBeUndefined();
    expect(report.skipped).toBe(1);
  });
});

describe('C. coral to coral', () => {
  it('detects substantially intersecting colonies the cylinder spacing alone would allow', () => {
    const shape = coralPlacementShape('branching', 5, 1),
      m1 = new THREE.Matrix4().makeScale(0.5, 0.5, 0.5),
      m2 = new THREE.Matrix4().compose(
        new THREE.Vector3(0.05, 0, 0),
        new THREE.Quaternion(),
        new THREE.Vector3(0.5, 0.5, 0.5),
      );
    expect(
      sphereOverlap(
        worldSpheres(shape.shape, m1),
        worldSpheres(shape.shape, m2),
      ),
    ).toBeGreaterThan(0.5);
  });
  it('lets neighbours whose boxes overlap but whose bodies do not stand side by side', () => {
    // Two plates whose tables overlap in plan but at different heights: their boxes meet, their
    // real geometry does not.
    const q = new SurfaceQuery([
        { mesh: floor(), kind: 'rock', id: 'floor' },
        { mesh: box(0.6, 0.5, 0.6, 1.2, 0.25, 0), kind: 'rock', id: 'step' },
      ]),
      index = new OccupancyIndex(),
      shape = coralPlacementShape('plate', 31, 1);
    const low = attach(
        { ...request(shape, 'plate'), id: 'low', x: 0.55 },
        q,
        index,
      ),
      high = attach(
        { ...request(shape, 'plate'), id: 'high', x: 1.2 },
        q,
        index,
      );
    expect(low).toBeDefined();
    expect(high).toBeDefined();
  });
});

describe('D. coral to plant', () => {
  it('keeps a swaying plant whose swept leaves would pass through a colony out', () => {
    const q = new SurfaceQuery([{ mesh: floor(), kind: 'sand', id: 'floor' }]),
      index = new OccupancyIndex(),
      coral = coralPlacementShape('massive', 12, 1);
    expect(
      attach(
        {
          ...request(coral, 'massive'),
          profile: { ...ATTACHMENT_PROFILES.massive, surfaces: ['sand'] },
        },
        q,
        index,
      ),
    ).toBeDefined();
    const g = new THREE.CylinderGeometry(0.15, 0.04, 0.6, 6);
    g.translate(0, 0.3, 0);
    const plant = shapeOf(g),
      at = (x: number) =>
        attach(
          {
            id: `grass-${x}`,
            profile: ATTACHMENT_PROFILES.seagrass,
            x,
            z: 0,
            top: 3,
            span: 0.3,
            height: 0.6,
            yaw: 0,
            reach: 0,
            shape: plant,
          },
          q,
          index,
        );
    // Rooted against the colony's flank: its leaves sweep into the colony.
    expect(at(0.3)).toBeUndefined();
    // Framing the colony from a little away: fine.
    expect(at(0.75)).toBeDefined();
  });
});

describe('E. directional attachment', () => {
  const wall = () => box(0.4, 3, 3, 1, 1.5, 0);
  const crust = () => {
    const g = new THREE.CylinderGeometry(0.15, 0.18, 0.06, 8);
    g.translate(0, 0.03, 0);
    return shapeOf(g, { rootBand: 0.4 });
  };
  it('attaches wall growth to the wall it searches towards, growing out of it', () => {
    const q = new SurfaceQuery([
        { mesh: wall(), kind: 'caveWall', id: 'wall' },
        { mesh: floor(), kind: 'sand', id: 'floor' },
      ]),
      r = attach(
        {
          id: 'crust',
          profile: ATTACHMENT_PROFILES.encrusting,
          x: 0,
          z: 0,
          top: 1.5,
          origin: new THREE.Vector3(0.2, 1.5, 0),
          direction: new THREE.Vector3(1, 0, 0),
          far: 2,
          span: 0.36,
          height: 0.06,
          yaw: 0,
          reach: 0,
          shape: crust(),
        },
        q,
        new OccupancyIndex(),
      );
    expect(r).toBeDefined();
    expect(r!.support).toBe('wall');
    // Its growth axis points back out of the wall, towards the searcher.
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(r!.quaternion);
    expect(axis.x).toBeLessThan(-0.95);
    expect(r!.contact.x).toBeCloseTo(0.8, 2);
  });
  it('refuses the far (inward) face of a wall when the outward face is required', () => {
    // Searching from inside the wall slab outwards meets its far face from behind.
    const q = new SurfaceQuery([
        { mesh: wall(), kind: 'caveWall', id: 'wall' },
      ]),
      report = new PlacementReport(),
      r = attach(
        {
          id: 'inside',
          profile: ATTACHMENT_PROFILES.encrusting,
          x: 1,
          z: 0,
          top: 1.5,
          origin: new THREE.Vector3(1, 1.5, 0),
          direction: new THREE.Vector3(1, 0, 0),
          far: 2,
          span: 0.36,
          height: 0.06,
          yaw: 0,
          reach: 0,
          shape: crust(),
          requireFacing: true,
        },
        q,
        new OccupancyIndex(),
        report,
      );
    expect(r).toBeUndefined();
    expect(report.candidateReasons.facing).toBeGreaterThan(0);
  });
  it('rejects an unrelated support when only the intended one is allowed', () => {
    const q = new SurfaceQuery([
      { mesh: floor(), kind: 'rock', id: 'floor' },
      { mesh: box(1, 0.4, 1, 0, 0.2, 0), kind: 'rock', id: 'other' },
    ]);
    const r = attach(
      {
        ...request(coralPlacementShape('branching', 3, 1), 'branching'),
        supports: (id) => id === 'floor',
      },
      q,
      new OccupancyIndex(),
    );
    expect(r).toBeUndefined();
  });
});

describe('I. protected habitats', () => {
  it('keeps the whole swept growth of a fan out of a habitat clearance', () => {
    const q = new SurfaceQuery([{ mesh: floor(), kind: 'rock', id: 'floor' }]),
      index = new OccupancyIndex();
    index.add(protectedZone('anemone-host', 0.42, 0.3, 0, 0.25));
    const r = attach(
      request(coralPlacementShape('fan', 8, 1), 'fan'),
      q,
      index,
    );
    expect(r).toBeUndefined();
  });
});

describe('J. one occupancy across neighbouring sections', () => {
  it('a colony planned for one section sees the colonies already placed by the next', () => {
    const q = new SurfaceQuery([{ mesh: floor(), kind: 'rock', id: 'floor' }]),
      shared = new OccupancyIndex(),
      shape = coralPlacementShape('massive', 21, 1);
    // Section A places at the shared boundary; section B's colony asks for the same spot.
    expect(
      attach({ ...request(shape, 'massive'), id: 'A#0' }, q, shared),
    ).toBeDefined();
    expect(
      attach({ ...request(shape, 'massive'), id: 'B#0' }, q, shared),
    ).toBeUndefined();
    // With separate indices the conflict would go unseen (the reason one index is shared).
    expect(
      attach(
        { ...request(shape, 'massive'), id: 'B#0' },
        q,
        new OccupancyIndex(),
      ),
    ).toBeDefined();
  });
});

describe('K. determinism and bounds', () => {
  it('stays within its reach and its candidate budget, and repeats exactly', () => {
    const q = new SurfaceQuery([
        { mesh: floor(), kind: 'rock', id: 'floor' },
        // A boulder over the intended point forces a move.
        { mesh: box(0.5, 1.2, 0.5, 0, 0.6, 0), kind: 'rock', id: 'boulder' },
      ]),
      shape = coralPlacementShape('branching', 99, 1),
      run = () => {
        const report = new PlacementReport(),
          r = attach(
            {
              ...request(shape, 'branching'),
              reach: 0.8,
              supports: (id) => id === 'floor',
            },
            q,
            new OccupancyIndex(),
            report,
          );
        return { r, report };
      };
    const a = run(),
      b = run();
    expect(a.r).toBeDefined();
    expect(Math.hypot(a.r!.position.x, a.r!.position.z)).toBeLessThanOrEqual(
      0.8 + 0.05,
    );
    expect(a.report.candidates).toBeLessThanOrEqual(MAX_CANDIDATES);
    expect(a.report.evaluated).toBe(1);
    expect(a.report.accepted).toBe(1);
    expect(a.report.repositioned).toBe(1);
    expect(b.r!.matrix.toArray()).toEqual(a.r!.matrix.toArray());
  });
  it('counts one logical placement however many candidates and sizes it tries', () => {
    const q = new SurfaceQuery([
        { mesh: box(0.3, 0.3, 0.3), kind: 'rock', id: 'pebble' },
      ]),
      shape = coralPlacementShape('massive', 1, 1),
      report = new PlacementReport();
    const r = placeAsset(
      [1, 0.8, 0.66].map((k) => ({
        ...request(shape, 'massive'),
        span: request(shape, 'massive').span * k,
        height: request(shape, 'massive').height * k,
        reach: 0.2,
      })),
      q,
      new OccupancyIndex(),
      report,
    );
    expect(r).toBeUndefined();
    expect(report.evaluated).toBe(1);
    expect(report.skipped).toBe(1);
    expect(report.candidates).toBeGreaterThan(MAX_CANDIDATES);
    expect(report.outcomes[0].outcome).toBe('skipped');
  });
});

describe('L. lifecycle and the instanced adapter', () => {
  it('writes validated transforms back into an instanced mesh in its own frame', () => {
    const parent = new THREE.Group();
    parent.position.set(5, 0, -3);
    parent.updateMatrixWorld(true);
    const ground = floor();
    ground.position.set(5, -0.5, -3);
    ground.updateMatrixWorld(true);
    const g = coralGeometry({ family: 'branching', seed: 3 }),
      mesh = new THREE.InstancedMesh(g, basic, 2);
    parent.add(mesh);
    // Intended: 0.4 m above the floor (floating) and 0.2 m into it (buried).
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-0.8, 0.4, 0));
    mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0.8, -0.2, 0));
    parent.updateMatrixWorld(true);
    const q = new SurfaceQuery([{ mesh: ground, kind: 'rock', id: 'floor' }]),
      result = attachInstances(
        { mesh, profile: ATTACHMENT_PROFILES.branching, search: 'down' },
        q,
        new OccupancyIndex(),
        new PlacementReport(),
      );
    expect(result.accepted).toBe(2);
    const m = new THREE.Matrix4(),
      p = new THREE.Vector3();
    for (let i = 0; i < 2; i++) {
      mesh.getMatrixAt(i, m);
      p.setFromMatrixPosition(m.premultiply(mesh.matrixWorld));
      // Seated on the floor's top (y 0), a few centimetres in: neither floating nor buried.
      expect(p.y).toBeLessThan(0.001);
      expect(p.y).toBeGreaterThan(-0.08);
    }
  });
  it('releases an environment attachment and its query', () => {
    const scene = new THREE.Group();
    scene.add(floor());
    const env = attachEnvironment(
      environmentQuery([scene], () => 'rock'),
      [],
    );
    expect(env.report.evaluated).toBe(0);
    env.dispose();
    expect(env.index.size).toBe(0);
  });
});

describe('F. root audit accuracy', () => {
  const crust = () => {
    const g = new THREE.CylinderGeometry(0.1, 0.1, 0.1, 6);
    g.translate(0, 0.05, 0);
    return g;
  };
  const audit = (
    ys: readonly number[],
    supports: THREE.Mesh[],
    name = 'Life',
  ) => {
    const mesh = new THREE.InstancedMesh(crust(), basic, ys.length);
    mesh.name = name;
    ys.forEach((y, i) =>
      mesh.setMatrixAt(
        i,
        new THREE.Matrix4().makeTranslation(i * 1.2 - 2, y, 0),
      ),
    );
    const q = new SurfaceQuery(
      supports.map((mesh, i) => ({ mesh, kind: 'rock' as const, id: `s${i}` })),
    );
    return auditRoots([mesh], q);
  };
  it('tells attached, floating and buried roots apart', () => {
    const result = summariseAudit(audit([0, 0.3, -0.4], [floor()]));
    expect(result).toEqual({
      roots: 3,
      floating: 1,
      buried: 1,
      unsupported: 0,
    });
  });
  it('does not call a root under an unrelated overhang buried', () => {
    // A ledge 0.25 m over a correctly seated root.
    const ledge = box(8, 0.2, 8, 0, 0.35, 0);
    const result = summariseAudit(audit([0], [floor(), ledge]));
    expect(result.buried).toBe(0);
    expect(result.floating).toBe(0);
  });
  it('does not count hidden distance levels as more assets', () => {
    expect(audit([0, 0], [floor()], 'Coral (detail 1)')).toHaveLength(0);
    expect(audit([0, 0], [floor()], 'Coral_LOD1')).toHaveLength(0);
    expect(audit([0, 0], [floor()], 'Coral (detail 0)')).toHaveLength(2);
  });
});
