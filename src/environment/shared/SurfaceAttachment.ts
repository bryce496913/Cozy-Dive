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
 *
 * Pass 027C.2 completes it: a request may search in any direction (walls, hulls, ledges), the
 * asset's real shape (`AttachmentShape`: its measured footprint, body samples and sphere proxy)
 * is validated *after* its final transform (footprint support, body penetration of the rock,
 * swept animation clearance and a narrow-phase neighbour check), and every candidate rejection is
 * recorded separately from the logical outcome of the request.
 */
import {
  sphereOverlap,
  worldSpheres,
  type AttachmentShape,
} from './AttachmentShape';
import {
  DISTANCE_STEPS,
  type Rejection,
  type Settled,
} from './PackedPlacements';
import { Print, surfacePrint, type PlacementMemo } from './PlacementMemo';
import { PackedCells } from './PackedCells';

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
  | 'anemone'
  /** Pass 027C.2: crusts, cushions and squirts growing flat on a wall, hull or roof. */
  | 'encrusting';

/** How a family interacts with its neighbours (see `allowedDistance`). */
export type OccupancyClass =
  | 'hard'
  | 'flexible'
  | 'plant'
  | 'protected'
  /** Pass 027C.2: crusts and mats, which grow over one another (never root on one spot). */
  | 'crust';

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
  /**
   * Pass 027C.2: largest share of the body's samples that may be blocked by rigid geometry
   * (outside the permitted attachment region) before the placement counts as penetrating.
   */
  readonly maxPenetration: number;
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
  maxPenetration: 0.06,
});

/** Family-level attachment profiles (asset-specific overrides go through `{ ...profile }`). */
export const ATTACHMENT_PROFILES: Readonly<
  Record<AttachmentFamily, AttachmentProfile>
