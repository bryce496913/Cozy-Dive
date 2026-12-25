import { addStrata, PALETTE_STRATA } from './Strata';
import * as THREE from 'three';
import type { ConvexCollider } from '../../player/collision';
import { rockCollider } from '../rockCollider';
import { colonyBox } from './CoralColonies';
import { drain } from './AttachmentPlacement';
import { mergePlaced, type PlacedShape } from './mergePlaced';
import { numbersOf } from './rawAttributes';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
const IDENTITY = new THREE.Matrix4();
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { packAttributes } from './packAttributes';
import {
  CORAL_PALETTES,
  coralGeometry,
  coralMaterial,
  coralPlacementShape,
  seedHash,
  type CoralFamily,
} from './CoralLibrary';
import {
  ROCK_LIBRARY_VARIANTS,
  rockLibraryGeometry,
  type RockPalette,
} from './RockLibrary';
import { rockMaterial } from './RockSurface';
import {
  ATTACHMENT_PROFILES,
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
  placeAsset,
  type AttachmentProfile,
  type AttachmentRequest,
  type Occupant,
  type SurfaceKind,
} from './SurfaceAttachment';

/**
 * Pass 027D.2: composed coral gardens. A garden is a local living community: a dominant family
 * with supporting ones, a regional palette (warm, cool or natural), a colony size mix (large
 * centrepieces, medium colonies, small fillers), and optionally a scatter of small, half-buried
 * stone foundations so coral can spread across the sand without growing from bare sediment.
 *
 * Nothing here bypasses the shared attachment system. Foundations are visible stones that become
 * registered supports (`SurfaceQuery.add`) only after their own checks (on the sand, off existing
 * rock, clear of protected habitats and keep-out routes). Candidate roots are sampled from the
 * actual visible triangles (area-weighted, deterministic, up-facing within the family's slope),
 * and every colony is placed by `placeAsset` with its real measured shape at its final scale:
 * footprint support, body penetration, narrow-phase occupancy against every earlier colony,
 * plant and habitat in the same occupancy context. A candidate that fails at every bounded size
 * is skipped, never forced.
 *
 * Rendering: each garden is merged into one mesh per detail tier (near and far) with the shared
 * coral material, under a `THREE.LOD`, so a garden costs two geometries and one draw call at a
 * time and culls as a unit. The colonies keep their exact positions in both tiers (no
 * rerandomising by quality). Only rigid families are composed here (soft corals and fans keep
 * their own animated systems).
 */
export type GardenFamily = Extract<
  CoralFamily,
  'branching' | 'cauliflower' | 'massive' | 'brain' | 'plate' | 'sponge'
>;
export type GardenTone = 'warm' | 'cool' | 'natural';

export interface GardenSpec {
  /** Stable identifier (also the seed's salt). */
  readonly id: string;
  /** Garden centre and radius (m). */
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  /** Relative weights of the families present (dominant first by weight). */
  readonly families: Partial<Record<GardenFamily, number>>;
  readonly tone: GardenTone;
  /** Colonies wanted (an upper bound: the garden stops earlier if nothing more fits). */
  readonly colonies: number;
  /** Small stone foundations to lay on the sand inside the garden (0: none). */
  readonly foundations?: number;
  readonly seed: number;
}

export interface GardenWorld {
  readonly query: SurfaceQuery;
  readonly index: OccupancyIndex;
  readonly report?: PlacementReport;
  /** Visible supports to sample candidate roots from (rock, reef, wreck). */
  readonly supports: readonly THREE.Mesh[];
  /** The world's stone palette for foundations. */
  readonly palette: RockPalette;
  /** A medium colony's span (m); large and small are multiples of it. */
  readonly span: number;
  /** Profile overrides per family (a world's own surfaces). */
  readonly profiles?: Partial<Record<GardenFamily, AttachmentProfile>>;
  /** Circles (x, z, r) where nothing new may go: routes, passages, interactions. */
  readonly keepOut?: readonly { x: number; z: number; r: number }[];
  /** Surfaces foundations may rest on (default sand and sediment). */
  readonly sediment?: readonly SurfaceKind[];
  /** Highest root (m), e.g. below the water surface or a cavern roof. */
  readonly maxY?: number;
  /** Pass 029C review: lowest root (m), e.g. the ship's decks only, never its lower hull. */
  readonly minY?: number;
  /**
   * Pass 029C review: roots refused here (and a little above, the colony's body), e.g. inside the
   * wreck's hold and rooms, which stay dark and bare.
   */
  readonly exclude?: (p: THREE.Vector3) => boolean;
  /** Distance (m) from a garden's edge beyond which its far tier draws. */
  readonly lodDistance: number;
  /**
   * Playtest: share of foundations laid as tall boulders (2.2-4x a stone, up to as tall as wide),
   * so the gardens rise at different heights. Boulders stay even where no coral took.
   */
  readonly boulders?: number;
  /** Playtest: rock arches to swim through (centre, width in metres, yaw). */
  readonly arches?: readonly {
    x: number;
    z: number;
    width: number;
    yaw: number;
  }[];
}

