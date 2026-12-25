import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ConvexCollider } from '../../player/collision';
import { boxCollider } from '../passage/Crevice';
import {
  coralGeometry,
  coralMotion,
  coralPlacementShape,
  scaleLibraryGeometry,
  type CoralFamily,
} from './CoralLibrary';
import {
  ATTACHMENT_PROFILES,
  placeAsset,
  type AttachmentRecord,
  type AttachmentRequest,
  type OccupancyIndex,
  type PlacementReport,
  type SurfaceQuery,
} from './SurfaceAttachment';

/**
 * Pass 022: the composed reef sections (V0.8 Passes 082/083) baked their coral as one field mesh per
 * formation. To redraw them with the shared coral library without moving anything, each field is
 * split into its colonies (spatially connected vertices) and every colony is replaced by a library
 * colony of its family, fitted to the colony's footprint, height and base. Habitat anchors and the
 * sections' structural colliders are untouched.
 */
export interface Colony {
  readonly box: THREE.Box3;
}

/** The colonies of a field mesh: groups of vertices joined through occupied `cell`-sized cells. */
export function fieldColonies(
  geometry: THREE.BufferGeometry,
  cell = 0.12,
): Colony[] {
  const p = geometry.getAttribute('position'),
    n = p.count,
    parent = new Int32Array(n),
    grid = new Map<string, number>();
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  for (let i = 0; i < n; i++) {
    const k = key(
      Math.floor(p.getX(i) / cell),
      Math.floor(p.getY(i) / cell),
      Math.floor(p.getZ(i) / cell),
    );
    const j = grid.get(k);
    if (j === undefined) grid.set(k, i);
    else parent[find(i)] = find(j);
  }
  for (const [k, i] of grid) {
    const [x, y, z] = k.split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const j = grid.get(key(x + dx, y + dy, z + dz));
          if (j !== undefined) parent[find(i)] = find(j);
        }
  }
  const boxes = new Map<number, THREE.Box3>(),
    v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let box = boxes.get(r);
    if (!box) boxes.set(r, (box = new THREE.Box3()));
    box.expandByPoint(v.fromBufferAttribute(p, i));
  }
  // Specks (a few stray vertices) are not colonies.
  return [...boxes.values()]
    .filter((box) => {
      const s = box.getSize(v);
      return Math.max(s.x, s.y, s.z) > cell;
    })
    .sort((a, b) => a.min.x - b.min.x || a.min.z - b.min.z)
    .map((box) => ({ box }));
}

/**
 * The colonies of a composed section's coral field: those stored with its node (six numbers each,
 * found once by `fieldColonies` in tools/art/lowpoly/trim_libraries.mjs, so the replaced field
 * itself is never downloaded), or found now in a node that still carries its mesh.
 */
export function nodeColonies(node: THREE.Object3D): Colony[] {
  const stored: unknown = node.userData.colonies;
  if (Array.isArray(stored)) {
    const n = stored.map((v) => Math.fround(Number(v)));
    if (!n.length || n.length % 6 || !n.every(Number.isFinite))
      throw Error(`${node.name}: invalid stored colonies`);
    return Array.from({ length: n.length / 6 }, (_, i) => ({
      box: new THREE.Box3(
        new THREE.Vector3().fromArray(n, i * 6),
        new THREE.Vector3().fromArray(n, i * 6 + 3),
      ),
    }));
  }
  if (node instanceof THREE.Mesh) return fieldColonies(node.geometry);
  throw Error(`${node.name} has no colonies`);
}

export type FieldKind = 'Branching' | 'Massive' | 'Soft';

/**
 * Pass 026b: corals grow in patches. Colonies in the same area (a 2.6 m cell of the reef) share a
 * species look and palette, so a reef reads as a few natural patches rather than every colony in
 * a different colour. Deterministic for a field's seed.
 */
export const CORAL_PATCH = 2.6;
/** The largest a single redrawn colony may be across (m); bigger old footprints get a smaller
 * colony seated at their centre, never a stretched one. */