> = {
  // Narrow encrusting base, branches kept above the rock.
  branching: hardCoral('branching', 0.18, 0.6, 0.04, 0.7, 50),
  cauliflower: hardCoral('cauliflower', 0.25, 0.65, 0.05, 0.6, 50),
  // Broad bases seat naturally and conform to the rock.
  // (Their domes conform to the rock, so a little more of the lower body may meet it.)
  // Pass 027C.2: encrusting domes follow the rock's slope (their real base was measured
  // floating on one side and buried on the other when held near level on a slope).
  massive: {
    ...hardCoral('massive', 0.3, 0.7, 0.07, 0.15, 55),
    maxTilt: 55 * DEG,
    maxPenetration: 0.12,
  },
  brain: {
    ...hardCoral('brain', 0.3, 0.7, 0.07, 0.15, 55),
    maxTilt: 55 * DEG,
    maxPenetration: 0.12,
  },
  // A plate's supporting core attaches; its plates stay near horizontal on any slope.
  // (Pass 027C.2: tables may lean a little with their rock rather than cut into it uphill.)
  plate: hardCoral('plate', 0.12, 0.75, 0.03, 0.78, 65),
  sponge: { ...hardCoral('sponge', 0.22, 0.65, 0.05, 0.75, 55), body: 0.36 },
  soft: {
    ...hardCoral('soft', 0.15, 0.6, 0.04, 0.6, 60),
    occupancy: 'flexible',
    // Pass 027D: the swept envelope matches the shipped sway (peak plant flow × sway ÷ height:
    // the aquarium's 0.05 and the outer reef's 0.06 on a 0.44-unit colony reach 0.17-0.20 h).
    motion: 0.22,
  },
  fan: {
    ...hardCoral('fan', 0.08, 0.6, 0.03, 0.35, 75),
    occupancy: 'flexible',
    maxTilt: 60 * DEG,
    body: 0.1,
    growth: 0.42,
    // Pass 027D: the outer reef's fans (sway 0.035) bend up to 0.071 h at peak flow.
    motion: 0.08,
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
    maxPenetration: 0.12,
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
    maxPenetration: 0.12,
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
    maxPenetration: 0.08,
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
    maxPenetration: 0.1,
  },
  // Crusts, cushions, sponges and squirts on a wall, hull or roof: they grow straight out of the
  // surface whatever its angle (searched along the wall's own direction, see `direction`).
  encrusting: {
    family: 'encrusting',
    occupancy: 'crust',
    surfaces: ['rock', 'reef', 'caveWall', 'ledge', 'wreck', 'wood', 'ice'],
    maxSlope: 180 * DEG,
    footprint: 0.3,
    minSupport: 0.6,
    embed: 0.06,
    tolerance: 0.08,
    growthUp: 0,
    maxTilt: 180 * DEG,
    body: 0.34,
    growth: 0.46,
    motion: 0,
    maxPenetration: 0.12,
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
  /** How far along the ray it was met (m). */
  readonly distance: number;
  /** Geometric (face) normal, facing the ray's origin. */
  readonly normal: THREE.Vector3;
  /**
   * Pass 027C.2: whether the ray met the surface's outward (front) face. Two-sided hits are a
   * convenience; directional attachment and burial checks need the real side.
   */
  readonly facing: boolean;
  readonly kind: SurfaceKind;
  readonly support: string;
}

/** A support's world-space triangles, bucketed in a uniform 3D grid for short ray queries. */
interface TriangleGrid {
  readonly support: SupportSurface;
  readonly box: THREE.Box3;
  readonly tris: Float32Array;
  /** Triangle indices by 0.25 m cell, packed in typed arrays (see `PackedCells`). */
  readonly cells: PackedCells;
  /** Triangles spanning too many cells (large terrain faces), in a coarse grid of their own. */
  readonly large: PackedCells;
  /** Per-triangle stamp of the last cast that tested it (no per-cast set to clear). */
  readonly stamp: Uint32Array;
}
/** Triangles crossing more cells than this go in the coarse `large` grid instead. */
const MAX_CELLS_PER_TRIANGLE = 64;
/** The coarse grid's cell size (m), for large terrain and wall faces. */
const LARGE_CELL = 2;

/**
 * Pass 027C.2: an analytic surface (a terrain height function) for large worlds, where extracting
 * and bucketing every terrain triangle would cost more than it saves. Rays march it and refine the
 * crossing by bisection; its normal comes from the height function's slope.
 */
export interface HeightFieldSupport {
  readonly id: string;
  readonly kind: SurfaceKind;
  readonly height: (x: number, z: number) => number;
  /** Optional x/z bounds (outside them there is no surface). */
  readonly bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
}
/** Grid cell size (m): a few triangles of the library rocks per cell. */
const GRID_CELL = 0.25;
const cellKey = (i: number, j: number, k: number) =>
  ((i + 2048) * 4096 + (j + 2048)) * 4096 + (k + 2048);

/** Every world-space triangle of a mesh (instances included), as 9 floats each. */
function twoSided(mesh: THREE.Mesh): boolean {
  const m = mesh.material;
  return (Array.isArray(m) ? m : [m]).some((x) => x.side === THREE.DoubleSide);
}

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
  for (const m of instances) {
    // Playtest: a mirrored transform (negative determinant) reverses the winding; three.js still
    // draws it front-out, so the stored triangle is re-wound to keep its drawn outward side.
    const mirrored = m.determinant() < 0;
    for (let k = 0; k < count; k++) {
      const corner = k % 3,
        from = mirrored && corner ? k + (corner === 1 ? 1 : -1) : k;
      v.fromBufferAttribute(p, index ? index.getX(from) : from).applyMatrix4(m);
      out[o++] = v.x;
      out[o++] = v.y;
      out[o++] = v.z;
    }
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
  private fields: HeightFieldSupport[] = [];
  private readonly probe = new THREE.Box3();
  private castId = 0;
  /** Supports whose triangles are not laid out yet: with a memory, most visits never cast. */
  private pending: SupportSurface[] = [];
  private readonly supportIds: string[] = [];
  private readonly supportKinds: SurfaceKind[] = [];
  private readonly ordinals = new Map<string, number>();
  readonly memo?: PlacementMemo;
  /** Number of ray queries made (diagnostics and performance reports). */
  queries = 0;

  constructor(supports: readonly SupportSurface[] = [], memo?: PlacementMemo) {
    if (memo?.open()) this.memo = memo;
    for (const s of supports) this.add(s);
  }
  add(support: SupportSurface): void {
    if (!this.memo) return this.lay(support);
    support.mesh.updateWorldMatrix(true, false);
    this.ordinals.set(support.id, this.supportIds.length);
    this.supportIds.push(support.id);
    this.supportKinds.push(support.kind);
    this.memo.note(surfacePrint(support.mesh, support.kind));
    this.pending.push({ ...support, mesh: standIn(support.mesh) });
  }
  /**
   * Astra A13: one measurement of the surfaces (a height, a distance, or none) whose answer the
   * place's memory keeps. For callers that measure in a fixed order; `inputs` are the numbers it
   * depends on. `placeAsset` keeps its own answers.
   */
  once(
    inputs: readonly number[],
    measure: () => number | undefined,
  ): number | undefined {
    const memo = this.memo,
      // To the step it can be shipped with: stones laid on it are supports themselves, so they
      // must come out the same whether it was measured just now or read back.
      rounded = () => {
        const value = measure();
        return value && Math.round(value * DISTANCE_STEPS) / DISTANCE_STEPS;
      };
    if (!memo) return rounded();
    const print = new Print();
    for (const n of inputs) print.add(n);
    const known = memo.recall(print.value);
    if (known) return known.value as number | undefined;
    const value = rounded();
    memo.record(print.value, value);
    return value;
  }
  /** A support by the order it was added (ids change between visits), and back. */
  ordinalOf(id: string): number {
    return this.ordinals.get(id) ?? -1;
  }
  supportAt(ordinal: number): { id: string; kind: SurfaceKind } | undefined {
    const id = this.supportIds[ordinal];
    return id === undefined
      ? undefined
      : { id, kind: this.supportKinds[ordinal] };
  }
  /** Lay a support's triangles out in its grid. */
  private lay(support: SupportSurface): void {
    const steps = this.laySteps(support, Infinity);
    while (!steps.next().done);
  }
  /**
   * Astra A13: lay out every support still waiting, a few milliseconds at a time (a place's
   * surfaces took up to a second in one frame). Nothing to do when the memory answers instead.
   */
  *settle(budget = 8): Generator<void, void> {
    if (this.memo?.replaying) return;
    while (this.pending.length) {
      yield* this.laySteps(this.pending[0], budget);
      this.pending.shift();
      yield;
    }
  }
  private *laySteps(
    support: SupportSurface,
    budget: number,
  ): Generator<void, void> {
    let slice = performance.now();
    const tris = worldTriangles(support.mesh),
      box = new THREE.Box3(),
      cells = new PackedCells(tris.length / 9),
      large = new PackedCells(64),
      lo = [0, 0, 0],
      hi = [0, 0, 0];
    // Two passes over the same triangles (count, then put), so each cell's list is packed in
    // place; triangles are filed in increasing order, so each cell's list keeps that order.
    const each = function* (
      file: (grid: PackedCells, key: number, i: number) => void,
    ): Generator<void, void> {
      for (let i = 0; i < tris.length; i += 9) {
        if (i % 9216 === 0 && performance.now() - slice > budget) {
          yield;
          slice = performance.now();
        }
        let span = 1;
        for (let a = 0; a < 3; a++) {
          const u = tris[i + a],
            v = tris[i + a + 3],
            w = tris[i + a + 6];
          lo[a] = Math.min(u, v, w);
          hi[a] = Math.max(u, v, w);
          span *=
            Math.floor(hi[a] / GRID_CELL) - Math.floor(lo[a] / GRID_CELL) + 1;
        }
        const coarse = span > MAX_CELLS_PER_TRIANGLE,
          grid = coarse ? large : cells,
          size = coarse ? LARGE_CELL : GRID_CELL,
          x1 = Math.floor(hi[0] / size),
          y1 = Math.floor(hi[1] / size),
          z1 = Math.floor(hi[2] / size);
        for (let x = Math.floor(lo[0] / size); x <= x1; x++)
          for (let y = Math.floor(lo[1] / size); y <= y1; y++)
            for (let z = Math.floor(lo[2] / size); z <= z1; z++)
              file(grid, cellKey(x, y, z), i);
      }
    };
    yield* each((grid, key) => grid.count(key));
    cells.seal();
    large.seal();
    yield* each((grid, key, i) => grid.put(key, i));
    cells.finish();
    large.finish();
    box.setFromArray(tris);
    this.grids.push({
      support,
      box,
      tris,
      cells,
      large,
      stamp: new Uint32Array(tris.length / 9),
    });
  }
  /** Add an analytic terrain (see `HeightFieldSupport`). */
  addHeightField(field: HeightFieldSupport): void {
    if (this.memo) {
      this.ordinals.set(field.id, this.supportIds.length);
      this.supportIds.push(field.id);
      this.supportKinds.push(field.kind);
      const print = new Print().text(field.id);
      for (let i = 0; i < 32; i++)
        print.add(field.height((i % 6) * 7 - 17, -i * 3));
      this.memo.note(print.value);
    }
    this.fields.push(field);
  }
  /** Pass 028: stop treating supports as surfaces (e.g. a foundation stone that was not kept). */
  remove(ids: ReadonlySet<string>): void {
    this.grids = this.grids.filter((g) => !ids.has(g.support.id));
    this.pending = this.pending.filter((s) => !ids.has(s.id));
  }
  /** Re-read every support's transform and triangles (after a support moved). */
  refresh(): void {
    const supports = [...this.grids.map((g) => g.support), ...this.pending];
    this.grids = [];
    this.pending = [];
    for (const s of supports) this.add(s);
  }
  get size(): number {
    return this.grids.length + this.pending.length + this.fields.length;
  }
  /** The nearest visible surface along a ray (within `far`), or undefined. */
  cast(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    far = 50,
  ): SurfaceHit | undefined {
    this.queries++;
    if (this.pending.length)
      for (const s of this.pending.splice(0)) this.lay(s);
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
      const stamp = grid.stamp,
        id = (this.castId = (this.castId + 1) >>> 0 || 1);
      const x0 = Math.floor(lo.x / GRID_CELL),
        x1 = Math.floor(hi.x / GRID_CELL),
        y0 = Math.floor(lo.y / GRID_CELL),
        y1 = Math.floor(hi.y / GRID_CELL),
        z0 = Math.floor(lo.z / GRID_CELL),
        z1 = Math.floor(hi.z / GRID_CELL);
      const test = (i: number) => {
        const t = intersect(grid.tris, i, origin, d);
        if (t > 0 && t < best) {
          best = t;
          bestGrid = grid;
          bestTri = i;
        }
      };
      const visit = (x: number, y: number, z: number) => {
        const cells = grid.cells,
          slot = cells.find(cellKey(x, y, z));
        if (slot < 0) return;
        for (let n = cells.start(slot), e = cells.end(slot); n < e; n++) {
          const i = cells.items[n],
            k = i / 9;
          if (stamp[k] === id) continue;
          stamp[k] = id;
          test(i);
        }
      };
      if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) <= 64)
        for (let x = x0; x <= x1; x++)
          for (let y = y0; y <= y1; y++)
            for (let z = z0; z <= z1; z++) visit(x, y, z);
      else {
        // Pass 027C.2: a long ray walks the cells along it at a fine step, not every cell of its
        // bounding box (a 10 m diagonal box holds thousands of empty cells). A triangle is filed
        // in every cell its bounds touch, so the cell the ray crosses it in is always visited.
        const steps = Math.ceil(far / (GRID_CELL * 0.3));
        let last = NaN;
        // Astra A13: only the steps inside the support's own box (nothing is filed outside it).
        const [from, to] = stepsInside(grid.box, origin, d, far, steps);
        for (let k = from; k <= to; k++) {
          const t = (far * k) / steps,
            cx = Math.floor((origin.x + d.x * t) / GRID_CELL),
            cy = Math.floor((origin.y + d.y * t) / GRID_CELL),
            cz = Math.floor((origin.z + d.z * t) / GRID_CELL),
            key = cellKey(cx, cy, cz);
          if (key === last) continue;
          last = key;
          visit(cx, cy, cz);
        }
      }
      if (grid.large.size) {
        // The coarse cells along the segment (few: they are large).
        const steps = Math.ceil(far / (LARGE_CELL * 0.3)),
          [from, to] = stepsInside(grid.box, origin, d, far, steps, LARGE_CELL);
        let last = NaN;
        for (let k = from; k <= to; k++) {
          const t = (far * k) / steps,
            key = cellKey(
              Math.floor((origin.x + d.x * t) / LARGE_CELL),
              Math.floor((origin.y + d.y * t) / LARGE_CELL),
              Math.floor((origin.z + d.z * t) / LARGE_CELL),
            );
          if (key === last) continue;
          last = key;
          const slot = grid.large.find(key);
          if (slot < 0) continue;
          for (
            let n = grid.large.start(slot), e = grid.large.end(slot);
            n < e;
            n++
          ) {
            const i = grid.large.items[n],
              k2 = i / 9;
            if (stamp[k2] === id) continue;
            stamp[k2] = id;
            test(i);
          }
        }
      }
    }
    // Analytic terrains: march the segment, refine the first crossing by bisection.
    let bestField: HeightFieldSupport | undefined;
    for (const field of this.fields) {
      const t = marchField(field, origin, d, best);
      if (t !== undefined && t < best) {
        best = t;
        bestField = field;
        bestGrid = undefined;
      }
    }
    if (bestField) {
      const point = origin.clone().addScaledVector(d, best),
        e = 0.05,
        h = bestField.height,
        normal = new THREE.Vector3(
          h(point.x - e, point.z) - h(point.x + e, point.z),
          2 * e,
          h(point.x, point.z - e) - h(point.x, point.z + e),
        ).normalize(),
        facing = normal.dot(d) < 0;
      if (!facing) normal.negate();
      return {
        point,
        distance: best,
        normal,
        facing,
        kind: bestField.kind,
        support: bestField.id,
      };
    }
    if (!bestGrid) return undefined;
    const found = bestGrid as TriangleGrid,
      tr = found.tris,
      a = new THREE.Vector3().fromArray(tr, bestTri),
      b = new THREE.Vector3().fromArray(tr, bestTri + 3).sub(a),
      c = new THREE.Vector3().fromArray(tr, bestTri + 6).sub(a),
      normal = b.cross(c).normalize(),
      // Playtest: a two-sided surface is drawn from both sides, so either side supports.
      facing = normal.dot(d) < 0 || twoSided(found.support.mesh);
    if (normal.dot(d) >= 0) normal.negate();
    return {
      point: origin.clone().addScaledVector(d, best),
      distance: best,
      normal,
      facing,
      kind: found.support.kind,
      support: found.support.id,
    };
  }
  /** The visible surface straight below (x, z), searching down from `top`. */
  below(x: number, z: number, top: number, far = 50): SurfaceHit | undefined {
    return this.cast(new THREE.Vector3(x, top, z), DOWN, far);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.grids = [];
    this.pending = [];
    this.fields = [];
    this.memo?.close();
  }
  private disposed = false;
}
/** A mesh as it stands now, for laying out later (its owner may be reused for the next stone). */
function standIn(mesh: THREE.Mesh): THREE.Mesh {
  let copy: THREE.Mesh;
  if (mesh instanceof THREE.InstancedMesh) {
    const many = new THREE.InstancedMesh(mesh.geometry, mesh.material, 0);
    many.instanceMatrix = new THREE.InstancedBufferAttribute(
      mesh.instanceMatrix.array.slice(0, mesh.count * 16),
      16,
    );
    many.count = mesh.count;
    copy = many;
  } else copy = new THREE.Mesh(mesh.geometry, mesh.material);
  copy.matrixAutoUpdate = false;
  copy.matrix.copy(mesh.matrixWorld);
  copy.matrixWorld.copy(mesh.matrixWorld);
  return copy;
}
/**
 * The first and last of `steps` even steps along a ray that can lie in a cell the box touches: a
 * ray from 60 m up over a pebble took over a thousand steps to look in two or three cells.
 */