/** Composition guidance: the share of large, medium and small colonies. */
export const GARDEN_SIZE_MIX = [
  { name: 'large', share: 0.15, span: 1.45 },
  { name: 'medium', share: 0.45, span: 1 },
  { name: 'small', share: 0.4, span: 0.62 },
] as const;
/** Bounded smaller sizes a colony retries at before it is skipped. */
export const GARDEN_RETRY_SCALES = [0.82, 0.66] as const;
/** Candidate roots sampled per wanted colony (the bound on work per garden). */
export const GARDEN_CANDIDATES_PER_COLONY = 7;
/**
 * Pass 029A: the async build yields after this long (ms) of work, so the page (its frames, input
 * and menu) stays responsive while a world's gardens grow.
 */
export const GARDEN_SLICE_MS = 12;
/** Share of the switch distance a garden must come back by before it is redrawn in full. */
const GARDEN_LOD_HYSTERESIS = 0.12;
const GARDEN_LOD_RADIUS = 9;
/** Template seeds per family: geometry is shared by every colony drawn from one template. */
const TEMPLATE_SEEDS = [11, 29, 47, 83, 131, 197] as const;

export interface GardenResult {
  readonly id: string;
  readonly colonies: number;
  readonly foundations: number;
  readonly candidates: number;
  readonly byFamily: Readonly<Record<string, number>>;
  readonly bySize: Readonly<Record<string, number>>;
  /** Root positions of the accepted colonies (diagnostics). */
  readonly roots: readonly THREE.Vector3[];
}

export interface CoralGardens {
  readonly root: THREE.Group;
  readonly gardens: readonly GardenResult[];
  readonly colonies: number;
  readonly foundations: number;
  readonly ms: number;
  /** Playtest: solid boulders (the swimmer and fish cannot pass through them). */
  readonly colliders: readonly ConvexCollider[];
  dispose(): void;
}

/** Deterministic hash in [0, 1). */
function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const salt = (id: string) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++)
    h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** The palette variants of a family whose colour reads as the tone (falls back to all). */
export function tonePalettes(family: CoralFamily, tone: GardenTone): number[] {
  const out: number[] = [],
    c = new THREE.Color(),
    hsl = { h: 0, s: 0, l: 0 };
  CORAL_PALETTES[family].forEach((stops, i) => {
    c.setHex(stops[2]).getHSL(hsl);
    const deg = hsl.h * 360,
      kind: GardenTone =
        hsl.s < 0.22
          ? 'natural'
          : deg < 45 || deg > 300
            ? 'warm'
            : deg > 150
              ? 'cool'
              : 'natural';
    if (kind === tone) out.push(i);
  });
  return out.length ? out : CORAL_PALETTES[family].map((_, i) => i);
}

/** Every face growth could be sown on, in world space, and where it is. */
interface SowingGround {
  readonly tris: Float32Array;
  readonly area: Float64Array;
  /** Each face's centre (x, z). */
  readonly at: Float64Array;
}
/**
 * The faces of `meshes` that point up (at least `minUp`) and lie below `maxY`. Model and performance
 * pass: walked once for a place, not once for each of its gardens.
 */
