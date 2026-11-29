import * as THREE from 'three';

/**
 * Pass 027C: the shared environmental surface attachment system.
 *
 * Coral, plants and other surface-grown life attach to the *visible* supporting geometry (rays
 * against the rendered meshes, never a bounding box or a collision hull), by their own root, with a
 * controlled seat depth, a family-specific growth orientation and multi-point footprint support.
 * Every accepted placement is registered in one shared occupancy index, so coral knows where the
 * plants are and plants know where the coral is. Placement is deterministic and bounded: each
 * request tries a fixed ring of nearby candidates and is then accepted, or skipped with a reason.
 */

/** What a supporting surface is made of. */
export type SurfaceKind =
  | 'rock'
  | 'reef'
  | 'sand'
  | 'sediment'
  | 'ledge'
  | 'caveWall'
  | 'wood'
  | 'wreck'
  | 'coral'
  | 'ice';

/** The attachment families (coral library families, plants and habitat life). */
export type AttachmentFamily =
  | 'branching'
  | 'cauliflower'
  | 'massive'
  | 'brain'
  | 'plate'
  | 'sponge'
  | 'soft'
  | 'fan'
  | 'seagrass'
  | 'algae'
  | 'kelp'
  | 'anemone';

/** How a family interacts with its neighbours (see `allowedDistance`). */
export type OccupancyClass = 'hard' | 'flexible' | 'plant' | 'protected';

/**
 * A family's attachment profile. Lengths are fractions of the placed colony's span (`s`, across)
 * or height (`h`), so one profile serves every scale.
 */
export interface AttachmentProfile {
  readonly family: AttachmentFamily;
  readonly occupancy: OccupancyClass;
  /** Substrates it may grow from. */
  readonly surfaces: readonly SurfaceKind[];
  /** Steepest supporting surface (radians from horizontal). */
  readonly maxSlope: number;
  /** Radius of the root footprint sampled for support (× s). */
  readonly footprint: number;
  /** Share of footprint samples that must find support near the base. */
  readonly minSupport: number;
  /** Seat depth into the surface, hiding the seam (× h). */
  readonly embed: number;
  /** Largest unsupported gap or penetration under the footprint (× s, at least 1 cm). */
  readonly tolerance: number;
  /**
   * Growth direction: 1 grows straight up whatever the slope (kelp, seagrass, plate tables), 0
   * follows the surface normal fully. Between, the two are blended.
   */
  readonly growthUp: number;
  /** Largest tilt from world up (radians). */
  readonly maxTilt: number;
  /** Body (solid structure) and growth (branches, leaves, plates) radii (× s). */
  readonly body: number;
  readonly growth: number;
  /** Extra radius swept by flexible motion (× h). */
  readonly motion: number;
}

const DEG = Math.PI / 180;
const hardCoral = (
  family: AttachmentFamily,
  footprint: number,
  minSupport: number,
  embed: number,
  growthUp: number,
  maxSlope: number,
): AttachmentProfile => ({
  family,
  occupancy: 'hard',
  surfaces: ['rock', 'reef', 'ledge', 'wreck', 'coral'],
  maxSlope: maxSlope * DEG,
  footprint,
  minSupport,
  embed,
  tolerance: 0.06,
  growthUp,
  maxTilt: 35 * DEG,
  body: 0.32,
  growth: 0.48,
  motion: 0,
});

/** Family-level attachment profiles (asset-specific overrides go through `{ ...profile }`). */
export const ATTACHMENT_PROFILES: Readonly<
  Record<AttachmentFamily, AttachmentProfile>