function stepsInside(
  box: THREE.Box3,
  o: THREE.Vector3,
  d: THREE.Vector3,
  far: number,
  steps: number,
  cell = GRID_CELL,
): [number, number] {
  // Not worth working out for a short walk.
  if (steps < 12) return [0, steps];
  let t0 = 0,
    t1 = far;
  for (const a of ['x', 'y', 'z'] as const) {
    const lo = box.min[a] - cell - o[a],
      hi = box.max[a] + cell - o[a];
    if (Math.abs(d[a]) < 1e-12) {
      if (lo > 0 || hi < 0) return [0, -1];
      continue;
    }
    const u = lo / d[a],
      v = hi / d[a];
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return [
    Math.max(0, Math.floor((t0 / far) * steps) - 1),
    Math.min(steps, Math.ceil((t1 / far) * steps) + 1),
  ];
}

/** First crossing of a ray with a height field within `far` (march, then bisect), or undefined. */
function marchField(
  field: HeightFieldSupport,
  o: THREE.Vector3,
  d: THREE.Vector3,
  far: number,
): number | undefined {
  const b = field.bounds,
    at = (t: number) => {
      const x = o.x + d.x * t,
        z = o.z + d.z * t;
      if (b && (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ))
        return undefined;
      return o.y + d.y * t - field.height(x, z);
    };
  const step = Math.max(0.05, Math.min(0.5, far / 64));
  let t0 = 0,
    f0 = at(0);
  for (let t = step; t <= far + 1e-9; t += step) {
    const f = at(Math.min(t, far));
    if (f0 !== undefined && f !== undefined && f0 > 0 && f <= 0) {
      let lo = t0,
        hi = Math.min(t, far);
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2,
          fm = at(mid);
        if (fm !== undefined && fm > 0) lo = mid;
        else hi = mid;
      }
      return hi;
    }
    t0 = Math.min(t, far);
    f0 = f;
  }
  return undefined;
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

/**
 * A cylinder of occupied space: root footprint, solid body and growth around a vertical axis (the
 * broad phase). Pass 027C.2: placements made from a real shape also carry its sphere proxy in
 * world space (`spheres`, with the motion envelope folded in), used by the narrow phase.
 */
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
  /** World-space sphere proxy (x, y, z, r), motion envelope included (narrow phase). */
  readonly spheres?: Float32Array;
}