export const MAX_COLONY_SPAN = 0.95;
function patch(box: THREE.Box3, seed: number, salt: number): number {
  const c = box.getCenter(new THREE.Vector3());
  return patchHash(c.x, c.z, seed, salt);
}
function patchHash(x: number, z: number, seed: number, salt: number): number {
  const gx = Math.floor(x / CORAL_PATCH),
    gz = Math.floor(z / CORAL_PATCH);
  let h = Math.imul(
    (gx * 73856093) ^ (gz * 19349663) ^ (seed + salt * 83492791),
    0x85ebca6b,
  );
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
/** The shared colour variant of the coral patch at (x, z): neighbours share a palette. */
export function patchVariant(x: number, z: number, seed: number): number {
  return patchHash(x, z, seed, 7) % 4;
}

/** The library family that redraws a colony of a field kind (flat massive colonies are plates). */
export function colonyFamily(
  kind: FieldKind,
  box: THREE.Box3,
  seed: number,
): CoralFamily {
  // Pass 027A: families by area, so a patch reads as one kind of colony with occasional
  // contrasting neighbours: branching areas are mostly staghorn with cauliflower among them;
  // massive areas are brain, boulder, cauliflower or tube-sponge patches.
  if (kind === 'Branching')
    return patch(box, seed, 11) % 4 === 0 ? 'cauliflower' : 'branching';
  if (kind === 'Soft') return 'soft';
  const s = box.getSize(new THREE.Vector3());
  if (s.y < 0.45 * Math.max(s.x, s.z)) return 'plate';
  return (['brain', 'massive', 'cauliflower', 'sponge'] as const)[
    patch(box, seed, 3) % 4
  ];
}

/**
 * Pass 027C: where one colony of a field grows: its library family, seed and palette variant,
 * its scale, and its root position and growth orientation (the field's space). A colony that found
 * no natural attachment is `skipped` (never drawn) and counted in the placement report.
 */
export interface ColonyPlan {
  readonly index: number;
  readonly family: CoralFamily;
  readonly seed: number;
  readonly variant: number;
  readonly sxz: number;
  readonly sy: number;
  readonly position: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
  readonly record?: AttachmentRecord;
  readonly skipped?: boolean;
}

/** A coral field of a composed section, ready to plan. */
export interface CoralFieldInput {
  readonly name: string;
  readonly kind: FieldKind;
  readonly colonies: readonly Colony[];
  readonly seed: number;
  readonly worldScale?: number;
}

/** The shared attachment context a section plans against (see SurfaceAttachment.ts). */
export interface CoralAttachment {
  readonly query: SurfaceQuery;
  readonly index: OccupancyIndex;
  readonly report?: PlacementReport;
}

/** The one permitted smaller size a colony may retry at (Pass 027C). */
export const COLONY_RETRY_SCALE = 0.8;
/**
 * Pass 027C.2: the bounded smaller sizes a colony may retry at, in order (modest steps, never
 * stretched): a colony that cannot fit its intended spot at full size tries these before it is
 * skipped.
 */
export const COLONY_RETRY_SCALES = [COLONY_RETRY_SCALE, 0.66] as const;
/** The aquarium's composed soft-coral colonies' current-driven sway (the shared plant contract). */
export const COLONY_SOFT_MOTION = { sway: 0.05, frequency: 0.7 } as const;

const ownSizes = new Map<string, THREE.Vector3>();
/** A library colony's own (unscaled) size, cached. */
function ownSize(
  family: CoralFamily,
  seed: number,
  variant: number,
): THREE.Vector3 {
  const key = `${family}/${seed}/${variant}`;
  let size = ownSizes.get(key);
  if (!size) {
    const g = coralGeometry({ family, seed, variant });
    g.computeBoundingBox();
    size = g.boundingBox!.getSize(new THREE.Vector3());
    g.dispose();
    ownSizes.set(key, size);
  }
  return size;
}

/**
 * Plan every colony of a section's coral fields. Without an attachment context, each colony sits
 * where Pass 026b put it (its old footprint's centre, base 6% into the rock). With one (Pass 027C),
 * all colonies of all fields are attached together, largest hard colonies first, then smaller hard
 * colonies, then soft coral: each on the visible rock surface by its own root, with multi-point
 * footprint support, a family growth orientation, a bounded nearby search and the shared
 * occupancy index, so neighbouring colonies never merge. Deterministic for the fields' seeds.
 */
export function planCoralSection(
  fields: readonly CoralFieldInput[],
  attachment?: CoralAttachment,
): Map<string, ColonyPlan[]> {
  type Item = {
    field: CoralFieldInput;
    index: number;
    family: CoralFamily;
    seed: number;
    variant: number;
    sxz: number;
    sy: number;
    box: THREE.Box3;
    span: number;
    height: number;
  };
  const items: Item[] = [],
    size = new THREE.Vector3();
  for (const field of fields)
    field.colonies.forEach(({ box }, index) => {
      const seed = field.seed + index * 37,
        family = colonyFamily(field.kind, box, seed),
        variant = patch(box, field.seed, 7) % 4,
        own = ownSize(family, seed, variant);
      box.getSize(size);
      // Pass 026b: keep the colony's own proportions and cap its span in real metres.
      const span = Math.min(
          Math.max(size.x, size.z),
          MAX_COLONY_SPAN / Math.max(1e-6, field.worldScale ?? 1),
        ),
        sxz = span / Math.max(own.x, own.z),
        sy = sxz * THREE.MathUtils.clamp(size.y / (own.y * sxz), 0.85, 1.15);
      items.push({
        field,
        index,
        family,
        seed,
        variant,
        sxz,
        sy,
        box,
        span,
        height: own.y * sy,
      });
    });
  const plans = new Map<string, ColonyPlan[]>(fields.map((f) => [f.name, []]));
  // Priority: hard colonies before soft coral, larger before smaller; stable ties.
  const order = items
    .map((item, k) => ({ item, k }))
    .sort(
      (a, b) =>
        Number(a.item.field.kind === 'Soft') -
          Number(b.item.field.kind === 'Soft') ||
        b.item.span - a.item.span ||
        a.k - b.k,
    );
  const centre = new THREE.Vector3();
  for (const { item } of order) {
    item.box.getCenter(centre);
    const base: Omit<ColonyPlan, 'position' | 'quaternion'> = {
      index: item.index,
      family: item.family,
      seed: item.seed,
      variant: item.variant,
      sxz: item.sxz,
      sy: item.sy,
    };
    let plan: ColonyPlan;
    if (!attachment)
      plan = {
        ...base,
        position: new THREE.Vector3(
          centre.x,
          item.box.min.y - 0.06 * (item.box.max.y - item.box.min.y),
          centre.z,
        ),
        quaternion: new THREE.Quaternion(),
      };
    else {
      // The intended colony, then once more at a modestly smaller size (never stretched or
      // forced): a smaller colony fits a narrower ledge or a gap between neighbours. One logical
      // placement (Pass 027C.2), validated with the colony's real shape at its final scale.
      const { shape, scale: seedScale } = coralPlacementShape(
          item.family,
          item.seed,
          1,
        ),
        request = (k: number): AttachmentRequest => ({
          id: `${item.field.name}#${item.index}`,
          profile: ATTACHMENT_PROFILES[item.family],
          x: centre.x,
          z: centre.z,
          top: item.box.max.y + item.height + 0.5,
          span: item.span * k,
          height: item.height * k,
          yaw: (((item.seed * 2654435761) >>> 0) / 4294967296) * Math.PI * 2,
          // Nearby: within the colony's own old footprint and a little beyond (the true bound).
          reach: Math.max(0.12, 0.6 * item.span),
          // Stay on the formation the colony grew on, never drop to the sand below it.
          minY: item.box.min.y - 0.6 * item.height,
          shape,
          scale: new THREE.Vector3(
            item.sxz * k * seedScale.x,
            item.sy * k * seedScale.y,
            item.sxz * k * seedScale.z,
          ),
        });
      const placed = placeAsset(
          [1, ...COLONY_RETRY_SCALES].map(request),
          attachment.query,
          attachment.index,
          attachment.report,
        ),
        record = placed?.record,
        shrink = placed?.variant ? COLONY_RETRY_SCALES[placed.variant - 1] : 1;
      plan = record
        ? {
            ...base,
            sxz: base.sxz * shrink,
            sy: base.sy * shrink,
            position: record.position,
            quaternion: record.quaternion,
            record,
          }
        : {
            ...base,
            position: centre.clone(),
            quaternion: new THREE.Quaternion(),
            skipped: true,
          };
    }
    plans.get(item.field.name)!.push(plan);
  }
  for (const list of plans.values()) list.sort((a, b) => a.index - b.index);
  return plans;
}

/**
 * One merged geometry redrawing a field's colonies with the library (`detail` 1 near, 0 far), from
 * its plans (Pass 027C: the same plans for every detail level, so no tier moves, tilts or
 * re-randomises a colony). Soft colonies carry the shared anchored-base water motion: the root
 * stays fixed on its rock while the body sways. Caller-owned.
 */
/** Playtest: how much of a colony's width each side its collider leaves out (soft tips). */
export const CORAL_SOLID_TRIM = 0.15;
/**
 * Playtest: a drawn colony solid to the swimmer: a box round it, trimmed a little at the sides
 * and top so its tips can still be brushed past.
 */
export function colonySolid(g: THREE.BufferGeometry): ConvexCollider {
  g.computeBoundingBox();
  const b = g.boundingBox!,
    tx = (b.max.x - b.min.x) * CORAL_SOLID_TRIM,
    tz = (b.max.z - b.min.z) * CORAL_SOLID_TRIM;
  return boxCollider(
    [b.min.x + tx, b.min.y, b.min.z + tz],
    [b.max.x - tx, b.max.y - (b.max.y - b.min.y) * 0.1, b.max.z - tz],
  );
}

export function libraryField(
  colonies: readonly Colony[],
  kind: FieldKind,
  seedBase: number,
  detail: 0 | 1,
  /** The field mesh's world scale: the colony cap is a real size, not a model-unit size. */
  worldScale = 1,
  plans?: readonly ColonyPlan[],
  /** Playtest: receives a solid per drawn colony, so no coral can be swum through. */
  solids?: ConvexCollider[],
): THREE.BufferGeometry {
  const planned =
    plans ??
    planCoralSection([
      { name: 'field', kind, colonies, seed: seedBase, worldScale },
    ]).get('field')!;
  const parts: THREE.BufferGeometry[] = [];
  for (const plan of planned) {
    if (plan.skipped) continue;
    let g = coralGeometry({
      family: plan.family,
      seed: plan.seed,
      detail,
      variant: plan.variant,
    });
    if (kind === 'Soft')
      g = coralMotion(
        g,
        COLONY_SOFT_MOTION.sway,
        COLONY_SOFT_MOTION.frequency,
        plan.index * 1.3,
      );
    scaleLibraryGeometry(g, plan.sxz, plan.sy, plan.sxz);
    g.applyQuaternion(plan.quaternion);
    g.translate(plan.position.x, plan.position.y, plan.position.z);
    solids?.push(colonySolid(g));
    parts.push(g);
  }
  if (!planned.length) throw Error(`Empty ${kind} coral field`);
  if (!parts.length) {
    // Every colony of this field was skipped (reported): an empty, drawable field.
    const empty = new THREE.BufferGeometry();
    for (const [name, n] of [
      ['position', 3],
      ['normal', 3],
      ['color', 3],
    ] as const)
      empty.setAttribute(name, new THREE.Float32BufferAttribute([], n));
    empty.computeBoundingBox();
    empty.computeBoundingSphere();
    return empty;
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!merged) throw Error(`Coral field ${kind} attributes differ`);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}