> = {
  // Narrow encrusting base, branches kept above the rock.
  branching: hardCoral('branching', 0.18, 0.6, 0.04, 0.7, 50),
  cauliflower: hardCoral('cauliflower', 0.25, 0.65, 0.05, 0.6, 50),
  // Broad bases seat naturally and conform to the rock.
  massive: hardCoral('massive', 0.3, 0.7, 0.07, 0.45, 48),
  brain: hardCoral('brain', 0.3, 0.7, 0.07, 0.45, 48),
  // A plate's supporting core attaches; its plates stay near horizontal on any slope.
  plate: hardCoral('plate', 0.12, 0.75, 0.03, 0.9, 65),
  sponge: { ...hardCoral('sponge', 0.22, 0.65, 0.05, 0.75, 55), body: 0.36 },
  soft: {
    ...hardCoral('soft', 0.15, 0.6, 0.04, 0.6, 60),
    occupancy: 'flexible',
    motion: 0.08,
  },
  fan: {
    ...hardCoral('fan', 0.08, 0.6, 0.03, 0.35, 75),
    occupancy: 'flexible',
    maxTilt: 60 * DEG,
    body: 0.1,
    growth: 0.42,
    motion: 0.06,
  },
  seagrass: {
    family: 'seagrass',
    occupancy: 'plant',
    surfaces: ['sand', 'sediment'],
    maxSlope: 28 * DEG,
    footprint: 0.15,
    minSupport: 0.6,
    embed: 0.02,
    tolerance: 0.1,
    growthUp: 1,
    maxTilt: 12 * DEG,
    body: 0.12,
    growth: 0.4,
    motion: 0.12,
  },
  algae: {
    family: 'algae',
    occupancy: 'plant',
    surfaces: ['sand', 'sediment', 'rock', 'reef', 'ledge', 'wreck'],
    maxSlope: 55 * DEG,
    footprint: 0.15,
    minSupport: 0.6,
    embed: 0.03,
    tolerance: 0.1,
    growthUp: 0.8,
    maxTilt: 30 * DEG,
    body: 0.16,
    growth: 0.42,
    motion: 0.1,
  },
  kelp: {
    family: 'kelp',
    occupancy: 'plant',
    surfaces: ['sand', 'sediment', 'rock', 'reef'],
    maxSlope: 40 * DEG,
    footprint: 0.2,
    minSupport: 0.6,
    embed: 0.02,
    tolerance: 0.12,
    growthUp: 1,
    maxTilt: 8 * DEG,
    body: 0.1,
    growth: 0.5,
    motion: 0.15,
  },
  anemone: {
    family: 'anemone',
    occupancy: 'flexible',
    surfaces: ['rock', 'reef', 'ledge', 'sand', 'sediment'],
    maxSlope: 50 * DEG,
    footprint: 0.25,
    minSupport: 0.6,
    embed: 0.04,
    tolerance: 0.08,
    growthUp: 0.55,
    maxTilt: 35 * DEG,
    body: 0.3,
    growth: 0.5,
    motion: 0.06,
  },
};

/** One supporting mesh, with what it is made of and a stable identity. */
export interface SupportSurface {
  readonly mesh: THREE.Mesh;
  readonly kind: SurfaceKind;
  readonly id: string;
}

/** A hit on a visible supporting surface (world space). */
export interface SurfaceHit {
  readonly point: THREE.Vector3;
  /** Geometric (face) normal, facing the ray's origin. */
  readonly normal: THREE.Vector3;
  readonly kind: SurfaceKind;
  readonly support: string;
}

/** A support's world-space triangles, bucketed in a uniform 3D grid for short ray queries. */
interface TriangleGrid {
  readonly support: SupportSurface;
  readonly box: THREE.Box3;
  readonly tris: Float32Array;
  readonly cells: Map<number, number[]>;
}
/** Grid cell size (m): a few triangles of the library rocks per cell. */
const GRID_CELL = 0.25;
const cellKey = (i: number, j: number, k: number) =>
  ((i + 2048) * 4096 + (j + 2048)) * 4096 + (k + 2048);

/** Every world-space triangle of a mesh (instances included), as 9 floats each. */
function worldTriangles(mesh: THREE.Mesh): Float32Array {
  const g = mesh.geometry,
    p = g.getAttribute('position'),
    index = g.index,
    count = index ? index.count : p.count,
    instances: THREE.Matrix4[] = [];
  mesh.updateWorldMatrix(true, false);
  if (mesh instanceof THREE.InstancedMesh) {
    const m = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      instances.push(mesh.matrixWorld.clone().multiply(m));
    }
  } else instances.push(mesh.matrixWorld.clone());
  const out = new Float32Array(instances.length * count * 3),
    v = new THREE.Vector3();
  let o = 0;
  for (const m of instances)
    for (let k = 0; k < count; k++) {
      v.fromBufferAttribute(p, index ? index.getX(k) : k).applyMatrix4(m);
      out[o++] = v.x;
      out[o++] = v.y;
      out[o++] = v.z;
    }
  return out;
}