/**
 * How close two occupants' axes may be (the broad-phase policy, used as is when either has no
 * shape). Natural proximity is allowed (seagrass in dense patches, leaves framing a colony, hard
 * colonies touching at their growth), visible merging is not: no root inside another body, no
 * body through another body, no hard colony's growth deep in another's, nothing inside a
 * protected habitat's clearance.
 */
export function allowedDistance(a: Occupant, b: Occupant): number {
  const pair = (p: OccupancyClass, q: OccupancyClass) =>
    (a.occupancy === p && b.occupancy === q) ||
    (a.occupancy === q && b.occupancy === p);
  if (a.occupancy === 'protected' || b.occupancy === 'protected') {
    // Pass 027C.2: the habitat clearance holds against the other's whole swept growth, not only
    // its central body (a fan's branches or a plant's leaves would otherwise reach in).
    const [prot, other] = a.occupancy === 'protected' ? [a, b] : [b, a];
    return prot.growth + other.growth;
  }
  if (a.occupancy === 'crust' || b.occupancy === 'crust') {
    // Crusts and mats overgrow one another (and the feet of other life): only their roots and
    // the other's solid body are kept apart.
    if (pair('crust', 'crust')) return 0.6 * (a.root + b.root);
    return 0.5 * (a.body + b.body);
  }
  if (pair('plant', 'plant'))
    // Dense patches: roots apart (no duplicated stems), leaves free to mingle.
    return 0.9 * (a.root + b.root) + 0.15 * (a.body + b.body);
  if (pair('hard', 'hard'))
    // Close neighbours: growth may touch; no more than ~15% of either colony interpenetrates.
    return Math.max(a.body + b.body, 0.85 * (a.growth + b.growth));
  if (pair('hard', 'plant') || pair('flexible', 'plant')) {
    const [solid, plant] = a.occupancy === 'plant' ? [b, a] : [a, b];
    // Pass 027C.2: the plant's stems and roots stay outside the colony's body, and most of its
    // swept leaves too (leaves may frame a colony, not grow through it). Was body + body only.
    return Math.max(solid.body + plant.body, 0.7 * (solid.body + plant.growth));
  }
  // Flexible life against hard coral or other flexible life: its swept growth stays clear of
  // the other's body.
  return Math.max(a.body + b.body, 0.75 * (a.growth + b.growth));
}

/**
 * Pass 027C.2: the narrow phase. Two occupants whose growth envelopes overlap are checked by
 * their real shapes (sphere proxies): it is a conflict when more than this share of either's
 * spheres sinks into the other. A branching colony's negative space, a plate over a smaller
 * neighbour and leaves brushing a colony stay allowed; bodies through bodies do not.
 */
export const NARROW_OVERLAP: Readonly<Record<string, number>> = {
  'hard/hard': 0.06,
  'hard/flexible': 0.08,
  'flexible/flexible': 0.12,
  'hard/plant': 0.1,
  'flexible/plant': 0.15,
  'plant/plant': 1,
  'crust/crust': 1,
  'crust/hard': 0.15,
  'crust/flexible': 0.2,
  'crust/plant': 0.3,
};
function narrowLimit(a: OccupancyClass, b: OccupancyClass): number {
  return NARROW_OVERLAP[`${a}/${b}`] ?? NARROW_OVERLAP[`${b}/${a}`] ?? 0.08;
}

/** Whether any sphere (x, y, z, r) enters a protected zone's cylinder. */
function intrudes(zone: Occupant, spheres: Float32Array): boolean {
  for (let i = 0; i < spheres.length; i += 4) {
    const r = spheres[i + 3];
    if (
      Math.hypot(spheres[i] - zone.x, spheres[i + 2] - zone.z) <
        zone.growth + r &&
      spheres[i + 1] + r > zone.y0 &&
      spheres[i + 1] - r < zone.y1
    )
      return true;
  }
  return false;
}

/**
 * The shared occupancy index: a uniform grid over (x, z) so a query only meets nearby occupants.
 * Every placement system registers into the same index.
 */
export class OccupancyIndex {
  private readonly cells = new Map<string, Occupant[]>();
  private readonly byId = new Map<string, Occupant>();
  /** Narrow-phase checks made (diagnostics and performance reports). */
  narrowChecks = 0;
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
  /** Every registered occupant (diagnostics and audits). */
  all(): IterableIterator<Occupant> {
    return this.byId.values();
  }
  /**
   * The first occupant `o` would visibly merge with (optionally only those `against` accepts).
   * Broad phase by axis distance; where both have real shapes, a pair inside the broad-phase
   * distance is only a conflict if their shapes really overlap (the narrow phase), except that
   * roots and protected clearances are always kept.
   */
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
        // Roots never share a place, whatever the broad phase says (a broad measured base can
        // be wider than its family's body radius); plants' roots may touch, as holdfasts in a
        // dense bed do, but not substantially overlap; crusts overgrow each other.
        const rootGap =
          o.occupancy === 'plant' && other.occupancy === 'plant'
            ? 0.5
            : o.occupancy === 'crust' || other.occupancy === 'crust'
              ? 0.6
              : 0.9;
        if (
          o.occupancy !== 'protected' &&
          other.occupancy !== 'protected' &&
          d < rootGap * (o.root + other.root)
        )
          return other;
        if (d >= allowedDistance(o, other)) continue;
        // Habitats keep their whole clearance: with a real shape, none of its swept spheres may
        // enter the habitat's cylinder; without one, its whole growth radius counts.
        if (o.occupancy === 'protected' || other.occupancy === 'protected') {
          const [zone, life] =
            o.occupancy === 'protected' ? [o, other] : [other, o];
          if (!life.spheres || intrudes(zone, life.spheres)) return other;
          continue;
        }
        if (!o.spheres || !other.spheres) return other;
        this.narrowChecks++;
        const limit = narrowLimit(o.occupancy, other.occupancy);
        if (
          sphereOverlap(o.spheres, other.spheres) > limit ||
          sphereOverlap(other.spheres, o.spheres) > limit
        )
          return other;
      }
    return undefined;
  }
  clear(): void {
    this.cells.clear();
    this.byId.clear();
  }
}

/** Why a candidate was rejected (diagnostics). */
export type { Rejection } from './PackedPlacements';

