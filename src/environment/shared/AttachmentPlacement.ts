import * as THREE from 'three';
import type { PlacementMemo } from './PlacementMemo';
import { shapeOf, type AttachmentShape } from './AttachmentShape';
import {
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
  placeAsset,
  type SurfaceKind,
  type AttachmentProfile,
  type AttachmentRecord,
  type AttachmentRequest,
} from './SurfaceAttachment';

/**
 * Pass 027C.2: the shared adapter that routes an environment's instanced surface growth (cave
 * crusts, wreck growth, the Antarctic garden, kelp, the outer reef's colonies) through the one
 * attachment system. Each instance's current transform is the *intended* placement: its position
 * is the intended root, its up axis the intended growth (and, for wall growth, the direction to
 * search back along to find the wall), its scale the model scale and its twist about that axis
 * the yaw. The asset's real shape (`shapeOf` its geometry) is attached to the visible support
 * through `placeAsset`: footprint, body penetration, animation sweep and shared occupancy are all
 * validated on the final transform, which is then written back. An instance that cannot be
 * placed acceptably within its bounded search is withheld (scale 0) and reported, never left
 * floating or buried.
 */
export interface InstancedAttachment {
  readonly mesh: THREE.InstancedMesh;
  readonly profile: AttachmentProfile;
  /**
   * 'down': search straight down from above the intended root (seabed, decks, ledges).
   * 'axis': search back along the instance's own up axis (walls, hull sides, roofs).
   */
  readonly search: 'down' | 'axis';
  /** Candidate search bound (m); default 0.6 × the asset's span (at least 0.15 m). */
  readonly reach?: number;
  /** Lowest acceptable surface (stay off the sand below a formation). */
  readonly minY?: number;
  /** Only these supports (the intended formation, the hull, the wall). */
  readonly supports?: (id: string) => boolean;
  /** Override the measured shape (e.g. a shape measured on the full-detail geometry). */
  readonly shape?: AttachmentShape;
  /** Bounded smaller sizes to retry at before withholding (default [0.85]). */
  readonly retry?: readonly number[];
  /** Instances that must not move (gameplay perches); validated but kept, reported if invalid. */
  readonly fixed?: (index: number) => boolean;
  /**
   * Require the outward face of the support (default true for 'axis' searches). Off for supports
   * whose winding is not reliable (the wreck's plating is drawn double-sided).
   */
  readonly requireFacing?: boolean;
  /** Allow the footprint to rest on several supports of one structure (hull plates, wall seams). */
  readonly multiSupport?: boolean;
  /** Partner meshes drawn with the same matrices (a crown on its column): kept in step. */
  readonly partners?: readonly THREE.InstancedMesh[];
}

export interface InstancedResult {
  readonly accepted: number;
  readonly withheld: number;
  /** Fixed instances that failed validation (kept in place; reported for review). */
  readonly unresolvedFixed: number;
  readonly records: readonly (AttachmentRecord | undefined)[];
}

const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** The twist of `q` about the axis it carries +Y to (the yaw the placement keeps). */
function twistAbout(q: THREE.Quaternion, axis: THREE.Vector3): number {
  const align = new THREE.Quaternion().setFromUnitVectors(UP, axis),
    twist = align.invert().multiply(q);
  return 2 * Math.atan2(twist.y, twist.w);
}