/**
 * Ray queries against the rendered supporting meshes (world transforms, scale, nesting and
 * instancing included). Each support's world-space triangles are extracted once and bucketed in a
 * uniform grid, so a query only tests the triangles in the cells its segment crosses (attachment
 * rays are short or vertical). Hits are two-sided, with the geometric normal turned to face the
 * ray's origin. Call `refresh()` after moving a support; `dispose()` drops every reference.
 */
export class SurfaceQuery {
  private grids: TriangleGrid[] = [];
  private readonly probe = new THREE.Box3();
  private readonly seen = new Set<number>();
  /** Number of ray queries made (diagnostics and performance reports). */
  queries = 0;

  constructor(supports: readonly SupportSurface[] = []) {
    for (const s of supports) this.add(s);
  }
  add(support: SupportSurface): void {
    const tris = worldTriangles(support.mesh),
      box = new THREE.Box3(),
      cells = new Map<number, number[]>(),
      t = new THREE.Box3(),
      v = new THREE.Vector3();
    for (let i = 0; i < tris.length; i += 9) {
      t.makeEmpty();
      for (let j = 0; j < 9; j += 3) t.expandByPoint(v.fromArray(tris, i + j));
      box.union(t);
      for (
        let x = Math.floor(t.min.x / GRID_CELL);
        x <= Math.floor(t.max.x / GRID_CELL);
        x++
      )
        for (
          let y = Math.floor(t.min.y / GRID_CELL);
          y <= Math.floor(t.max.y / GRID_CELL);
          y++
        )
          for (
            let z = Math.floor(t.min.z / GRID_CELL);
            z <= Math.floor(t.max.z / GRID_CELL);
            z++
          ) {
            const k = cellKey(x, y, z);
            let list = cells.get(k);
            if (!list) cells.set(k, (list = []));
            list.push(i);
          }
    }
    this.grids.push({ support, box, tris, cells });
  }
  /** Re-read every support's transform and triangles (after a support moved). */
  refresh(): void {
    const supports = this.grids.map((g) => g.support);
    this.grids = [];
    for (const s of supports) this.add(s);
  }
  get size(): number {
    return this.grids.length;
  }
  /** The nearest visible surface along a ray (within `far`), or undefined. */
  cast(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    far = 50,
  ): SurfaceHit | undefined {
    this.queries++;
    const d = direction.clone().normalize(),
      end = origin.clone().addScaledVector(d, far);
    this.probe.makeEmpty().expandByPoint(origin).expandByPoint(end);
    let best = far,
      bestGrid: TriangleGrid | undefined,
      bestTri = -1;
    for (const grid of this.grids) {
      if (!grid.box.intersectsBox(this.probe)) continue;
      // Clip the segment's box to the support's box before walking its cells.
      const lo = this.probe.min.clone().max(grid.box.min),
        hi = this.probe.max.clone().min(grid.box.max);
      this.seen.clear();
      const x0 = Math.floor(lo.x / GRID_CELL),
        x1 = Math.floor(hi.x / GRID_CELL),
        y0 = Math.floor(lo.y / GRID_CELL),
        y1 = Math.floor(hi.y / GRID_CELL),
        z0 = Math.floor(lo.z / GRID_CELL),
        z1 = Math.floor(hi.z / GRID_CELL);
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++)
          for (let z = z0; z <= z1; z++) {
            const list = grid.cells.get(cellKey(x, y, z));
            if (!list) continue;
            for (const i of list) {
              if (this.seen.has(i)) continue;
              this.seen.add(i);
              const t = intersect(grid.tris, i, origin, d);
              if (t > 0 && t < best) {
                best = t;
                bestGrid = grid;
                bestTri = i;
              }
            }
          }
    }
    if (!bestGrid) return undefined;
    const tr = bestGrid.tris,
      a = new THREE.Vector3().fromArray(tr, bestTri),
      b = new THREE.Vector3().fromArray(tr, bestTri + 3).sub(a),
      c = new THREE.Vector3().fromArray(tr, bestTri + 6).sub(a),
      normal = b.cross(c).normalize();
    if (normal.dot(d) > 0) normal.negate();
    return {
      point: origin.clone().addScaledVector(d, best),
      normal,
      kind: bestGrid.support.kind,
      support: bestGrid.support.id,
    };
  }
  /** The visible surface straight below (x, z), searching down from `top`. */
  below(x: number, z: number, top: number, far = 50): SurfaceHit | undefined {
    return this.cast(new THREE.Vector3(x, top, z), DOWN, far);
  }
  dispose(): void {
    this.grids = [];
    this.seen.clear();
  }
}