/** A request to attach one asset near an intended point. */
export interface AttachmentRequest {
  readonly id: string;
  readonly profile: AttachmentProfile;
  /**
   * Intended (x, z) and a height above every candidate surface to search down from (the default
   * downward search). With `origin` and `direction`, the search starts at `origin` instead and
   * runs along `direction` (a wall, a hull side, a ledge's underside), its candidates spread in
   * the plane across that direction.
   */
  readonly x: number;
  readonly z: number;
  readonly top: number;
  readonly origin?: THREE.Vector3;
  readonly direction?: THREE.Vector3;
  /** How far along the search direction a surface may be (default: down to `top` - 50 m). */
  readonly far?: number;
  /** Placed size: span across and height (m). */
  readonly span: number;
  readonly height: number;
  /** Deterministic yaw (radians). */
  readonly yaw: number;
  /**
   * How far from the intended point candidates may move (m). Pass 027C.2: this is the real
   * bound: no candidate is tried beyond it.
   */
  readonly reach: number;
  /** Optional lowest surface to accept (stay on the formation, not the sand below). */
  readonly minY?: number;
  /** Only accept surfaces whose identity passes (the intended formation or patch). */
  readonly supports?: (id: string) => boolean;
  /**
   * Pass 027C.2: the asset's real shape and model scale. With them the final transform is
   * validated by the actual footprint, body and sphere proxy; without them the family profile's
   * circular footprint and cylinder are used (as before).
   */
  readonly shape?: AttachmentShape;
  readonly scale?: THREE.Vector3;
  /** Require the outward face of the support (default: always; false only for two-sided surfaces). */
  readonly requireFacing?: boolean;
  /**
   * Pass 027C.2: let the footprint rest on several supports (a hull built of many plates, a cave
   * wall meeting its chimney). Off by default: an unrelated neighbouring rock is not support.
   */
  readonly multiSupport?: boolean;
}

/** Footprint validation of a final transform (Pass 027C.2). */
export interface FootprintResult {
  readonly samples: number;
  readonly supported: number;
  /** Permitted seating (into the surface within the controlled depth). */
  readonly embedded: number;
  /** Over an unsupported gap, with no surface, or sunk too deep. */
  readonly gaps: number;
  readonly missing: number;
  readonly penetrating: number;
  /** Supported share (supported + embedded) of all samples. */
  readonly fraction: number;
  /** Largest meaningful unsupported gap and largest excessive penetration (m). */
  readonly largestGap: number;
  readonly largestPenetration: number;
  /** Spread of the support's normal under the footprint (radians). */
  readonly slopeVariation: number;
}

/** An accepted attachment (world space). The asset's root goes at `position`. */
export interface AttachmentRecord {
  readonly id: string;
  readonly family: AttachmentFamily;
  readonly support: string;
  readonly surface: SurfaceKind;
  /** The contact point on the visible surface. */
  readonly contact: THREE.Vector3;
  /** How far along the search it was met (m). */
  readonly distance: number;
  /** The root position (contact seated by the profile's embed depth along the growth axis). */
  readonly position: THREE.Vector3;
  readonly normal: THREE.Vector3;
  /** The normal the asset is seated to (the mean under a broad base; see `conformedNormal`). */
  readonly seatNormal: THREE.Vector3;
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
  /** Pass 027C.2: the validated final transform (position, quaternion, model scale). */
  readonly matrix: THREE.Matrix4;
  /** The search direction used (support direction). */
  readonly direction: THREE.Vector3;
  /** Footprint, body and animation validation of the final transform. */
  readonly footprint?: FootprintResult;
  /** Share of body samples blocked by rigid geometry, and of swept samples. */
  readonly penetration: number;
  readonly animation: number;
  /** Repositioning distance from the intended point (m). */
  readonly moved: number;
}

/** One logical request's outcome (bounded list in the report). */
export interface PlacementOutcome {
  readonly id: string;
  readonly family: string;
  readonly outcome: 'accepted' | 'repositioned' | 'resized' | 'skipped';
  readonly attempts: number;
  readonly requested: THREE.Vector3;
  readonly final?: THREE.Vector3;
  readonly scale: number;
  readonly reasons: Readonly<Record<string, number>>;
}

/**
 * Per-request outcome counts and rejection reasons, by family. Pass 027C.2: logical requests
 * (`evaluated`, `accepted`, `repositioned`, `resized`, `skipped`, by `families`, and the final
 * failure `reasons`) are counted once each, however many candidates were tried; every candidate
 * attempt and its rejection reason is counted separately (`candidates`, `candidateReasons`).
 */
export class PlacementReport {
  evaluated = 0;
  accepted = 0;
  repositioned = 0;
  resized = 0;
  skipped = 0;
  /** Candidate attempts beyond each request's first (kept for continuity). */
  retries = 0;
  /** Every candidate attempt. */
  candidates = 0;
  readonly reasons: Record<string, number> = {};
  readonly candidateReasons: Record<string, number> = {};
  readonly families: Record<string, { accepted: number; skipped: number }> = {};
  /** The first outcomes in full (bounded, for inspection). */
  readonly outcomes: PlacementOutcome[] = [];
  static readonly MAX_OUTCOMES = 4000;
  note(family: string, accepted: boolean): void {
    const f = (this.families[family] ??= { accepted: 0, skipped: 0 });
    if (accepted) f.accepted++;
    else f.skipped++;
  }
  reject(reason: Rejection): void {
    this.reasons[reason] = (this.reasons[reason] ?? 0) + 1;
  }
  candidate(reason?: Rejection, count = 1): void {
    this.candidates += count;
    if (reason)
      this.candidateReasons[reason] =
        (this.candidateReasons[reason] ?? 0) + count;
  }
  record(o: PlacementOutcome): void {
    if (this.outcomes.length < PlacementReport.MAX_OUTCOMES)
      this.outcomes.push(o);
  }
  merge(other: PlacementReport): void {
    this.evaluated += other.evaluated;
    this.accepted += other.accepted;
    this.repositioned += other.repositioned;
    this.resized += other.resized;
    this.skipped += other.skipped;
    this.retries += other.retries;
    this.candidates += other.candidates;
    for (const [k, v] of Object.entries(other.reasons))
      this.reasons[k] = (this.reasons[k] ?? 0) + v;
    for (const [k, v] of Object.entries(other.candidateReasons))
      this.candidateReasons[k] = (this.candidateReasons[k] ?? 0) + v;
    for (const [k, v] of Object.entries(other.families)) {
      const f = (this.families[k] ??= { accepted: 0, skipped: 0 });
      f.accepted += v.accepted;
      f.skipped += v.skipped;
    }
    for (const o of other.outcomes) this.record(o);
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
 * Multi-point support under a circular root footprint centred on a contact, in the surface's
 * tangent plane (Pass 027C; kept for callers without a shape and for the root audit). Each
 * sample is cast along minus the surface normal; a sample is supported if it meets the surface
 * within `tolerance` of the plane. Pass 027C.2: `gap` is now the largest gap or penetration over
 * *every* sample that found a surface (unsupported ones included), so a footprint half over a
 * hollow reports how deep the hollow is.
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
    const d = hit ? hit.point.clone().sub(contact).dot(normal) : -Infinity;
    if (Number.isFinite(d)) {
      if (Math.abs(d) <= tolerance) supported++;
      gap = Math.max(gap, Math.abs(d));
    }
  }
  return { support: supported / (RING.length + 1), gap };
}

/**
 * Pass 027C.2: validate an asset's *final* transformed footprint. Each of the shape's footprint
 * points is carried through the proposed transform, then the support is sought along minus the
 * growth axis from just above it. A sample is supported when the surface is within `tolerance`
 * of it, embedded when the sample sits inside the surface by no more than `embed` (permitted
 * seating), and otherwise a gap, a miss or an excessive penetration. Only the support the asset
 * attached to counts, unless `anySupport`.
 */
