import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coralGeometry, coralMotion, type CoralFamily } from './CoralLibrary';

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

/** The library family that redraws a colony of a field kind (flat massive colonies are plates). */
export function colonyFamily(
  kind: FieldKind,
  box: THREE.Box3,
  seed: number,
): CoralFamily {
  if (kind === 'Branching') return 'branching';
  if (kind === 'Soft') return 'soft';
  const s = box.getSize(new THREE.Vector3());
  if (s.y < 0.45 * Math.max(s.x, s.z)) return 'plate';
  return seed % 3 === 0 ? 'brain' : 'massive';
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
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [],
    size = new THREE.Vector3(),
    centre = new THREE.Vector3();
  colonies.forEach(({ box }, i) => {
    const seed = seedBase + i * 37,
      family = colonyFamily(kind, box, seed);
    let g = coralGeometry({ family, seed, detail });
    if (kind === 'Soft') g = coralMotion(g, 0.05, 0.7, i * 1.3);
    g.computeBoundingBox();
    const own = g.boundingBox!.getSize(new THREE.Vector3());
    box.getSize(size);
    box.getCenter(centre);
    // Fit the footprint and height, keeping proportions within a range that preserves the form.
    const sxz = Math.max(size.x, size.z) / Math.max(own.x, own.z),
      sy = THREE.MathUtils.clamp(size.y / own.y, sxz * 0.6, sxz * 1.6);
    g.scale(sxz, sy, sxz);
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
