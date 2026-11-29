import * as THREE from 'three';
import { CORAL_MESHES, CORAL_VARIANTS, type CompactMesh } from './coralMeshes';

/**
 * Pass 022 (Blender rebuild): the shared faceted low-poly coral library. Every family is authored
 * in Blender (tools/art/lowpoly/coral_library.py) as four designed variants, each with a near and a
 * far tier sharing one growth form, in the envelope the placements were tuned to (base at y 0,
 * centred footprint, the family's height). A seed picks the variant and adds deterministic
 * variation (a few percent smaller and a restrained tone shift), so neighbouring colonies
 * differ while staying recognisable.
 */
export type CoralFamily =
  'branching' | 'massive' | 'brain' | 'plate' | 'fan' | 'soft';

export interface CoralBuild {
  readonly family: CoralFamily;
  readonly seed: number;
  readonly detail?: 0 | 1;
  /**
   * Pass 026b: pick the colour variant directly (so neighbouring colonies can share a palette, as
   * one species patch); otherwise the seed picks it.
   */
  readonly variant?: number;
}

/** A well-mixed 32-bit hash of the seed (deterministic, platform-independent). */
function hash(seed: number, salt: number): number {
  let h = Math.imul((seed | 0) ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * The envelope of each family and tier before this rebuild (min x, min z, max x, max z, height):
 * a library colony never exceeds it.
 */
const ENVELOPE: Record<CoralFamily, readonly [Env, Env]> = {
  branching: [
    [-0.649, -0.591, 0.779, 0.746, 1.055],
    [-0.796, -0.725, 0.782, 0.788, 1.111],
  ],
  massive: [
    [-0.68, -0.646, 0.778, 0.646, 0.829],
    [-0.704, -0.662, 0.776, 0.662, 0.828],
  ],
  brain: [
    [-0.7, -0.625, 0.793, 0.666, 0.829],
    [-0.704, -0.678, 0.753, 0.655, 0.828],
  ],
  plate: [
    [-0.801, -0.62, 0.588, 0.769, 0.61],
    [-0.81, -0.701, 0.726, 0.765, 0.81],
  ],
  fan: [
    [-0.546, -0.111, 0.512, 0.111, 0.941],
    [-0.546, -0.128, 0.512, 0.128, 0.941],
  ],
  soft: [
    [-0.379, -0.329, 0.482, 0.452, 0.927],
    [-0.444, -0.341, 0.478, 0.431, 0.927],
  ],
};
type Env = readonly [number, number, number, number, number];

/**
 * Expand a compact authored mesh into caller-owned, unindexed geometry. Triangles that millimetre
 * quantisation collapsed (the finest twigs) are dropped. A mesh with per-triangle colours (`c`) is
 * flat-shaded facets; one with per-vertex colours (`vc`, Pass 022c) keeps its smooth gradients and
 * smooth normals (`userData.smoothNormals`).
 */
export function compactGeometry(mesh: CompactMesh): THREE.BufferGeometry {
  if (mesh.vc) return smoothCompactGeometry(mesh, mesh.vc);
  const faceColours = mesh.c ?? [];
  const position: number[] = [],
    color: number[] = [],
    v = mesh.v;
  for (let t = 0; t < mesh.f.length; t += 3) {
    const a = mesh.f[t] * 3,
      b = mesh.f[t + 1] * 3,
      c = mesh.f[t + 2] * 3,
      ux = v[b] - v[a],
      uy = v[b + 1] - v[a + 1],
      uz = v[b + 2] - v[a + 2],
      wx = v[c] - v[a],
      wy = v[c + 1] - v[a + 1],
      wz = v[c + 2] - v[a + 2];
    if (
      uy * wz - uz * wy === 0 &&
      uz * wx - ux * wz === 0 &&
      ux * wy - uy * wx === 0
    )
      continue;
    const k = faceColours[t / 3] * 3;
    for (const i of [a, b, c]) {
      position.push(v[i] / 1000, v[i + 1] / 1000, v[i + 2] / 1000);
      color.push(mesh.p[k], mesh.p[k + 1], mesh.p[k + 2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function smoothCompactGeometry(
  mesh: CompactMesh,
  vc: readonly number[],
): THREE.BufferGeometry {
  const v = mesh.v,
    count = v.length / 3,
    position = new Float32Array(count * 3),
    color = new Float32Array(count * 3),
    index: number[] = [];
  for (let i = 0; i < count; i++) {
    position.set(
      [v[i * 3] / 1000, v[i * 3 + 1] / 1000, v[i * 3 + 2] / 1000],
      i * 3,
    );
    const k = vc[i] * 3;
    color.set([mesh.p[k], mesh.p[k + 1], mesh.p[k + 2]], i * 3);
  }
  for (let t = 0; t < mesh.f.length; t += 3) {
    const a = mesh.f[t] * 3,
      b = mesh.f[t + 1] * 3,
      c = mesh.f[t + 2] * 3,
      ux = v[b] - v[a],
      uy = v[b + 1] - v[a + 1],
      uz = v[b + 2] - v[a + 2],
      wx = v[c] - v[a],
      wy = v[c + 1] - v[a + 1],
      wz = v[c + 2] - v[a + 2];
    if (
      uy * wz - uz * wy === 0 &&
      uz * wx - ux * wz === 0 &&
      ux * wy - uy * wx === 0
    )
      continue;
    index.push(mesh.f[t], mesh.f[t + 1], mesh.f[t + 2]);
  }
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.BufferAttribute(position, 3));
  indexed.setAttribute('color', new THREE.BufferAttribute(color, 3));
  indexed.setIndex(index);
  indexed.computeVertexNormals();
  const g = indexed.toNonIndexed();
  indexed.dispose();
  g.userData.smoothNormals = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Scale a library geometry, keeping smooth authored normals smooth (correctly transformed for a
 * non-uniform scale) and recomputing flat ones.
 */
export function scaleLibraryGeometry(
  geometry: THREE.BufferGeometry,
  sx: number,
  sy: number,
  sz: number,
): THREE.BufferGeometry {
  geometry.scale(sx, sy, sz);
  const normal = geometry.getAttribute('normal');
  if (geometry.userData.smoothNormals && normal) {
    for (let i = 0; i < normal.count; i++) {
      const x = normal.getX(i) / sx,
        y = normal.getY(i) / sy,
        z = normal.getZ(i) / sz,
        l = Math.hypot(x, y, z) || 1;
      normal.setXYZ(i, x / l, y / l, z / l);
    }
    normal.needsUpdate = true;
  } else geometry.computeVertexNormals();
  return geometry;
}

export function coralGeometry({
  family,
  seed,
  detail = 1,
  variant: chosen,
}: CoralBuild): THREE.BufferGeometry {
  const variant =
      chosen === undefined
        ? Math.floor(hash(seed, 1) * CORAL_VARIANTS)
        : ((Math.floor(chosen) % CORAL_VARIANTS) + CORAL_VARIANTS) %
          CORAL_VARIANTS,
    mesh = CORAL_MESHES[`${family}_${variant}_${detail}`];
  if (!mesh) throw Error(`Missing coral ${family} ${variant} ${detail}`);
  const geometry = compactGeometry(mesh);
  // Never larger than the family's envelope (placements, colliders, perches and rare-miniature
  // seats were tuned to it): fit inside it, then vary a few percent smaller. Callers already turn
  // each instance, so the library adds no yaw of its own.
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!,
    [x0, z0, x1, z1, height] = ENVELOPE[family][detail],
    fit = Math.min(
      1,
      x0 / Math.min(-1e-6, box.min.x),
      x1 / Math.max(1e-6, box.max.x),
      z0 / Math.min(-1e-6, box.min.z),
      z1 / Math.max(1e-6, box.max.z),
      height / Math.max(1e-6, box.max.y),
    ),
    size = fit * (0.92 + hash(seed, 3) * 0.08);
  scaleLibraryGeometry(
    geometry,
    size,
    size * (0.97 + hash(seed, 4) * 0.03),
    size,
  );
  // Restrained tonal variation between neighbouring colonies.
  const shift = 0.92 + hash(seed, 5) * 0.14,
    colour = geometry.getAttribute('color');
  for (let i = 0; i < colour.count; i++)
    colour.setXYZ(
      i,
      colour.getX(i) * shift,
      colour.getY(i) * shift,
      colour.getZ(i) * (0.97 + (shift - 0.92) * 0.4),
    );
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.name = `Pass022_${family}_${variant}_${detail}`;
  return geometry;
}

/**
 * Fit a library colony exactly to a box (min x, y, z, max x, y, z): for placements whose perches
 * and seats were derived from a previous shape's exact bounds (the wreck's rare miniatures).
 */
export function fitToBox(
  geometry: THREE.BufferGeometry,
  bounds: readonly [number, number, number, number, number, number],
): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const b = geometry.boundingBox!,
    [x0, y0, z0, x1, y1, z1] = bounds;
  geometry.translate(-b.min.x, -b.min.y, -b.min.z);
  scaleLibraryGeometry(
    geometry,
    (x1 - x0) / Math.max(1e-6, b.max.x - b.min.x),
    (y1 - y0) / Math.max(1e-6, b.max.y - b.min.y),
    (z1 - z0) / Math.max(1e-6, b.max.z - b.min.z),
  );
  geometry.translate(x0, y0, z0);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The library family that draws a reef-library coral node (`Coral_Massive_0` and so on). */
export function coralFamilyForNode(node: string): CoralFamily | undefined {
  if (node.startsWith('Coral_Massive')) return 'massive';
  if (node.startsWith('Coral_Branching')) return 'branching';
  if (node.startsWith('Coral_Plate')) return 'plate';
  if (node.startsWith('Soft_Coral')) return 'soft';
  if (node.startsWith('Sea_Fan')) return 'fan';
  return undefined;
}

/**
 * The shared coral surface: clean colour blocks from the authored vertex colours, flat facets and a
 * soft matte finish (no photographic maps, no gloss). Caller-owned.
 */
export function coralMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    // Pass 022c: smooth, rounded stylised coral (soft gradients, as in the references).
    flatShading: false,
    roughness: 0.78,
    metalness: 0,
  });
  material.name = 'Pass022_coral';
  return material;
}

/** Preserve the existing anchored-base/current shader contract for flexible coral families. */
export function coralMotion(
  geometry: THREE.BufferGeometry,
  sway: number,
  frequency: number,
  phase = 0,
): THREE.BufferGeometry {
  const position = geometry.getAttribute('position'),
    motion = new Float32Array(position.count * 4);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!,
    height = Math.max(0.001, box.max.y - Math.min(0, box.min.y));
  for (let i = 0; i < position.count; i++) {
    const t = Math.max(
      0,
      Math.min(1, (position.getY(i) - Math.min(0, box.min.y)) / height),
    );
    const flex = t < 0.1 ? 0 : t * t * sway;
    motion.set([flex, phase, 2 * flex, frequency], i * 4);
  }
  geometry.setAttribute('plantMotion', new THREE.BufferAttribute(motion, 4));
  return geometry;
}
