import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CORAL_DESIGNS,
  CORAL_MESHES,
  CORAL_SHAPES,
  type CompactMesh,
} from './coralMeshes';
import { numbersOf } from './rawAttributes';
import { CORAL_SEATS } from './coralSeats';
import {
  forgetShape,
  seatShape,
  type AttachmentShape,
} from './AttachmentShape';

/**
 * Astra A08: the shared faceted low-poly coral library. Every family has three silhouette slots,
 * which placement knows (`coralSeats.ts`: the box, footprint and body the reefs were laid out
 * with), and two designs per slot, which is what is drawn (tools/art/lowpoly/coral_designs.py),
 * each with a near and a far tier of one growth form. A seed picks the slot, the design and the
 * palette and adds a few percent of size and tone, so neighbouring colonies differ.
 */
export type CoralFamily =
  | 'branching'
  | 'massive'
  | 'brain'
  | 'plate'
  | 'fan'
  | 'soft'
  /** Pass 027A: Pocillopora-like compact branching coral. */
  | 'cauliflower'
  /** Pass 027A: tube sponges (their own family; they used to stand in for massive and soft). */
  | 'sponge';

/**
 * Pass 027A: palettes, chosen independently of the shape. Each is four stops along a colony's
 * tone: deep (grooves, openings, undersides), base, body and growth tip. Restrained, natural
 * families after the brief: warm, cool and natural colonies.
 */
export const CORAL_PALETTES: Readonly<
  Record<CoralFamily, readonly (readonly [number, number, number, number])[]>
> = {
  branching: [
    [0x672946, 0xb65061, 0xc98072, 0xffe5bf],
    [0x5e5478, 0x8a7aa4, 0x9e87b2, 0xc5c5d8],
    [0x8c7a62, 0xbca88c, 0xd6c5aa, 0xe6d1b5],
    [0x263859, 0x386e89, 0x739eaa, 0xc4f4db],
  ],
  cauliflower: [
    [0x8a5448, 0xc08672, 0xd8a08a, 0xe8c2ac],
    [0x703258, 0xac526d, 0xc8949c, 0xffd6ba],
    [0x6a5a44, 0x9a8466, 0xb2a48c, 0xd0c2a6],
    [0x5e5072, 0x86749c, 0x9e87b2, 0xc4b6d2],
  ],
  massive: [
    [0x6e6440, 0xa08f5e, 0xb8a46c, 0xd2c08a],
    [0x5a5e46, 0x7f8466, 0x939481, 0xb2b49c],
    [0x7a5a3e, 0xa88262, 0xc0a07e, 0xdcc4a2],
    [0x6a4a3e, 0x946a56, 0xa87e66, 0xc8a088],
  ],
  brain: [
    [0x5e5642, 0x8c7e60, 0xb2a48c, 0xcfc2a6],
    [0x5a6046, 0x7f8a64, 0x939e78, 0xb6bc98],
    [0x364540, 0x92834b, 0xbca870, 0xe7ef97],
    [0x56604e, 0x7e8a72, 0xa6b8a2, 0xc4d0bc],
  ],
  plate: [
    [0x53283c, 0x913641, 0xb85d56, 0xffbe83],
    [0x8a5a48, 0xc08a70, 0xe4baa0, 0xf0d6c2],
    [0x4e4a6a, 0x7a6e98, 0x9e87b2, 0xc0b4d2],
    [0x44604a, 0x5f8a66, 0x6f9a74, 0xa6c4a0],
  ],
  sponge: [
    [0x5a3a14, 0x9a6a2a, 0xc0903e, 0xd8b062],
    [0x6a3a2a, 0xb0704e, 0xd8a08a, 0xe8c0a8],
    [0x211833, 0x60396f, 0x8a74a8, 0xd2b9f6],
    [0x6a2e1e, 0xb0582e, 0xd07a3e, 0xe8a066],
  ],
  soft: [
    [0x7a6a52, 0xb8a88c, 0xd6c5aa, 0xe8dcc6],
    [0x85456b, 0xc47782, 0xc8a0a2, 0xffe1c2],
    [0x5e5470, 0x8c80a4, 0xa69ab8, 0xc8c0d8],
    [0x5a4a3a, 0x8a7258, 0xa08a6e, 0xc4ae90],
  ],
  fan: [
    [0x7a5a1e, 0xb08a36, 0xc8a24a, 0xe0c27a],
    [0x4e3a5e, 0x765a8c, 0x8e72a4, 0xb4a0c4],
    [0x50223e, 0xaa3d48, 0xc05a4c, 0xf89855],
    [0x7a5a3a, 0xb08a62, 0xd0b08a, 0xe8d6b8],
  ],
};

