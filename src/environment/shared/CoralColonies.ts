import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  coralGeometry,
  coralMotion,
  scaleLibraryGeometry,
  type CoralFamily,
} from './CoralLibrary';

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
 * One merged geometry redrawing a field's colonies with the library (`detail` 1 near, 0 far).
 * Soft colonies carry the shared anchored-base water motion. Caller-owned.
 */
export function libraryField(
  colonies: readonly Colony[],
  kind: FieldKind,
  seedBase: number,
  detail: 0 | 1,
  /** The field mesh's world scale: the colony cap is a real size, not a model-unit size. */
  worldScale = 1,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [],
    size = new THREE.Vector3(),
    centre = new THREE.Vector3();
  colonies.forEach(({ box }, i) => {
    const seed = seedBase + i * 37,
      family = colonyFamily(kind, box, seed);
    let g = coralGeometry({
      family,
      seed,
      detail,
      variant: patch(box, seedBase, 7) % 4,
    });
    if (kind === 'Soft') g = coralMotion(g, 0.05, 0.7, i * 1.3);
    g.computeBoundingBox();
    const own = g.boundingBox!.getSize(new THREE.Vector3());
    box.getSize(size);
    box.getCenter(centre);
    // Pass 026b: keep the colony's own proportions (a stretched colony read as a fat, misshapen
    // blob) and cap its span, so a wide old footprint gets a natural-sized colony at its centre.
    const span = Math.min(
        Math.max(size.x, size.z),
        MAX_COLONY_SPAN / Math.max(1e-6, worldScale),
      ),
      sxz = span / Math.max(own.x, own.z),
      sy = sxz * THREE.MathUtils.clamp(size.y / (own.y * sxz), 0.85, 1.15);
    scaleLibraryGeometry(g, sxz, sy, sxz);
    // Seat the base a little into the rock it grew on.
    g.translate(centre.x, box.min.y - 0.06 * size.y, centre.z);
    parts.push(g);
  });
  if (!parts.length) throw Error(`Empty ${kind} coral field`);
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!merged) throw Error(`Coral field ${kind} attributes differ`);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}