export function transformedFootprint(
  query: SurfaceQuery,
  shape: AttachmentShape,
  matrix: THREE.Matrix4,
  axis: THREE.Vector3,
  tolerance: number,
  embed: number,
  support: string,
  anySupport = false,
): FootprintResult {
  const f = shape.footprint,
    down = axis.clone().negate(),
    point = new THREE.Vector3(),
    origin = new THREE.Vector3(),
    lift = tolerance * 3 + embed + 0.05,
    normals: THREE.Vector3[] = [];
  let supported = 0,
    embedded = 0,
    gaps = 0,
    missing = 0,
    penetrating = 0,
    largestGap = 0,
    largestPenetration = 0;
  for (let i = 0; i < f.length; i += 3) {
    point.set(f[i], f[i + 1], f[i + 2]).applyMatrix4(matrix);
    origin.copy(point).addScaledVector(axis, lift);
    const hit = query.cast(origin, down, lift + tolerance * 4 + 0.1);
    if (!hit || (!anySupport && hit.support !== support)) {
      missing++;
      continue;
    }
    normals.push(hit.normal);
    // Signed distance of the surface from the sample along the axis (+ the sample floats above,
    // - the sample is inside the surface).
    const d = point.clone().sub(hit.point).dot(axis);
    if (Math.abs(d) <= tolerance) supported++;
    else if (d < 0 && -d <= embed + tolerance) embedded++;
    else if (d < 0) {
      penetrating++;
      largestPenetration = Math.max(largestPenetration, -d);
    } else {
      gaps++;
      largestGap = Math.max(largestGap, d);
    }
  }
  let slopeVariation = 0;
  for (const a of normals)
    for (const b of normals)
      slopeVariation = Math.max(
        slopeVariation,
        Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)),
      );
  const samples = f.length / 3;
  return {
    samples,
    supported,
    embedded,
    gaps,
    missing,
    penetrating,
    fraction: (supported + embedded) / Math.max(1, samples),
    largestGap,
    largestPenetration,
    slopeVariation,
  };
}

/**
 * Pass 027C.2: body penetration of the final transform. A spine point just above the permitted
 * attachment region is joined to every body sample; a segment that meets any rigid surface on
 * its way (the support itself included, so a dome sunk into its rock counts, as do branches
 * through a neighbouring boulder) marks that sample blocked. Segment tests work on open and
 * inconsistently wound meshes alike (no inside/outside parity is assumed). Returns the blocked
 * share of the body.
 */
export function bodyPenetration(
  query: SurfaceQuery,
  shape: AttachmentShape,
  matrix: THREE.Matrix4,
  /** Stop once this share is exceeded (the verdict is already known). */
  limit = 1,
): number {
  const b = shape.body;
  if (!b.length) return 0;
  // The spine starts over the attachment origin (the root), just above the seated region.
  const spine = new THREE.Vector3(
      0,
      shape.min.y + shape.rootHeight,
      0,
    ).applyMatrix4(matrix),
    sample = new THREE.Vector3(),
    dir = new THREE.Vector3();
  let blocked = 0;
  for (let i = 0; i < b.length; i += 3) {
    sample.set(b[i], b[i + 1], b[i + 2]).applyMatrix4(matrix);
    dir.subVectors(sample, spine);
    const length = dir.length();
    if (length < 1e-6) continue;
    if (query.cast(spine, dir, length)) {
      blocked++;
      if (blocked / (b.length / 3) > limit) break;
    }
  }
  return blocked / (b.length / 3);
}

/**
 * Pass 027C.2: swept animation clearance. Flexible life bends with the current, most at its top;
 * each body sample above mid-height is swept across the growth axis in four directions by the
 * profile's motion envelope at its height (`motion × h × (y/h)²`, the shaders' anchored-base
 * bend), and any sweep that meets rigid geometry marks the sample. Returns the marked share.
 */
export function animationClearance(
  query: SurfaceQuery,
  shape: AttachmentShape,
  matrix: THREE.Matrix4,
  axis: THREE.Vector3,
  motion: number,
  height: number,
): number {
  const b = shape.body;
  if (!b.length || motion <= 0) return 0;
  const h = Math.max(1e-6, shape.max.y - shape.min.y),
    t1 = new THREE.Vector3(1, 0, 0),
    sample = new THREE.Vector3();
  if (Math.abs(axis.x) > 0.9) t1.set(0, 0, 1);
  t1.addScaledVector(axis, -t1.dot(axis)).normalize();
  const t2 = new THREE.Vector3().crossVectors(axis, t1),
    dirs = [t1, t2, t1.clone().negate(), t2.clone().negate()];
  let considered = 0,
    hit = 0;
  for (let i = 0; i < b.length; i += 3) {
    const u = (b[i + 1] - shape.min.y) / h;
    if (u < 0.5) continue;
    considered++;
    const sweep = motion * height * u * u;
    sample.set(b[i], b[i + 1], b[i + 2]).applyMatrix4(matrix);
    if (dirs.some((d) => query.cast(sample, d, sweep))) hit++;
  }
  return considered ? hit / considered : 0;
}

/**
 * The mean surface normal under an asset's footprint, laid flat on the hit (its scale and yaw
 * applied): broad bases conform to the rock they sit on. Falls back to the hit's own normal.
 */
function conformedNormal(
  query: SurfaceQuery,
  shape: AttachmentShape,
  hit: SurfaceHit,
  scale: THREE.Vector3 | undefined,
  yaw: number,
  p: AttachmentProfile,
): THREE.Vector3 {
  const q = growthOrientation(hit.normal, p, yaw),
    axis = UP.clone().applyQuaternion(q),
    m = new THREE.Matrix4().compose(
      hit.point,
      q,
      scale ?? new THREE.Vector3(1, 1, 1),
    ),
    sum = hit.normal.clone(),
    point = new THREE.Vector3(),
    down = axis.clone().negate(),
    f = shape.footprint,
    size = (shape.max.x - shape.min.x) * m.getMaxScaleOnAxis();
  for (let i = 0; i < f.length; i += 3) {
    point
      .set(f[i], f[i + 1], f[i + 2])
      .applyMatrix4(m)
      .addScaledVector(axis, 0.3 * size + 0.05);
    const h = query.cast(point, down, 0.6 * size + 0.1);
    if (h && h.support === hit.support) sum.add(h.normal);
  }
  return sum.lengthSq() > 1e-8 ? sum.normalize() : hit.normal;
}

/**
 * Candidate offsets around the intended point (× reach): the point itself, then three widening
 * rings of eight, each turned so the rings interleave. Pass 027C.2: the outermost ring is the
 * reach itself (it was 1.5 × reach), so `reach` is the true search bound.
 */
const CANDIDATES: readonly (readonly [number, number])[] = [
  [0, 0],
  ...[0.35, 0.7, 1].flatMap((r) =>
    Array.from({ length: 8 }, (_, i) => {
      const a = i * (Math.PI / 4) + r * 1.7;
      return [Math.cos(a) * r, Math.sin(a) * r] as const;
    }),
  ),
];
/** The bounded number of candidates tried per request. */
export const MAX_CANDIDATES = CANDIDATES.length;

/** A tangent basis across `direction`. */
function across(direction: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
  const t1 = new THREE.Vector3(1, 0, 0);
  if (Math.abs(direction.x) > 0.9) t1.set(0, 0, 1);
  t1.addScaledVector(direction, -t1.dot(direction)).normalize();
  return [t1, new THREE.Vector3().crossVectors(direction, t1)];
}