/**
 * Pass 027A: normal softening per family (crease angle, degrees): boulders keep broad visible
 * facets, branches and fleshy coral are gently softened, fans stay crisp.
 */
const CREASE: Readonly<Record<CoralFamily, number>> = {
  branching: 42,
  cauliflower: 38,
  massive: 22,
  brain: 30,
  plate: 34,
  sponge: 40,
  soft: 48,
  fan: 0,
};

export interface CoralBuild {
  readonly family: CoralFamily;
  readonly seed: number;
  readonly detail?: 0 | 1;
  /**
   * Pass 026b / 027A: pick the palette directly (so neighbouring colonies can share one, as a
   * species patch); otherwise the seed picks it. Independent of the shape.
   */
  readonly variant?: number;
  /** Pass 027A: pick the silhouette slot directly; otherwise the seed picks it. */
  readonly shape?: number;
  /** Astra A08: pick which of the slot's designs is drawn; otherwise the seed picks it. */
  readonly design?: number;
  /**
   * Astra A08: the seat the colony was laid out with (1, the default: the near tier's; 0: the
   * slightly smaller distant one, for placements measured on it). Both tiers fill the same seat.
   */
  readonly seat?: 0 | 1;
}

/** A well-mixed 32-bit hash of the seed (deterministic, platform-independent). */
export function seedHash(seed: number, salt: number): number {
  let h = Math.imul((seed | 0) ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Expand a compact authored mesh into caller-owned, unindexed geometry. Triangles that millimetre
 * quantisation collapsed (the finest twigs) are dropped. A mesh with per-triangle colours (`c`) is
 * flat-shaded facets; one with per-vertex colours (`vc`, Pass 022c) keeps its smooth gradients and
 * smooth normals (`userData.smoothNormals`).
 */
export function compactGeometry(mesh: CompactMesh): THREE.BufferGeometry {
  if (mesh.vc) return smoothCompactGeometry(mesh, mesh.vc);
  const faceColours = mesh.c ?? [],
    pal = mesh.p ?? [];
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
      color.push(pal[k], pal[k + 1], pal[k + 2]);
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
    pal = mesh.p ?? [],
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
    color.set([pal[k], pal[k + 1], pal[k + 2]], i * 3);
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
 * Scale a library geometry. Three.js turns its normals for an uneven scale itself, so smooth
 * authored ones stay smooth; flat ones are worked out again.
 */
export function scaleLibraryGeometry(
  geometry: THREE.BufferGeometry,
  sx: number,
  sy: number,
  sz: number,
): THREE.BufferGeometry {
  geometry.scale(sx, sy, sz);
  forgetShape(geometry);
  if (!geometry.userData.smoothNormals || !geometry.getAttribute('normal'))
    geometry.computeVertexNormals();
  return geometry;
}

const scratch = new THREE.Color(),
  stops = [
    new THREE.Color(),
    new THREE.Color(),
    new THREE.Color(),
    new THREE.Color(),
  ];

/** A coral design ready to size and colour. */
interface CoralShape {
  /** Three corners a facet (m), and their normals. */
  readonly position: Float32Array;
  readonly normal: Float32Array;
  /** Where each facet falls on the palette (0 deep to 1 tip). */
  readonly tone: Float32Array;
  readonly box: THREE.Box3;
}
const coralShapes = new Map<string, CoralShape>();
/**
 * Pass 027A: a tone mesh's facets with normals softened up to the family's crease angle (0 =
 * flat). Model and performance pass: prepared once; hundreds of colonies are drawn from each.
 */
function coralShape(name: string, family: CoralFamily): CoralShape {
  const known = coralShapes.get(name);
  if (known) return known;
  const mesh = CORAL_MESHES[name];
  if (!mesh) throw Error(`Missing coral ${name}`);
  // Keep the authored ridges, pores and cavities. Layer a growth pattern
  // over the face tones without adding texture samplers or shader variants.
  let top = 1,
    radius = 1;
  for (let i = 0; i < mesh.v.length; i += 3) {
    top = Math.max(top, mesh.v[i + 1]);
    radius = Math.max(radius, mesh.v[i] ** 2 + mesh.v[i + 2] ** 2);
  }
  const tones = mesh.t ?? [],
    v = mesh.v,
    position: number[] = [],
    facetTones: number[] = [];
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
    const tone = (tones[t / 3] ?? 50) / 100,
      h = (v[a + 1] + v[b + 1] + v[c + 1]) / (3 * top),
      radial =
        ((v[a] + v[b] + v[c]) ** 2 + (v[a + 2] + v[b + 2] + v[c + 2]) ** 2) /
        (9 * radius);
    let edge = 0;
    switch (family) {
      case 'plate':
        edge = 0.21 * radial ** 2 + 0.045 * Math.cos(28 * radial);
        break;
      case 'fan':
        edge = 0.12 * radial + 0.09 * h;
        break;
      case 'branching':
        edge = 0.24 * h ** 4;
        break;
      case 'cauliflower':
        edge = 0.14 * h * h + 0.065 * radial;
        break;
      case 'soft':
        edge = 0.18 * h ** 3;
        break;
      case 'brain':
        edge = 0.17 * (tone - 0.5);
        break;
      case 'sponge':
        edge = 0.19 * h * h * tone;
        break;
      case 'massive':
        edge = 0.06 * Math.cos(13 * h + 3 * radial);
        break;
    }
    facetTones.push(Math.round(80 * (tone + edge - 0.13 * (1 - h))) / 80);
    for (const i of [a, b, c])
      position.push(v[i] / 1000, v[i + 1] / 1000, v[i + 2] / 1000);
  }
  const g = new THREE.BufferGeometry(),
    at = new THREE.Float32BufferAttribute(position, 3);
  g.setAttribute('position', at);
  if (CREASE[family] > 0)
    toCreasedNormals(g, THREE.MathUtils.degToRad(CREASE[family]));
  else g.computeVertexNormals();
  const shape: CoralShape = {
    position: at.array as Float32Array,
    normal: Float32Array.from(numbersOf(g.getAttribute('normal'))),
    tone: Float32Array.from(facetTones),
    box: new THREE.Box3().setFromBufferAttribute(at),
  };
  g.dispose();
  coralShapes.set(name, shape);
  return shape;
}

const seedScale = (seed: number) => {
  const k = 0.92 + seedHash(seed, 3) * 0.08;
  return new THREE.Vector3(k, k * (0.97 + seedHash(seed, 4) * 0.03), k);
};
const wrap = (value: number, count: number) =>
  ((Math.floor(value) % count) + count) % count;
const slotOf = (seed: number, chosen?: number) =>
  chosen === undefined
    ? Math.floor(seedHash(seed, 1) * CORAL_SHAPES)
    : wrap(chosen, CORAL_SHAPES);

/**
 * The attachment shape of a slot, from its frozen seat (metres), or that shape at a seed's size.
 * Distances scale evenly but for the few percent of height a seed takes off.
 */
const shapes = new Map<string, AttachmentShape>();
function slotShape(
  family: CoralFamily,
  slot: number,
  seat: 0 | 1,
): AttachmentShape {
  const key = `${family}_${slot}_${seat}`;
  let shape = shapes.get(key);
  if (!shape) {
    const { box, f, s } = CORAL_SEATS[key],
      metres = (a: readonly number[]) => Float32Array.from(a, (v) => v / 1000),
      min = new THREE.Vector3(...box.slice(0, 3)).divideScalar(1000),
      max = new THREE.Vector3(...box.slice(3)).divideScalar(1000),
      spheres = metres(s),
      rootHeight = 0.12 * (max.y - min.y),
      body: number[] = [];
    for (let i = 0; i < spheres.length; i += 4)
      if (spheres[i + 1] > min.y + rootHeight)
        body.push(spheres[i], spheres[i + 1], spheres[i + 2]);
    shape = {
      footprint: metres(f),
      body: new Float32Array(body),
      spheres,
      min,
      max,
      rootHeight,
    };
    shapes.set(key, shape);
  }
  return shape;
}
function scaledShape(
  shape: AttachmentShape,
  k: THREE.Vector3,
): AttachmentShape {
  const by = (a: Float32Array, stride: 3 | 4) =>
    a.map(
      (v, i) => v * (i % stride === 1 ? k.y : i % stride === 2 ? k.z : k.x),
    );
  return {
    footprint: by(shape.footprint, 3),
    body: by(shape.body, 3),
    spheres: by(shape.spheres, 4),
    min: shape.min.clone().multiply(k),
    max: shape.max.clone().multiply(k),
    rootHeight: shape.rootHeight * k.y,
  };
}

/**
 * Pass 027C.2: a colony's attachment shape without building its geometry, and the scale a seed
 * gives it. Shape × scale is the colony as `coralGeometry` seats it.
 */
export function coralPlacementShape(
  family: CoralFamily,
  seed: number,
  detail: 0 | 1 = 1,
): { shape: AttachmentShape; scale: THREE.Vector3 } {
  return {
    shape: slotShape(family, slotOf(seed), detail),
    scale: seedScale(seed),
  };
}

/** How a build is drawn: its design, its palette, and its size (the seat's, at the seed's size). */
function coralLook({
  family,
  seed,
  detail = 1,
  variant: chosen,
  shape: chosenShape,
  design: chosenDesign,
  seat = 1,
}: CoralBuild) {
  const palettes = CORAL_PALETTES[family],
    slot = slotOf(seed, chosenShape),
    variant =
      chosen === undefined
        ? Math.floor(seedHash(seed, 2) * palettes.length)
        : wrap(chosen, palettes.length),
    design =
      chosenDesign === undefined
        ? Math.floor(seedHash(seed, 6) * CORAL_DESIGNS)
        : wrap(chosenDesign, CORAL_DESIGNS),
    name = `${family}_${slot}${'ab'[design]}_${detail}`,
    // Designs fill their slot's near seat exactly; a seed makes a colony a few percent smaller.
    // Callers already turn each instance, so the library adds no yaw of its own.
    near = slotShape(family, slot, 1),
    own = slotShape(family, slot, seat),
    k = seedScale(seed);
  return {
    name,
    variant,
    palette: palettes[variant],
    own,
    k,
    size: [
      (k.x * (own.max.x - own.min.x)) / (near.max.x - near.min.x),
      (k.y * own.max.y) / near.max.y,
      (k.z * (own.max.z - own.min.z)) / (near.max.z - near.min.z),
    ] as const,
  };
}
/** How large a colony is drawn, without building it. */
export function coralSize(build: CoralBuild): THREE.Vector3 {
  const { name, size } = coralLook(build),
    { min, max } = coralShape(name, build.family).box,
    drawn = (v: number, k: number) => Math.fround(v * k);
  return new THREE.Vector3(
    drawn(max.x, size[0]) - drawn(min.x, size[0]),
    drawn(max.y, size[1]) - drawn(min.y, size[1]),
    drawn(max.z, size[2]) - drawn(min.z, size[2]),
  );
}

export function coralGeometry(build: CoralBuild): THREE.BufferGeometry {
  const { family, seed } = build,
    { name, variant, palette, own, k, size } = coralLook(build),
    shape = coralShape(name, family),
    [sx, sy, sz] = size,
    count = shape.position.length,
    position = new Float32Array(count),
    normal = new Float32Array(count),
    color = new Float32Array(count),
    // Restrained tonal variation between neighbouring colonies.
    shift = 0.92 + seedHash(seed, 5) * 0.14,
    blue = 0.97 + (shift - 0.92) * 0.4;
  for (let i = 0; i < count; i += 3) {
    position[i] = shape.position[i] * sx;
    position[i + 1] = shape.position[i + 1] * sy;
    position[i + 2] = shape.position[i + 2] * sz;
    const x = shape.normal[i] / sx,
      y = shape.normal[i + 1] / sy,
      z = shape.normal[i + 2] / sz,
      l = Math.sqrt(x * x + y * y + z * z) || 1;
    normal[i] = x / l;
    normal[i + 1] = y / l;
    normal[i + 2] = z / l;
  }
  // One colour a facet, through the palette (deep, base, body, tip at tones 0, 1/3, 2/3, 1).
  palette.forEach((hex, i) => stops[i].setHex(hex));
  shape.tone.forEach((tone, facet) => {
    const x = Math.min(0.9999, Math.max(0, tone)) * 3,
      stop = Math.floor(x);
    scratch.copy(stops[stop]).lerp(stops[stop + 1], x - stop);
    for (let i = facet * 9; i < facet * 9 + 9; i += 3) {
      color[i] = scratch.r * shift;
      color[i + 1] = scratch.g * shift;
      color[i + 2] = scratch.b * blue;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  if (CREASE[family] > 0) geometry.userData.smoothNormals = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  // Whoever measures this colony for placement gets its seat, not its drawn branches.
  seatShape(geometry, scaledShape(own, k));
  geometry.name = `A08_${name}_p${variant}`;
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
    // Both faces draw: tube sponges and cauliflower colonies are open-mouthed single walls, and
    // some plate and soft-coral shapes were authored inside-out (their faces and normals wind
    // inwards). Single-sided, both looked hollow and see-through; double-sided, three.js flips
    // the normal of a back face, so they shade correctly whichever way they wind.
    side: THREE.DoubleSide,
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
    // Anchored: nothing in the bottom tenth (and never within 6 cm of the base) moves.
    const flex =
      t < 0.1 || position.getY(i) - Math.min(0, box.min.y) < 0.06
        ? 0
        : t * t * sway;
    motion.set([flex, phase, 2 * flex, frequency], i * 4);
  }
  geometry.setAttribute('plantMotion', new THREE.BufferAttribute(motion, 4));
  return geometry;
}