function* sowingGround(
  meshes: readonly THREE.Mesh[],
  minUp: number,
  maxY: number,
): Generator<void, SowingGround> {
  const tris: number[] = [],
    areas: number[] = [],
    at: number[] = [],
    m = new THREE.Matrix4(),
    world = new THREE.Matrix4(),
    // The three corners in turn.
    v = new Float64Array(9);
  let slice = performance.now();
  for (const mesh of meshes) {
    if (!mesh.visible) continue;
    mesh.updateWorldMatrix(true, false);
    const position = mesh.geometry.getAttribute('position'),
      p = numbersOf(position),
      idx = mesh.geometry.index?.array,
      count = idx ? idx.length : position.count,
      instances = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
    for (let k = 0; k < instances; k++) {
      if (mesh instanceof THREE.InstancedMesh) {
        mesh.getMatrixAt(k, m);
        world.multiplyMatrices(mesh.matrixWorld, m);
      } else world.copy(mesh.matrixWorld);
      const e = world.elements;
      for (let t = 0; t < count; t += 3) {
        if (t % 6144 === 0 && performance.now() - slice > GARDEN_SLICE_MS) {
          yield;
          slice = performance.now();
        }
        for (let c = 0; c < 3; c++) {
          const i = (idx ? idx[t + c] : t + c) * 3,
            x = p[i],
            y = p[i + 1],
            z = p[i + 2];
          v[c * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
          v[c * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          v[c * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        if ((v[1] + v[4] + v[7]) / 3 > maxY) continue;
        const ux = v[3] - v[0],
          uy = v[4] - v[1],
          uz = v[5] - v[2],
          wx = v[6] - v[0],
          wy = v[7] - v[1],
          wz = v[8] - v[2],
          nx = uy * wz - uz * wy,
          ny = uz * wx - ux * wz,
          nz = ux * wy - uy * wx,
          area = Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
        // Upward-facing only (by winding): a face drawn one-sided from above, never an underside.
        if (area < 1e-5 || ny / (2 * area) < minUp) continue;
        for (let n = 0; n < 9; n++) tris.push(v[n]);
        areas.push(area);
        at.push((v[0] + v[3] + v[6]) / 3, (v[2] + v[5] + v[8]) / 3);
      }
    }
  }
  return {
    tris: new Float32Array(tris),
    area: new Float64Array(areas),
    at: new Float64Array(at),
  };
}
/** The part of `grounds` inside a circle, with cumulative areas. */
function groundWithin(
  grounds: readonly SowingGround[],
  x: number,
  z: number,
  r: number,
): { tris: Float32Array; area: Float64Array } {
  const inside = grounds.map(({ area, at }) => {
      const list: number[] = [];
      for (let i = 0; i < area.length; i++)
        if (!(Math.hypot(at[2 * i] - x, at[2 * i + 1] - z) > r)) list.push(i);
      return list;
    }),
    n = inside.reduce((sum, list) => sum + list.length, 0),
    tris = new Float32Array(n * 9),
    area = new Float64Array(n);
  let o = 0,
    total = 0;
  inside.forEach((list, g) => {
    const from = grounds[g];
    for (const i of list) {
      for (let k = 0; k < 9; k++) tris[o * 9 + k] = from.tris[i * 9 + k];
      area[o++] = total += from.area[i];
    }
  });
  return { tris, area };
}
/** Up-facing visible triangles of `meshes` inside a circle, with cumulative areas. */
export function surfaceTriangles(
  meshes: readonly THREE.Mesh[],
  x: number,
  z: number,
  r: number,
  minUp: number,
  maxY: number,
): { tris: Float32Array; area: Float64Array } {
  return groundWithin([drain(sowingGround(meshes, minUp, maxY))], x, z, r);
}

/** A point on the sampled surface, area-weighted (deterministic for a given `u, v, w`). */
export function samplePoint(
  s: { tris: Float32Array; area: Float64Array },
  u: number,
  v: number,
  w: number,
  out: THREE.Vector3,
): THREE.Vector3 | undefined {
  const n = s.area.length;
  if (!n) return undefined;
  const target = u * s.area[n - 1];
  let lo = 0,
    hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s.area[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  let a = v,
    b = w;
  if (a + b > 1) {
    a = 1 - a;
    b = 1 - b;
  }
  const t = s.tris,
    o = lo * 9;
  out.set(
    t[o] + a * (t[o + 3] - t[o]) + b * (t[o + 6] - t[o]),
    t[o + 1] + a * (t[o + 4] - t[o + 1]) + b * (t[o + 7] - t[o + 1]),
    t[o + 2] + a * (t[o + 5] - t[o + 2]) + b * (t[o + 8] - t[o + 2]),
  );
  return out;
}

/** Astra A08: how far one species spreads before another takes over, in medium colonies. */
export const GARDEN_PATCH = 3.4;
/** Share of colonies that keep to their patch's species and colour; the rest are strays. */
export const GARDEN_PATCH_SHARE = 0.8;
/**
 * Astra A08: the species patch at (x, z). Corals spread by budding and by larvae settling near
 * their own kind, so a garden is a few irregular patches with strays between them, not a random
 * family for every colony. Patches are the areas nearest to jittered points, one per cell of
 * `size` metres; the result is the patch's own two numbers in [0, 1): one picks its family from
 * the garden's mix, the other its colour.
 */
export function gardenPatch(
  x: number,
  z: number,
  size: number,
  seed: number,
): { family: number; colour: number } {
  const gx = Math.floor(x / size),
    gz = Math.floor(z / size);
  let best = Infinity,
    id = 0;
  for (let i = gx - 1; i <= gx + 1; i++)
    for (let k = gz - 1; k <= gz + 1; k++) {
      const cell = (Math.imul(i, 73856093) ^ Math.imul(k, 19349663)) + seed,
        px = (i + 0.15 + 0.7 * seedHash(cell, 21)) * size,
        pz = (k + 0.15 + 0.7 * seedHash(cell, 22)) * size,
        d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < best) {
        best = d;
        id = cell;
      }
    }
  return { family: seedHash(id, 23), colour: seedHash(id, 24) };
}

/** Shared per-template geometry (family, template, palette, detail), built once per build. */
class Templates {
  private readonly cache = new Map<string, THREE.BufferGeometry>();
  get(
    family: GardenFamily,
    seed: number,
    variant: number,
    design: number,
    detail: 0 | 1,
  ): THREE.BufferGeometry {
    const key = `${family}/${seed}/${variant}/${design}/${detail}`;
    let g = this.cache.get(key);
    if (!g) {
      const built = coralGeometry({ family, seed, variant, design, detail });
      g = built.index ? built.toNonIndexed() : built;
      if (g !== built) built.dispose();
      for (const name of Object.keys(g.attributes))
        if (!['position', 'normal', 'color'].includes(name))
          g.deleteAttribute(name);
      this.cache.set(key, g);
    }
    return g;
  }
  dispose(): void {
    for (const g of this.cache.values()) g.dispose();
    this.cache.clear();
  }
}

/**
 * Lay out and attach a world's coral gardens (in order: each garden's foundations, then its
 * colonies, largest first). Registers foundations in `world.query` and every colony in
 * `world.index`, so plants and growth placed afterwards respect them. Deterministic.
 */
export function buildCoralGardens(
  specs: readonly GardenSpec[],
  world: GardenWorld,
): CoralGardens {
  const steps = gardenSteps(specs, world);
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

/**
 * Pass 028: the same gardens, built in short slices (Pass 029A) with `pause()` between them (a large
 * world's placement no longer holds one long frame). Identical placements to `buildCoralGardens`.
 */
export async function buildCoralGardensAsync(
  specs: readonly GardenSpec[],
  world: GardenWorld,
  pause: () => Promise<void>,
  cancelled: () => boolean = () => false,
): Promise<CoralGardens | undefined> {
  const steps = gardenSteps(specs, world);
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
    await pause();
    // Pass 029B: the world was released while its gardens grew: stop, freeing what was built.
    if (cancelled()) {
      try {
        steps.throw(GARDEN_CANCELLED);
      } catch (error) {
        if (error !== GARDEN_CANCELLED) throw error;
      }
      return undefined;
    }
  }
}

/** Pass 029B: thrown into a garden build to stop it (its `finally` frees what it made). */
const GARDEN_CANCELLED = new Error('Coral garden build cancelled');

/**
 * The gardens' placement as steps: each `yield` is a point where a caller may let a frame be
 * drawn (about every `GARDEN_SLICE_MS` of work). Run to the end it gives the same placements as
 * `buildCoralGardens`; abandoned early (`return()`), its `finally` frees what it made.
 */
export function* gardenSteps(
  specs: readonly GardenSpec[],
  world: GardenWorld,
): Generator<void, CoralGardens> {
  let slice = performance.now();
  const start = slice,
    root = new THREE.Group(),
    templates = new Templates(),
    coral = coralMaterial(),
    stone = addStrata(rockMaterial(), PALETTE_STRATA[world.palette]),
    owned: THREE.BufferGeometry[] = [],
    results: GardenResult[] = [],
    keepOut = world.keepOut ?? [],
    sediment = world.sediment ?? ['sand', 'sediment'],
    maxY = world.maxY ?? Infinity,
    down = new THREE.Vector3(0, -1, 0),
    from = new THREE.Vector3(),
    point = new THREE.Vector3(),
    above = new THREE.Vector3(),
    stoneMesh = new THREE.Mesh(new THREE.BufferGeometry()),
    minUp = Math.cos((60 * Math.PI) / 180),
    ground = yield* sowingGround(world.supports, minUp, maxY);
  root.name = 'Coral gardens';
  stone.name = 'Pass027D2_foundation';
  coral.name = 'Pass027D2_coral_garden';
  // Pass 029B: a build stopped part way (its world released) frees what it made so far.
  let finished = false,
    current: THREE.BufferGeometry[] = [];
  try {
    const blocked = (x: number, z: number, r: number) =>
      keepOut.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + r);
    const colliders: ConvexCollider[] = [];
    // Playtest: rock arches to swim through, laid first on open sediment (registered supports, so
    // the gardens grow over them). Seated a third of their height into the floor.
    for (const [k, arch] of (world.arches ?? []).entries()) {
      const ground = world.query.once([arch.x, arch.z], () => {
        from.set(arch.x, 60, arch.z);
        return world.query.cast(from, down, 120)?.point.y;
      });
      if (ground === undefined || ground > maxY) continue;
      const g = rockLibraryGeometry({
        family: 'arch',
        variant: k,
        palette: world.palette,
      });
      g.computeBoundingBox();
      const box = g.boundingBox!,
        k0 = arch.width / Math.max(1e-6, box.max.x - box.min.x),
        matrix = new THREE.Matrix4().compose(
          new THREE.Vector3(
            arch.x,
            ground - box.min.y * k0 - 0.12 * (box.max.y - box.min.y) * k0,
            arch.z,
          ),
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            arch.yaw,
          ),
          new THREE.Vector3(k0, k0, k0),
        );
      // Playtest: the arch is solid. Convex slabs across its width (legs and span), so the
      // opening between them stays clear to swim through.
      colliders.push(...archColliders(g, matrix));
      g.applyMatrix4(matrix);
      stoneMesh.geometry = g;
      stoneMesh.updateMatrixWorld(true);
      world.query.add({ mesh: stoneMesh, kind: 'rock', id: `arch${k}` });
      owned.push(g);
      const mesh = new THREE.Mesh(g, stone);
      mesh.name = `Rock arch ${k}`;
      root.add(mesh);
    }
    let colonies = 0,
      foundations = 0;
    for (const spec of specs) {
      const random = rand(spec.seed ^ salt(spec.id)),
        byFamily: Record<string, number> = {},
        bySize: Record<string, number> = {},
        near: PlacedShape[] = [],
        far: PlacedShape[] = [],
        stones: THREE.BufferGeometry[] = [],
        laid: { x: number; z: number; r: number }[] = [],
        boulderIds = new Set<string>();
      current = stones;
      // 1. Foundations: small stones half-buried in the sand, so coral can spread off the rock.
      for (
        let i = 0, tries = 0;
        i < (spec.foundations ?? 0) && tries < 40 * (spec.foundations ?? 0);
        tries++
      ) {
        if (performance.now() - slice > GARDEN_SLICE_MS) {
          yield;
          slice = performance.now();
        }
        const angle = random() * Math.PI * 2,
          dist = Math.sqrt(random()) * spec.radius,
          x = spec.x + Math.cos(angle) * dist,
          z = spec.z + Math.sin(angle) * dist,
          big = random() < (world.boulders ?? 0),
          width =
            world.span *
            (0.55 + random() * 0.55) *
            (big ? 2.2 + random() * 1.8 : 1),
          r = width / 2;
        if (blocked(x, z, r)) continue;
        if (laid.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + r + 0.08))
          continue;
        // The height of open sediment here, if the whole stone can rest on it.
        const ground = world.query.once([x, z, width], () => {
          from.set(x, 60, z);
          const hit = world.query.cast(from, down, 120);
          if (!hit || !sediment.includes(hit.kind) || hit.point.y > maxY)
            return undefined;
          // No rock under any of its edge.
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            from.set(x + Math.cos(a) * r, 60, z + Math.sin(a) * r);
            const h = world.query.cast(from, down, 120);
            if (
              !h ||
              !sediment.includes(h.kind) ||
              Math.abs(h.point.y - hit.point.y) >= 0.25 * width
            )
              return undefined;
          }
          return hit.point.y;
        });
        if (ground === undefined) continue;
        // Clear of protected habitats and every placed colony.
        const probe: Occupant = {
          id: `${spec.id}/stone-probe`,
          occupancy: 'hard',
          family: 'massive',
          x,
          z,
          y0: ground - 0.2,
          y1: ground + width,
          root: r,
          body: r,
          growth: r,
        };
        if (world.index.conflict(probe)) continue;
        const family = big
            ? random() < 0.5
              ? 'boulder'
              : 'mound'
            : random() < 0.6
              ? 'pebble'
              : 'rounded',
          g = rockLibraryGeometry({
            family,
            variant: Math.floor(random() * ROCK_LIBRARY_VARIANTS),
            palette: world.palette,
          });
        g.computeBoundingBox();
        const box = g.boundingBox!,
          sx = width / Math.max(1e-6, box.max.x - box.min.x),
          sy = sx * (big ? 0.6 + random() * 0.45 : 0.42 + random() * 0.2),
          sz = sx * (0.8 + random() * 0.35),
          height = (box.max.y - box.min.y) * sy,
          // Low and partly buried: about 55% of the stone below the sand.
          y = ground + (big ? 0.65 : 0.45) * height - box.max.y * sy;
        const matrix = new THREE.Matrix4().compose(
          new THREE.Vector3(x, y, z),
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            random() * Math.PI * 2,
          ),
          new THREE.Vector3(sx, sy, sz),
        );
        g.applyMatrix4(matrix);
        // A registered visible support from now on (its exact triangles, nothing larger).
        stoneMesh.geometry = g;
        stoneMesh.updateMatrixWorld(true);
        world.query.add({
          mesh: stoneMesh,
          kind: 'rock',
          id: `${spec.id}/stone${i}`,
        });
        if (big) boulderIds.add(`${spec.id}/stone${i}`);
        stones.push(g);
        laid.push({ x, z, r });
        i++;
      }
      // Which foundations a colony actually took root on (Pass 028: the rest are taken away).
      const used = new Set<string>(),
        roots: THREE.Vector3[] = [];
      // 2. Candidate roots on the visible rock (and the new stones), area-weighted.
      const stoneMeshes = stones.map((g) => new THREE.Mesh(g)),
        surface = groundWithin(
          [ground, yield* sowingGround(stoneMeshes, minUp, maxY)],
          spec.x,
          spec.z,
          spec.radius,
        ),
        weights = Object.entries(spec.families) as [GardenFamily, number][],
        total = weights.reduce((s, [, w]) => s + w, 0),
        pick = (u: number): GardenFamily => {
          let acc = 0;
          for (const [f, w] of weights) {
            acc += w / total;
            if (u < acc) return f;
          }
          return weights[weights.length - 1][0];
        };
      // Largest first, then medium, then the small gap fillers.
      const plan: { size: (typeof GARDEN_SIZE_MIX)[number] }[] = [];
      for (const size of GARDEN_SIZE_MIX)
        for (let k = 0; k < Math.round(size.share * spec.colonies); k++)
          plan.push({ size });
      let accepted = 0,
        candidates = 0;
      const budget = spec.colonies * GARDEN_CANDIDATES_PER_COLONY;
      for (const { size } of plan) {
        if (candidates >= budget) break;
        if (performance.now() - slice > GARDEN_SLICE_MS) {
          yield;
          slice = performance.now();
        }
        // Each wanted colony gets a few candidate spots; the first valid one wins.
        for (
          let attempt = 0;
          attempt < GARDEN_CANDIDATES_PER_COLONY && candidates < budget;
          attempt++
        ) {
          candidates++;
          const at = samplePoint(surface, random(), random(), random(), point);
          if (!at) break;
          // The same draws as ever, so only the choice made with them follows the patch.
          const patch = gardenPatch(
              at.x,
              at.z,
              world.span * GARDEN_PATCH,
              spec.seed,
            ),
            strayFamily = random(),
            stray =
              seedHash(Math.floor(strayFamily * 1e6), 25) > GARDEN_PATCH_SHARE,
            family = pick(stray ? strayFamily : patch.family),
            seed = TEMPLATE_SEEDS[Math.floor(random() * TEMPLATE_SEEDS.length)],
            palettes = tonePalettes(family, spec.tone),
            // Mostly the patch's own colour in the garden's tone, now and then an accent.
            toned = random() < 0.85,
            shade = random(),
            variant = toned
              ? palettes[
                  Math.floor((stray ? shade : patch.colour) * palettes.length)
                ]
              : Math.floor(shade * CORAL_PALETTES[family].length),
            span = world.span * size.span * (0.85 + random() * 0.3);
          if (blocked(at.x, at.z, span / 2)) continue;
          const { shape, scale: k0 } = coralPlacementShape(family, seed, 1),
            own = shape.max.clone().sub(shape.min),
            unit = span / Math.max(1e-6, own.x * k0.x, own.z * k0.z),
            profile = world.profiles?.[family] ?? ATTACHMENT_PROFILES[family],
            request = (k: number): AttachmentRequest => ({
              id: `${spec.id}#${accepted}.${attempt}`,
              profile,
              x: at.x,
              z: at.z,
              top: at.y + own.y * k0.y * unit * k + 0.4,
              far: own.y * k0.y * unit * k + 1.2,
              span: span * k,
              height: own.y * k0.y * unit * k,
              yaw: random() * Math.PI * 2,
              reach: Math.max(0.1, 0.35 * span),
              minY: at.y - 0.3,
              shape,
              scale: k0.clone().multiplyScalar(unit * k),
            }),
            placed = placeAsset(
              [1, ...GARDEN_RETRY_SCALES].map(request),
              world.query,
              world.index,
              world.report,
            );
          if (!placed || placed.record.position.y > maxY) continue;
          if (placed.record.position.y < (world.minY ?? -Infinity)) continue;
          if (world.exclude) {
            const at = placed.record.position;
            if (
              world.exclude(at) ||
              world.exclude(above.set(at.x, at.y + 0.6, at.z))
            )
              continue;
          }
          // The rendered template already carries its seed's size: the placement scale's `k0` is
          // that size relative to the measured shape, so the drawn colony is `unit × retry size`.
          const kv = placed.variant
              ? GARDEN_RETRY_SCALES[placed.variant - 1]
              : 1,
            m = new THREE.Matrix4().compose(
              placed.record.position,
              placed.record.quaternion,
              new THREE.Vector3(1, 1, 1).multiplyScalar(unit * kv),
            );
          // Local colour patches cross family boundaries. Match both tiers
          // and vary individual colonies without consuming placement RNG.
          const root = placed.record.position;
          const warmth =
            0.09 * Math.sin(root.x * 0.74 + root.z * 0.58) +
            0.045 * Math.cos(root.y * 2 + root.z);
          const tint = new THREE.Color(
            1 + warmth,
            1 + warmth * 0.18,
            1 - warmth * 0.72,
          );
          for (const [list, detail] of [
            [near, 1],
            [far, 0],
          ] as const)
            list.push({
              geometry: templates.get(
                family,
                seed,
                variant,
                accepted % 2,
                detail,
              ),
              matrix: m,
              tint,
            });
          used.add(placed.record.support);
          roots.push(placed.record.position.clone());
          byFamily[family] = (byFamily[family] ?? 0) + 1;
          bySize[size.name] = (bySize[size.name] ?? 0) + 1;
          accepted++;
          break;
        }
      }
      stoneMeshes.length = 0;
      if (performance.now() - slice > GARDEN_SLICE_MS / 2) {
        yield;
        slice = performance.now();
      }
      // One mesh per tier. 8-bit normals and colours (beta playtest, iPhone memory: the merged
      // colonies are the largest meshes beyond the tank).
      const nearG =
          near.length &&
          mergePlaced(near, true, (box) =>
            // Playtest: every hard colony is solid to the swimmer (a box round the drawn colony,
            // trimmed a little so its tips can still be brushed past); small ones were not.
            colliders.push(colonyBox(box)),
          ),
        farG = near.length && mergePlaced(far, true);
      if (nearG && farG) owned.push(nearG, farG);
      // Pass 028: a foundation no colony grew on reads as a bare pale stone on the sand (it was laid
      // only to carry coral): it leaves the surfaces and is not drawn.
      const bare = new Set<string>(),
        kept: THREE.BufferGeometry[] = [];
      stones.forEach((g, i) => {
        const id = `${spec.id}/stone${i}`;
        if (boulderIds.has(id)) colliders.push(rockCollider(g, IDENTITY));
        if (used.has(id) || boulderIds.has(id)) kept.push(g);
        else {
          bare.add(id);
          g.dispose();
        }
      });
      if (bare.size) world.query.remove(bare);
      stones.length = 0;
      stones.push(...kept);
      foundations += kept.length;
      colonies += accepted;
      results.push({
        id: spec.id,
        colonies: accepted,
        foundations: kept.length,
        candidates,
        byFamily,
        bySize,
        roots,
      });
      // 3. One merged mesh per tier (and one for the garden's stones).
      const group = new THREE.Group();
      group.name = `Coral garden ${spec.id}`;
      if (nearG && farG) {
        const lod = new THREE.LOD();
        // Astra A08: the level follows the distance to this garden. Its colonies are baked in
        // world space, so the switch measured from the world's origin instead, and most gardens
        // showed one level wherever the diver was.
        nearG.computeBoundingSphere();
        const { center, radius } = nearG.boundingSphere!;
        lod.position.copy(center);
        for (const [g, from] of [
          [nearG, 0],
          // From its edge, so no colony changes nearer than the distance asked for (a garden
          // spilling down a cliff counts as an ordinary one).
          [farG, world.lodDistance + Math.min(radius, GARDEN_LOD_RADIUS)],
        ] as const) {
          const mesh = new THREE.Mesh(g, coral);
          mesh.position.copy(lod.position).negate();
          lod.addLevel(mesh, from, GARDEN_LOD_HYSTERESIS);
        }
        lod.name = `Coral garden ${spec.id} colonies`;
        group.add(lod);
      }
      if (stones.length) {
        const merged = mergeGeometries(stones);
        stones.forEach((g) => g.dispose());
        if (merged) {
          packAttributes(merged);
          owned.push(merged);
          const mesh = new THREE.Mesh(merged, stone);
          mesh.name = `Coral garden ${spec.id} foundations`;
          group.add(mesh);
        }
      }
      root.add(group);
      yield;
    }
    templates.dispose();
    stoneMesh.geometry = new THREE.BufferGeometry();
    finished = true;
    return {
      root,
      gardens: results,
      colonies,
      foundations,
      ms: performance.now() - start,
      colliders,
      dispose: () => {
        owned.forEach((g) => g.dispose());
        coral.dispose();
        stone.dispose();
        root.removeFromParent();
      },
    };
  } finally {
    if (!finished) {
      current.forEach((g) => g.dispose());
      owned.forEach((g) => g.dispose());
      templates.dispose();
      coral.dispose();
      stone.dispose();
      stoneMesh.geometry.dispose();
      root.clear();
    }
  }
}