/** One request's candidates tried: what was accepted, or why nothing was. */
interface Attempted {
  record?: AttachmentRecord;
  last: Rejection;
  attempts: number;
  reasons: Record<string, number>;
}
function requestPrint(r: AttachmentRequest): number {
  const print = new Print()
    .text(r.profile.family)
    .add(r.x)
    .add(r.z)
    .add(r.top)
    .add(r.span)
    .add(r.height)
    .add(r.yaw)
    .add(r.reach)
    .add(r.far ?? -1)
    .add(r.minY ?? -1e9);
  for (const v of [r.origin, r.direction, r.scale])
    if (v) print.add(v.x).add(v.y).add(v.z);
  return print.value;
}
/** Where a seat puts its asset: the one sum for a new attachment and a remembered one. */
function seatedAt(
  request: AttachmentRequest,
  contact: THREE.Vector3,
  normal: THREE.Vector3,
) {
  const p = request.profile,
    // Wall growth grows straight out of its wall; everything else follows its profile's blend.
    quaternion = growthOrientation(normal, p, request.yaw),
    axis = UP.clone().applyQuaternion(quaternion),
    scale = request.scale ?? new THREE.Vector3(1, 1, 1),
    // The asset's real base (its lowest point, not its model origin) is seated on the surface:
    // a foot modelled below the origin no longer sinks into the mud by that much.
    position = contact
      .clone()
      .addScaledVector(
        axis,
        -p.embed * request.height -
          (request.shape ? request.shape.min.y * scale.y : 0),
      ),
    matrix = new THREE.Matrix4().compose(position, quaternion, scale),
    occupant = occupantOf(
      request.id,
      p,
      position,
      axis,
      request,
      request.shape,
      matrix,
    );
  return { quaternion, axis, position, matrix, occupant };
}
/** Where one candidate's search starts, and which way it looks. */
function candidateRay(request: AttachmentRequest) {
  const direction = (request.direction ?? DOWN).clone().normalize(),
    start =
      request.origin ?? new THREE.Vector3(request.x, request.top, request.z),
    [t1, t2] = across(direction);
  return {
    direction,
    from: (attempt: number) => {
      const [u, v] = CANDIDATES[attempt];
      return start
        .clone()
        .addScaledVector(t1, u * request.reach)
        .addScaledVector(t2, v * request.reach);
    },
  };
}
/** `searchAttachment`, or its remembered answer when the place's growth is being put back. */
function tryAttach(
  request: AttachmentRequest,
  query: SurfaceQuery,
  index: OccupancyIndex,
  report: PlacementReport | undefined,
): Attempted {
  const memo = query.memo;
  if (!memo) return searchAttachment(request, query, index, report);
  const key = requestPrint(request),
    known = memo.recall(key)?.value as Settled | undefined;
  if (!known) {
    const found = searchAttachment(request, query, index, report),
      r = found.record;
    memo.record(key, {
      last: found.last,
      attempts: found.attempts,
      reasons: found.reasons,
      ...(r && {
        seat: {
          attempt: r.attempt,
          support: query.ordinalOf(r.support),
          distance: r.distance,
          normal: r.seatNormal.toArray(),
        },
        detail: {
          normal: r.normal.toArray(),
          support01: r.support01,
          gap: r.gap,
          penetration: r.penetration,
          animation: r.animation,
          footprint: r.footprint,
        },
      }),
    } satisfies Settled);
    return found;
  }
  const { last, attempts, seat, detail } = known,
    // A packed answer keeps only the one reason that tells the most.
    reasons = known.reasons ?? { [last]: attempts },
    support = seat && query.supportAt(seat.support);
  if (report) {
    report.retries += attempts - 1;
    if (!seat || known.reasons)
      for (const [reason, n] of Object.entries(reasons))
        report.candidate(reason as Rejection, n);
  }
  if (!seat || !support)
    return { last, attempts, reasons: seat ? {} : reasons };
  report?.candidate();
  const { direction, from } = candidateRay(request),
    contact = from(seat.attempt).addScaledVector(
      direction.clone().normalize(),
      seat.distance,
    ),
    seatNormal = new THREE.Vector3().fromArray(seat.normal),
    { quaternion, position, matrix, occupant } = seatedAt(
      request,
      contact,
      seatNormal,
    ),
    [u, v] = CANDIDATES[seat.attempt];
  // Later placements and the animals still look for room round it.
  index.add(occupant);
  return {
    last,
    attempts,
    reasons: known.reasons ?? {},
    record: {
      id: request.id,
      family: request.profile.family,
      support: support.id,
      surface: support.kind,
      contact,
      distance: seat.distance,
      position,
      normal: detail
        ? new THREE.Vector3().fromArray(detail.normal)
        : seatNormal,
      seatNormal,
      quaternion,
      support01: detail?.support01 ?? 1,
      gap: detail?.gap ?? 0,
      depth: request.profile.embed * request.height,
      height: request.height,
      attempt: seat.attempt,
      matrix,
      direction,
      footprint: detail?.footprint,
      penetration: detail?.penetration ?? 0,
      animation: detail?.animation ?? 0,
      moved: Math.hypot(u * request.reach, v * request.reach),
    },
  };
}

/**
 * Try one request's candidates (no logical accounting): the intended point, then the bounded
 * ring. Each candidate meets the visible surface along the search direction, then its final
 * transform (growth orientation, yaw and model scale) is validated: substrate, facing, slope,
 * the transformed footprint (or the profile's circular footprint without a shape), body
 * penetration, swept animation clearance and the shared occupancy (narrow phase included).
 */