/** Möller–Trumbore: distance along the ray to triangle `i` of `t`, or -1 (two-sided). */
function intersect(
  t: Float32Array,
  i: number,
  o: THREE.Vector3,
  d: THREE.Vector3,
): number {
  const ax = t[i],
    ay = t[i + 1],
    az = t[i + 2],
    e1x = t[i + 3] - ax,
    e1y = t[i + 4] - ay,
    e1z = t[i + 5] - az,
    e2x = t[i + 6] - ax,
    e2y = t[i + 7] - ay,
    e2z = t[i + 8] - az,
    px = d.y * e2z - d.z * e2y,
    py = d.z * e2x - d.x * e2z,
    pz = d.x * e2y - d.y * e2x,
    det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return -1;
  const inv = 1 / det,
    tx = o.x - ax,
    ty = o.y - ay,
    tz = o.z - az,
    u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y,
    qy = tz * e1x - tx * e1z,
    qz = tx * e1y - ty * e1x,
    v = (d.x * qx + d.y * qy + d.z * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);

/** A cylinder of occupied space: root footprint, solid body and growth around a vertical axis. */
export interface Occupant {
  readonly id: string;
  readonly occupancy: OccupancyClass;
  readonly family: AttachmentFamily | 'protected';
  readonly x: number;
  readonly z: number;
  /** Vertical span of the occupant. */
  readonly y0: number;
  readonly y1: number;
  readonly root: number;
  readonly body: number;
  /** Growth radius including the motion envelope. */
  readonly growth: number;
}

/**
 * How close two occupants' axes may be. Natural proximity is allowed (seagrass in dense patches,
 * leaves framing a colony, hard colonies touching at their growth), visible merging is not: no
 * root inside another body, no body through another body, no hard colony's growth deep in
 * another's, nothing inside a protected habitat's clearance.
 */
export function allowedDistance(a: Occupant, b: Occupant): number {
  const pair = (p: OccupancyClass, q: OccupancyClass) =>
    (a.occupancy === p && b.occupancy === q) ||
    (a.occupancy === q && b.occupancy === p);
  if (a.occupancy === 'protected' || b.occupancy === 'protected') {
    const [prot, other] = a.occupancy === 'protected' ? [a, b] : [b, a];
    return prot.growth + other.body;
  }
  if (pair('plant', 'plant'))
    // Dense patches: roots apart (no duplicated stems), leaves free to mingle.
    return 0.9 * (a.root + b.root) + 0.15 * (a.body + b.body);
  if (pair('hard', 'hard'))
    // Close neighbours: growth may touch; no more than ~15% of either colony interpenetrates.
    return Math.max(a.body + b.body, 0.85 * (a.growth + b.growth));
  if (pair('hard', 'plant') || pair('flexible', 'plant')) {
    const [solid, plant] = a.occupancy === 'plant' ? [b, a] : [a, b];
    // Leaves may frame a colony; the plant's stems and roots stay outside its body.
    return solid.body + plant.body;
  }
  // Flexible life against hard coral or other flexible life: its swept growth stays clear of
  // the other's body.
  return Math.max(a.body + b.body, 0.75 * (a.growth + b.growth));
}

/**
 * The shared occupancy index: a uniform grid over (x, z) so a query only meets nearby occupants.
 * Every placement system registers into the same index.
 */
export class OccupancyIndex {
  private readonly cells = new Map<string, Occupant[]>();
  private readonly byId = new Map<string, Occupant>();
  constructor(readonly cell = 0.5) {}
  private keys(o: { x: number; z: number; growth: number }): string[] {
    const r = o.growth,
      c = this.cell,
      out: string[] = [];
    for (let i = Math.floor((o.x - r) / c); i <= Math.floor((o.x + r) / c); i++)
      for (
        let j = Math.floor((o.z - r) / c);
        j <= Math.floor((o.z + r) / c);
        j++
      )
        out.push(`${i},${j}`);
    return out;
  }
  get size(): number {
    return this.byId.size;
  }
  add(o: Occupant): void {
    this.remove(o.id);
    this.byId.set(o.id, o);
    for (const k of this.keys(o)) {
      let list = this.cells.get(k);
      if (!list) this.cells.set(k, (list = []));
      list.push(o);
    }
  }
  remove(id: string): void {
    const o = this.byId.get(id);
    if (!o) return;
    this.byId.delete(id);
    for (const k of this.keys(o)) {
      const list = this.cells.get(k);
      if (!list) continue;
      const i = list.indexOf(o);
      if (i >= 0) list.splice(i, 1);
      if (!list.length) this.cells.delete(k);
    }
  }
  get(id: string): Occupant | undefined {
    return this.byId.get(id);
  }
  /** The first occupant `o` would visibly merge with (optionally only those `against` accepts). */
  conflict(
    o: Occupant,
    against?: (other: Occupant) => boolean,
  ): Occupant | undefined {
    const seen = new Set<Occupant>();
    for (const k of this.keys(o))
      for (const other of this.cells.get(k) ?? []) {
        if (seen.has(other) || other.id === o.id) continue;
        seen.add(other);
        if (against && !against(other)) continue;
        if (other.y1 < o.y0 || o.y1 < other.y0) continue;
        const d = Math.hypot(other.x - o.x, other.z - o.z);
        if (d < allowedDistance(o, other)) return other;
      }
    return undefined;
  }
  clear(): void {
    this.cells.clear();
    this.byId.clear();
  }
}

/** Why a candidate was rejected (diagnostics). */
export type Rejection =
  | 'noSurface'
  | 'substrate'
  | 'slope'
  | 'unsupported'
  | 'penetration'
  | 'occupied';

/** A request to attach one asset near an intended point. */
export interface AttachmentRequest {
  readonly id: string;
  readonly profile: AttachmentProfile;
  /** Intended (x, z) and a height above every candidate surface to search down from. */
  readonly x: number;
  readonly z: number;
  readonly top: number;
  /** Placed size: span across and height (m). */
  readonly span: number;
  readonly height: number;
  /** Deterministic yaw (radians). */
  readonly yaw: number;
  /** How far from the intended point candidates may move (m). */
  readonly reach: number;
  /** Optional lowest surface to accept (stay on the formation, not the sand below). */
  readonly minY?: number;
}

/** An accepted attachment (world space). The asset's root goes at `position`. */
export interface AttachmentRecord {
  readonly id: string;
  readonly family: AttachmentFamily;
  readonly support: string;
  readonly surface: SurfaceKind;
  /** The contact point on the visible surface. */
  readonly contact: THREE.Vector3;
  /** The root position (contact seated by the profile's embed depth along the growth axis). */
  readonly position: THREE.Vector3;
  readonly normal: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
  /** Share of footprint samples supported, and the largest gap seen under the footprint (m). */
  readonly support01: number;
  readonly gap: number;
  /** How far the root is seated into the surface (m): the profile's embed × the asset height. */
  readonly depth: number;
  /** The placed height (m). */
  readonly height: number;
  /** Which candidate was accepted (0 = the intended point). */
  readonly attempt: number;
}

/** Per-request outcome counts and rejection reasons, by family. */
export class PlacementReport {
  evaluated = 0;
  accepted = 0;
  repositioned = 0;
  skipped = 0;
  retries = 0;
  readonly reasons: Record<string, number> = {};
  readonly families: Record<string, { accepted: number; skipped: number }> = {};
  note(family: string, accepted: boolean): void {
    const f = (this.families[family] ??= { accepted: 0, skipped: 0 });
    if (accepted) f.accepted++;
    else f.skipped++;
  }
  reject(reason: Rejection): void {
    this.reasons[reason] = (this.reasons[reason] ?? 0) + 1;
  }
  merge(other: PlacementReport): void {
    this.evaluated += other.evaluated;
    this.accepted += other.accepted;
    this.repositioned += other.repositioned;
    this.skipped += other.skipped;
    this.retries += other.retries;
    for (const [k, v] of Object.entries(other.reasons))
      this.reasons[k] = (this.reasons[k] ?? 0) + v;
    for (const [k, v] of Object.entries(other.families)) {
      const f = (this.families[k] ??= { accepted: 0, skipped: 0 });
      f.accepted += v.accepted;
      f.skipped += v.skipped;
    }
  }
}

/**
 * The growth orientation: the profile's blend of world up and the surface normal, clamped to its
 * largest tilt, then turned by `yaw` about that axis. Safe on vertical and overhanging surfaces.
 */
export function growthOrientation(
  normal: THREE.Vector3,
  profile: AttachmentProfile,
  yaw: number,
  out = new THREE.Quaternion(),
): THREE.Quaternion {
  const axis = new THREE.Vector3()
    .copy(normal)
    .multiplyScalar(1 - profile.growthUp)
    .addScaledVector(UP, profile.growthUp);
  if (axis.lengthSq() < 1e-8) axis.copy(UP);
  axis.normalize();
  const tilt = Math.acos(THREE.MathUtils.clamp(axis.y, -1, 1));
  if (tilt > profile.maxTilt) {
    const side = Math.hypot(axis.x, axis.z);
    if (side < 1e-8) axis.copy(UP);
    else {
      const s = Math.sin(profile.maxTilt) / side;
      axis.set(axis.x * s, Math.cos(profile.maxTilt), axis.z * s);
    }
  }
  out.setFromUnitVectors(UP, axis);
  return out.multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
}

/** Samples of a root footprint: centre and two rings (8 + 8 points) of radius `r`. */
const RING = Array.from({ length: 16 }, (_, i) => {
  const a = (i % 8) * (Math.PI / 4) + (i >= 8 ? Math.PI / 8 : 0),
    k = i >= 8 ? 1 : 0.55;
  return [Math.cos(a) * k, Math.sin(a) * k] as const;
});

/**
 * Multi-point support under a root footprint centred on a contact. Each sample is cast along
 * the support's down direction (minus the surface normal) from just above the footprint plane;
 * a sample is supported if it meets the surface within `tolerance` of the plane (no unsupported
 * gap, no penetration beyond it).
 */
export function footprintSupport(
  query: SurfaceQuery,
  contact: THREE.Vector3,
  normal: THREE.Vector3,
  radius: number,
  tolerance: number,
): { support: number; gap: number } {
  const t1 = new THREE.Vector3(),
    t2 = new THREE.Vector3();
  // A tangent frame on the surface.
  t1.set(1, 0, 0);
  if (Math.abs(normal.x) > 0.9) t1.set(0, 0, 1);
  t1.addScaledVector(normal, -t1.dot(normal)).normalize();
  t2.crossVectors(normal, t1);
  const down = normal.clone().negate(),
    origin = new THREE.Vector3();
  let supported = 1,
    gap = 0;
  for (const [u, v] of RING) {
    origin
      .copy(contact)
      .addScaledVector(t1, u * radius)
      .addScaledVector(t2, v * radius)
      .addScaledVector(normal, tolerance * 3 + 0.05);
    const hit = query.cast(origin, down, tolerance * 6 + 0.1);
    // Signed distance of the hit from the footprint plane (+ above it, - into the surface).
    const d = hit ? hit.point.clone().sub(contact).dot(normal) : -Infinity;
    if (Number.isFinite(d) && Math.abs(d) <= tolerance) supported++;
    // The largest gap or penetration among supported samples (misses count in `support`).
    if (Number.isFinite(d) && Math.abs(d) <= tolerance)
      gap = Math.max(gap, Math.abs(d));
  }
  return { support: supported / (RING.length + 1), gap };
}

/**
 * Candidate offsets around the intended point (× reach): the point itself, then four widening
 * rings of eight, each turned so the rings interleave.
 */
const CANDIDATES: readonly (readonly [number, number])[] = [
  [0, 0],
  ...[0.3, 0.6, 1, 1.5].flatMap((r) =>
    Array.from({ length: 8 }, (_, i) => {
      const a = i * (Math.PI / 4) + r * 1.7;
      return [Math.cos(a) * r, Math.sin(a) * r] as const;
    }),
  ),
];
/** The bounded number of candidates tried per request. */
export const MAX_CANDIDATES = CANDIDATES.length;

/**
 * Attach one asset: try the intended point, then a bounded ring of nearby candidates, until one
 * meets a suitable visible surface with enough support, a permitted slope, no excessive gap or
 * penetration, and free space in the shared index. Registers the accepted occupant. Returns the
 * record, or undefined (skipped; the reason is counted in `report`).
 */
export function attach(
  request: AttachmentRequest,
  query: SurfaceQuery,
  index: OccupancyIndex,
  report?: PlacementReport,
): AttachmentRecord | undefined {
  const p = request.profile,
    tolerance = Math.max(0.01, p.tolerance * request.span),
    radius = p.footprint * request.span;
  if (report) report.evaluated++;
  let last: Rejection = 'noSurface';
  for (let attempt = 0; attempt < CANDIDATES.length; attempt++) {
    if (attempt && report) report.retries++;
    const [u, v] = CANDIDATES[attempt],
      x = request.x + u * request.reach,
      z = request.z + v * request.reach;
    const hit = query.below(x, z, request.top);
    if (!hit || (request.minY !== undefined && hit.point.y < request.minY)) {
      last = 'noSurface';
      continue;
    }
    if (!p.surfaces.includes(hit.kind)) {
      last = 'substrate';
      continue;
    }
    if (Math.acos(THREE.MathUtils.clamp(hit.normal.y, -1, 1)) > p.maxSlope) {
      last = 'slope';
      continue;
    }
    const { support, gap } = footprintSupport(
      query,
      hit.point,
      hit.normal,
      radius,
      tolerance,
    );
    if (support < p.minSupport) {
      last = 'unsupported';
      continue;
    }
    const quaternion = growthOrientation(hit.normal, p, request.yaw),
      axis = UP.clone().applyQuaternion(quaternion),
      position = hit.point
        .clone()
        .addScaledVector(axis, -p.embed * request.height),
      occupant = occupantOf(request.id, p, position, axis, request);
    if (index.conflict(occupant)) {
      last = 'occupied';
      continue;
    }
    index.add(occupant);
    if (report) {
      report.accepted++;
      if (attempt) report.repositioned++;
      report.note(p.family, true);
    }
    return {
      id: request.id,
      family: p.family,
      support: hit.support,
      surface: hit.kind,
      contact: hit.point,
      position,
      normal: hit.normal,
      quaternion,
      support01: support,
      gap,
      depth: p.embed * request.height,
      height: request.height,
      attempt,
    };
  }
  if (report) {
    report.skipped++;
    report.reject(last);
    report.note(p.family, false);
  }
  return undefined;
}

/** The occupant a placement takes (its growth axis may lean; the cylinder covers the lean). */
export function occupantOf(
  id: string,
  p: AttachmentProfile,
  root: THREE.Vector3,
  axis: THREE.Vector3,
  size: { readonly span: number; readonly height: number },
): Occupant {
  const top = root.clone().addScaledVector(axis, size.height),
    cx = (root.x + top.x) / 2,
    cz = (root.z + top.z) / 2,
    lean = Math.hypot(top.x - root.x, top.z - root.z) / 2;
  return {
    id,
    occupancy: p.occupancy,
    family: p.family,
    x: cx,
    z: cz,
    y0: Math.min(root.y, top.y),
    y1: Math.max(root.y, top.y),
    root: p.footprint * size.span + lean,
    body: p.body * size.span + lean,
    growth: p.growth * size.span + p.motion * size.height + lean,
  };
}

/** A protected habitat clearance (an anemone host, a den mouth, a perch): nothing grows inside. */
export function protectedZone(
  id: string,
  x: number,
  y: number,
  z: number,
  radius: number,
  height = radius * 2,
): Occupant {
  return {
    id,
    occupancy: 'protected',
    family: 'protected',
    x,
    z,
    y0: y - height / 2,
    y1: y + height / 2,
    root: radius,
    body: radius,
    growth: radius,
  };
}