/**
 * Gardens around a world's formations: one garden per support, centred on it, reaching a little
 * past its footprint so coral spreads from the rock onto foundations at its base. The family mix
 * and tone rotate deterministically so neighbouring gardens differ.
 */
export function formationGardens(
  supports: readonly (THREE.Mesh | readonly THREE.Mesh[])[],
  options: {
    readonly prefix: string;
    readonly seed: number;
    /** Colonies per square metre of formation footprint. */
    readonly density: number;
    readonly reach: number;
    readonly foundations: number;
    readonly mixes: readonly Partial<Record<GardenFamily, number>>[];
    readonly tones: readonly GardenTone[];
    readonly maxColonies?: number;
  },
): GardenSpec[] {
  const box = new THREE.Box3();
  return supports.map((group, i) => {
    box.makeEmpty();
    for (const mesh of Array.isArray(group) ? group : [group])
      box.expandByObject(mesh);
    const cx = (box.min.x + box.max.x) / 2,
      cz = (box.min.z + box.max.z) / 2,
      half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2,
      area = (box.max.x - box.min.x) * (box.max.z - box.min.z);
    return {
      id: `${options.prefix}-${i}`,
      x: cx,
      z: cz,
      radius: half + options.reach,
      families: options.mixes[i % options.mixes.length],
      tone: options.tones[(i * 7 + 3) % options.tones.length],
      colonies: Math.min(
        options.maxColonies ?? Infinity,
        Math.max(3, Math.round(area * options.density)),
      ),
      foundations: options.foundations,
      seed: options.seed + i * 977,
    };
  });
}