function searchAttachment(
  request: AttachmentRequest,
  query: SurfaceQuery,
  index: OccupancyIndex,
  report: PlacementReport | undefined,
): Attempted {
  const p = request.profile,
    tolerance = Math.max(0.01, p.tolerance * request.span),
    radius = p.footprint * request.span,
    { direction, from } = candidateRay(request),
    directional = request.direction !== undefined,
    // Playtest: a hit on a face's back (a culled underside seen from above) is never a support,
    // whichever way the cast runs: growth there draws floating over nothing.
    requireFacing = request.requireFacing ?? true,
    far = request.far ?? (directional ? 4 : 50),
    reasons: Record<string, number> = {};
  let last: Rejection = 'noSurface',
    attempts = 0;
  const fail = (r: Rejection) => {
    last = r;
    reasons[r] = (reasons[r] ?? 0) + 1;
    report?.candidate(r);
  };
  for (let attempt = 0; attempt < CANDIDATES.length; attempt++) {
    attempts++;
    if (attempt && report) report.retries++;
    const [u, v] = CANDIDATES[attempt],
      hit = query.cast(from(attempt), direction, far);
    if (
      !hit ||
      (request.minY !== undefined && hit.point.y < request.minY) ||
      (request.supports && !request.supports(hit.support))
    ) {
      fail('noSurface');
      continue;
    }
    if (!p.surfaces.includes(hit.kind)) {
      fail('substrate');
      continue;
    }
    if (requireFacing && !hit.facing) {
      fail('facing');
      continue;
    }
    // The angle between the surface and the search: from horizontal for the usual downward
    // search, from the wall's face for a directional one.
    const facingAngle = Math.acos(
      THREE.MathUtils.clamp(-hit.normal.dot(direction), -1, 1),
    );
    if (facingAngle > p.maxSlope) {
      fail('slope');
      continue;
    }
    // A cheap first look at the shared occupancy (before any further ray work).
    {
      const q0 = growthOrientation(hit.normal, p, request.yaw),
        a0 = UP.clone().applyQuaternion(q0),
        r0 = hit.point.clone().addScaledVector(a0, -p.embed * request.height);
      if (
        index.conflict(
          occupantOf(
            request.id,
            p,
            r0,
            a0,
            request,
            request.shape,
            new THREE.Matrix4().compose(
              r0,
              q0,
              request.scale ?? new THREE.Vector3(1, 1, 1),
            ),
          ),
        )
      ) {
        fail('occupied');
        continue;
      }
    }
    // Conform: a broad base sits on the mean of the surface under its whole footprint, not the
    // single normal at its centre (a dome on a rounded rock no longer lifts at its rim).
    const surfaceNormal = request.shape
      ? conformedNormal(
          query,
          request.shape,
          hit,
          request.scale,
          request.yaw,
          p,
        )
      : hit.normal;
    const { quaternion, axis, position, matrix, occupant } = seatedAt(
      request,
      hit.point,
      surfaceNormal,
    );
    // Shared occupancy first: it is cheap, and a crowded spot needs no ray work.
    if (index.conflict(occupant)) {
      fail('occupied');
      continue;
    }
    let footprint: FootprintResult | undefined,
      supported01: number,
      gap: number;
    if (request.shape) {
      footprint = transformedFootprint(
        query,
        request.shape,
        matrix,
        axis,
        tolerance,
        p.embed * request.height,
        hit.support,
        request.multiSupport,
      );
      supported01 = footprint.fraction;
      gap = Math.max(footprint.largestGap, footprint.largestPenetration);
    } else {
      const f = footprintSupport(
        query,
        hit.point,
        hit.normal,
        radius,
        tolerance,
      );
      supported01 = f.support;
      gap = f.gap;
    }
    if (supported01 < p.minSupport) {
      fail('unsupported');
      continue;
    }
    const penetration = request.shape
      ? bodyPenetration(query, request.shape, matrix, p.maxPenetration)
      : 0;
    if (penetration > p.maxPenetration) {
      fail('penetration');
      continue;
    }
    const animation =
      request.shape && p.motion > 0
        ? animationClearance(
            query,
            request.shape,
            matrix,
            axis,
            p.motion,
            request.height,
          )
        : 0;
    if (animation > 0.1) {
      fail('animation');
      continue;
    }
    report?.candidate();
    index.add(occupant);
    return {
      attempts,
      last,
      reasons,
      record: {
        id: request.id,
        family: p.family,
        support: hit.support,
        surface: hit.kind,
        contact: hit.point,
        distance: hit.distance,
        position,
        normal: hit.normal,
        seatNormal: surfaceNormal,
        quaternion,
        support01: supported01,
        gap,
        depth: p.embed * request.height,
        height: request.height,
        attempt,
        matrix,
        direction,
        footprint,
        penetration,
        animation,
        moved: Math.hypot(u * request.reach, v * request.reach),
      },
    };
  }
  return { last, attempts, reasons };
}

/**
 * Attach one asset: try the intended point, then a bounded ring of nearby candidates, until one
 * passes every check (see `tryAttach`). Registers the accepted occupant. Returns the record, or
 * undefined (skipped; the reason is counted in `report`). One logical request.
 */
export function attach(
  request: AttachmentRequest,
  query: SurfaceQuery,
  index: OccupancyIndex,
  report?: PlacementReport,
): AttachmentRecord | undefined {
  return placeAsset([request], query, index, report)?.record;
}

/**
 * Pass 027C.2: one logical placement with bounded fallbacks: each variant (the intended asset,
 * then e.g. a modestly smaller one) is tried in turn over the same bounded candidates; the first
 * that passes is accepted. Counted once in the report (accepted, repositioned, resized or
 * skipped), with every candidate counted separately. Returns the record and the variant used.
 */
export function placeAsset(
  variants: readonly AttachmentRequest[],
  query: SurfaceQuery,
  index: OccupancyIndex,
  report?: PlacementReport,
): { record: AttachmentRecord; variant: number } | undefined {
  if (!variants.length) return undefined;
  const first = variants[0],
    reasons: Record<string, number> = {};
  let attempts = 0,
    last: Rejection = 'noSurface';
  if (report) report.evaluated++;
  for (let k = 0; k < variants.length; k++) {
    const r = tryAttach(variants[k], query, index, report);
    attempts += r.attempts;
    last = r.last;
    for (const [key, n] of Object.entries(r.reasons))
      reasons[key] = (reasons[key] ?? 0) + n;
    if (!r.record) continue;
    const outcome =
      k > 0 ? 'resized' : r.record.attempt ? 'repositioned' : 'accepted';
    if (report) {
      report.accepted++;
      if (r.record.attempt) report.repositioned++;
      if (k > 0) report.resized++;
      report.note(first.profile.family, true);
      report.record({
        id: first.id,
        family: first.profile.family,
        outcome,
        attempts,
        requested: new THREE.Vector3(first.x, first.top, first.z),
        final: r.record.position.clone(),
        scale: variants[k].span / first.span,
        reasons,
      });
    }
    return { record: r.record, variant: k };
  }
  // The most informative reason: whatever stopped the candidates that did find a surface.
  const informative = Object.entries(reasons)
    .filter(([k]) => k !== 'noSurface')
    .sort((x, y) => y[1] - x[1])[0];
  if (informative) last = informative[0] as Rejection;
  if (report) {
    report.skipped++;
    report.reject(last);
    report.note(first.profile.family, false);
    report.record({
      id: first.id,
      family: first.profile.family,
      outcome: 'skipped',
      attempts,
      requested: new THREE.Vector3(first.x, first.top, first.z),
      scale: 1,
      reasons,
    });
  }
  return undefined;
}

/**
 * The occupant a placement takes (its growth axis may lean; the cylinder covers the lean). With
 * a shape and its final matrix, it also carries its world sphere proxy, the motion envelope
 * folded in (more towards the top), for the narrow phase.
 */
export function occupantOf(
  id: string,
  p: AttachmentProfile,
  root: THREE.Vector3,
  axis: THREE.Vector3,
  size: { readonly span: number; readonly height: number },
  shape?: AttachmentShape,
  matrix?: THREE.Matrix4,
): Occupant {
  const top = root.clone().addScaledVector(axis, size.height),
    cx = (root.x + top.x) / 2,
    cz = (root.z + top.z) / 2,
    lean = Math.hypot(top.x - root.x, top.z - root.z) / 2;
  // Pass 027C.2: with a real shape, the root is the measured footprint (a kelp holdfast, a plate's
  // stalk), not a share of the whole span (which for kelp includes its fronds).
  let rootRadius = p.footprint * size.span;
  if (shape && matrix) {
    const f = shape.footprint,
      k = Math.max(
        new THREE.Vector3().setFromMatrixColumn(matrix, 0).length(),
        new THREE.Vector3().setFromMatrixColumn(matrix, 2).length(),
      );
    let r0 = 0;
    for (let i = 0; i < f.length; i += 3)
      r0 = Math.max(r0, Math.hypot(f[i], f[i + 2]));
    rootRadius = Math.max(0.02, r0 * k);
  }
  return {
    id,
    occupancy: p.occupancy,
    family: p.family,
    x: cx,
    z: cz,
    y0: Math.min(root.y, top.y),
    y1: Math.max(root.y, top.y),
    root: rootRadius + lean,
    body: p.body * size.span + lean,
    growth: p.growth * size.span + p.motion * size.height + lean,
    spheres:
      shape && matrix
        ? worldSpheres(shape, matrix, (u) => p.motion * size.height * u * u)
        : undefined,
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