/** Attach every instance of a mesh (see `InstancedAttachment`). Deterministic and bounded. */
export function attachInstances(
  spec: InstancedAttachment,
  query: SurfaceQuery,
  index: OccupancyIndex,
  report: PlacementReport,
  idPrefix = spec.mesh.name,
): InstancedResult {
  const mesh = spec.mesh,
    // Instanced growth is small and numerous: a coarser body grid keeps placement quick.
    shape =
      spec.shape ??
      shapeOf(mesh.geometry, {
        cells: 4,
        footprintPoints: 8,
        bodyPoints: 24,
        // Crusts and mats lie on their surface: most of their height is attachment region.
        rootBand: spec.profile.family === 'encrusting' ? 0.4 : 0.12,
      }),
    size = shape.max.clone().sub(shape.min),
    m = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    records: (AttachmentRecord | undefined)[] = [],
    // Instance matrices are local to the mesh; placement works in world space.
    world = (mesh.updateWorldMatrix(true, false), mesh.matrixWorld.clone()),
    local = world.clone().invert(),
    out = new THREE.Matrix4();
  let accepted = 0,
    withheld = 0,
    unresolvedFixed = 0;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    m.premultiply(world).decompose(p, q, s);
    if (s.x === 0 && s.y === 0 && s.z === 0) {
      records.push(undefined);
      continue;
    }
    const axis = UP.clone().applyQuaternion(q).normalize(),
      span = Math.max(size.x * Math.abs(s.x), size.z * Math.abs(s.z)),
      height = size.y * Math.abs(s.y),
      lift = 0.5 * height + 0.3,
      base: AttachmentRequest =
        spec.search === 'axis'
          ? {
              id: `${idPrefix}#${i}`,
              profile: spec.profile,
              x: p.x,
              z: p.z,
              top: p.y,
              origin: p.clone().addScaledVector(axis, lift),
              direction: axis.clone().negate(),
              requireFacing: spec.requireFacing,
              multiSupport: spec.multiSupport,
              far: lift + 0.6,
              span,
              height,
              yaw: twistAbout(q, axis),
              reach: spec.reach ?? Math.max(0.15, 0.6 * span),
              minY: spec.minY,
              supports: spec.supports,
              shape,
              scale: s.clone(),
            }
          : {
              id: `${idPrefix}#${i}`,
              profile: spec.profile,
              x: p.x,
              z: p.z,
              top: p.y + height + 0.5,
              far: height + 1.5,
              span,
              height,
              yaw: twistAbout(q, axis),
              reach: spec.reach ?? Math.max(0.15, 0.6 * span),
              minY: spec.minY,
              supports: spec.supports,
              shape,
              scale: s.clone(),
            };
    const fixed = spec.fixed?.(i) ?? false,
      variants: AttachmentRequest[] = fixed
        ? [{ ...base, reach: 0 }]
        : [
            base,
            ...(spec.retry ?? [0.85]).map((k) => ({
              ...base,
              span: span * k,
              height: height * k,
              scale: s.clone().multiplyScalar(k),
            })),
          ];
    const placed = placeAsset(variants, query, index, report),
      record = placed?.record;
    records.push(record);
    if (record) {
      accepted++;
      if (!fixed) setAll(spec, i, out.multiplyMatrices(local, record.matrix));
    } else if (fixed) unresolvedFixed++;
    else {
      withheld++;
      setAll(spec, i, ZERO);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  for (const partner of spec.partners ?? [])
    partner.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return { accepted, withheld, unresolvedFixed, records };
}

function setAll(
  spec: InstancedAttachment,
  i: number,
  matrix: THREE.Matrix4,
): void {
  spec.mesh.setMatrixAt(i, matrix);
  for (const partner of spec.partners ?? []) partner.setMatrixAt(i, matrix);
}

/**
 * Pass 027C.2: an environment's visible supporting surfaces, from its own rendered meshes. Every
 * visible, opaque mesh under `root` whose name `classify` maps to a surface kind is added (each
 * as its own support identity); lights, sky, water, glows and anything `classify` leaves out are
 * not. Instanced meshes count instance by instance (one triangle set with their transforms).
 */
export function environmentQuery(
  roots: readonly THREE.Object3D[],
  classify: (name: string) => SurfaceKind | undefined,
  exclude: ReadonlySet<THREE.Object3D> = new Set(),
  /** Astra A13: the place's memory, so later visits need not work its growth out again. */
  memo?: PlacementMemo,
): SurfaceQuery {
  const query = new SurfaceQuery([], memo);
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || exclude.has(o) || !o.visible) return;
      const material = Array.isArray(o.material) ? o.material[0] : o.material;
      if (material && material.transparent && material.opacity < 0.95) return;
      const kind = classify(o.name);
      if (!kind) return;
      query.add({ mesh: o, kind, id: `${o.name}#${o.id}` });
    });
  }
  return query;
}

/** One environment's attachment pass: its growth specs in one shared occupancy context. */
export interface EnvironmentAttachment {
  readonly report: PlacementReport;
  readonly index: OccupancyIndex;
  readonly results: readonly InstancedResult[];
  /** Time spent placing (ms). */
  readonly ms: number;
  /** Release the occupancy (the world is being let go). */
  dispose(): void;
}

/**
 * Attach an environment's instanced growth, in the given order (largest and most important
 * first), against `query`, in one occupancy context. Disposes the query (its triangle copies)
 * when done; the occupancy is returned for audits and later placements.
 */
/** Run placement steps to the end at once, returning their result. */
export function drain<T>(steps: Generator<void, T>): T {
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

/** Placement steps that may yield between pieces of work (further placements, `after`). */
export type AfterPlacement = (
  query: SurfaceQuery,
  index: OccupancyIndex,
  report: PlacementReport,
) => Generator<void, void> | void;

export function attachEnvironment(
  query: SurfaceQuery,
  specs: readonly InstancedAttachment[],
  index = new OccupancyIndex(),
  /** Pass 027D.2: further placements in the same context (coral gardens), before release. */
  after?: AfterPlacement,
): EnvironmentAttachment {
  return drain(attachEnvironmentSteps(query, specs, index, after));
}

/**
 * The same placement as `attachEnvironment`, as steps: it yields after each instanced set and
 * wherever `after` yields (the coral gardens, about every few milliseconds), so a world's build
 * can let frames be drawn while its growth is placed. Identical placements.
 */
export function* attachEnvironmentSteps(
  query: SurfaceQuery,
  specs: readonly InstancedAttachment[],
  index = new OccupancyIndex(),
  after?: AfterPlacement,
): Generator<void, EnvironmentAttachment> {
  const report = new PlacementReport(),
    start = performance.now(),
    results: InstancedResult[] = [];
  try {
    // A frame after the query's surfaces are gathered (itself a few hundred ms in a big world).
    yield;
    yield* query.settle();
    for (const spec of specs) {
      results.push(attachInstances(spec, query, index, report));
      yield;
    }
    const more = after?.(query, index, report);
    if (more) yield* more;
  } finally {
    query.dispose();
  }
  return {
    report,
    index,
    results,
    ms: performance.now() - start,
    dispose: () => index.clear(),
  };
}