/** Group supports into square cells of `cell` metres (by their centres), for per-area gardens. */
export function supportsByCell(
  meshes: readonly THREE.Mesh[],
  cell: number,
): THREE.Mesh[][] {
  const cells = new Map<string, THREE.Mesh[]>(),
    box = new THREE.Box3(),
    c = new THREE.Vector3();
  for (const mesh of meshes) {
    box.setFromObject(mesh).getCenter(c);
    const key = `${Math.floor(c.x / cell)},${Math.floor(c.z / cell)}`;
    let list = cells.get(key);
    if (!list) cells.set(key, (list = []));
    list.push(mesh);
  }
  return [...cells.keys()].sort().map((k) => cells.get(k)!);
}

/**
 * Gardens laid out by area: the up-facing visible support (rock tops, ledges, shelves) is bucketed
 * into square cells of `cell` metres, and each cell with enough growing surface becomes a garden
 * centred on that surface, its colony count from the surface's area. Works for one merged mesh as
 * well as many separate rocks.
 */
export function areaGardens(
  meshes: readonly THREE.Mesh[],
  cell: number,
  options: {
    readonly prefix: string;
    readonly seed: number;
    /** Colonies wanted per square metre of up-facing support. */
    readonly density: number;
    readonly reach: number;
    readonly foundations: number;
    readonly mixes: readonly Partial<Record<GardenFamily, number>>[];
    readonly tones: readonly GardenTone[];
    readonly maxColonies?: number;
    /** Cells with less up-facing support than this (m²) are left as they are. */
    readonly minArea?: number;
  },
): GardenSpec[] {
  const all = surfaceTriangles(meshes, 0, 0, Infinity, 0.5, Infinity),
    cells = new Map<string, { a: number; x: number; z: number }>(),
    t = all.tris;
  let previous = 0;
  for (let i = 0; i < all.area.length; i++) {
    const area = all.area[i] - previous;
    previous = all.area[i];
    const o = i * 9,
      cx = (t[o] + t[o + 3] + t[o + 6]) / 3,
      cz = (t[o + 2] + t[o + 5] + t[o + 8]) / 3,
      key = `${Math.floor(cx / cell)},${Math.floor(cz / cell)}`;
    const c = cells.get(key) ?? { a: 0, x: 0, z: 0 };
    c.a += area;
    c.x += cx * area;
    c.z += cz * area;
    cells.set(key, c);
  }
  return [...cells.keys()]
    .sort()
    .map((key) => ({ key, c: cells.get(key)! }))
    .filter(({ c }) => c.a >= (options.minArea ?? 1.5))
    .map(({ key, c }, i) => ({
      id: `${options.prefix}-${key}`,
      x: c.x / c.a,
      z: c.z / c.a,
      radius: cell * 0.6 + options.reach,
      families: options.mixes[i % options.mixes.length],
      tone: options.tones[(i * 7 + 3) % options.tones.length],
      colonies: Math.min(
        options.maxColonies ?? Infinity,
        Math.max(2, Math.round(c.a * options.density)),
      ),
      foundations: options.foundations,
      seed: options.seed + i * 977,
    }));
}

/** Slabs across an arch's width (x), each the convex hull of its own vertices. */
const ARCH_SLABS = 9;
function archColliders(
  g: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
): ConvexCollider[] {
  g.computeBoundingBox();
  const box = g.boundingBox!,
    p = g.getAttribute('position'),
    width = Math.max(1e-6, box.max.x - box.min.x),
    slabs: THREE.Vector3[][] = Array.from({ length: ARCH_SLABS }, () => []);
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i),
      k = Math.min(
        ARCH_SLABS - 1,
        Math.floor(((v.x - box.min.x) / width) * ARCH_SLABS),
      );
    slabs[k].push(v);
  }
  const out: ConvexCollider[] = [];
  for (const points of slabs) {
    if (points.length < 4) continue;
    const hull = new ConvexGeometry(points);
    out.push(rockCollider(hull, matrix));
    hull.dispose();
  }
  return out;
}
