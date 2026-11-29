import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { ROCK_MESHES, ROCK_VARIANTS } from './rockMeshes';

/**
 * Pass 027B: the soft stylized low-poly rock library. Every family is a designed stone authored in
 * Blender (tools/art/lowpoly/rocks/rock_library.py): broad weathered planes meeting in softly
 * rounded edges, on a flattened base, in four variants with a near and a far tier from one source.
 * Rocks are shaded smoothly (the planes carry the low-poly character, not every triangle) and
 * coloured by a smooth tone field (sunlit tops, darker undersides and bedding grooves), never by
 * per-triangle colour noise.
 */
export const ROCK_LIBRARY_FAMILIES = [
  'rounded',
  'layered',
  'chiselled',
  'boulder',
  'shelf',
  'pillar',
  'pebble',
  'mound',
  'arch',
  'wall',
] as const;
export type RockLibraryFamily = (typeof ROCK_LIBRARY_FAMILIES)[number];

/**
 * Per-world stone palettes (dark .. light), after the brief's suggestions, tuned under each world's
 * lighting. Restrained: one dominant stone colour with close secondary tones.
 */
export const ROCK_PALETTES = {
  tank: [0x8f8b7c, 0xaaa99c, 0xb8b3a0, 0xc6b9a1, 0xd1c8b5],
  kelp: [0x626f6c, 0x747e75, 0x8d9586, 0x9a9e8c, 0xb0ad99],
  cave: [0x535e67, 0x646e72, 0x68727b, 0x7c858a, 0x8f9696],
  wreck: [0x646d6b, 0x777b73, 0x929083, 0xa6a293, 0xb6ae99],
  ice: [0x637681, 0x7f929e, 0x9aaeb7, 0xb5c3c8, 0xd0d8d9],
} as const;
export type RockPalette = keyof typeof ROCK_PALETTES;

export interface RockLibraryOptions {
  readonly family: RockLibraryFamily;
  /** Picks the variant (any integer). */
  readonly variant?: number;
  /** 1 near (default), 0 far: the same stone, fewer triangles. */
  readonly detail?: 0 | 1;
  /**
   * A world palette for the vertex colours. Without one the colours are a neutral light
   * multiplier (0.74 .. 1), for materials whose tint carries the world's stone hue.
   */
  readonly palette?: RockPalette;
  /** Non-indexed output (for merging with other non-indexed scenery). Normals stay smooth. */
  readonly nonIndexed?: boolean;
}

const decoded = new Map<string, THREE.BufferGeometry>();

/** The authored mesh, decoded once: smooth normals and a `tone` attribute (0..1). */
function source(key: string): THREE.BufferGeometry {
  let g = decoded.get(key);
  if (g) return g;
  const m = ROCK_MESHES[key];
  if (!m?.vt) throw Error(`No rock ${key}`);
  g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(
      Float32Array.from(m.v, (x) => x / 1000),
      3,
    ),
  );
  g.setAttribute(
    'tone',
    new THREE.BufferAttribute(
      Float32Array.from(m.vt, (x) => x / 100),
      1,
    ),
  );
  g.setIndex(m.f.slice());
  g.computeVertexNormals();
  g.computeBoundingBox();
  decoded.set(key, g);
  return g;
}

const ramp = new THREE.Color(),
  next = new THREE.Color();
/** Colour at tone `t` along a palette (linear interpolation between its stops). */
function paletteColour(palette: RockPalette, t: number, out: THREE.Color) {
  const stops = ROCK_PALETTES[palette],
    x = Math.max(0, Math.min(1, t)) * (stops.length - 1),
    i = Math.min(stops.length - 2, Math.floor(x));
  ramp.setHex(stops[i]);
  next.setHex(stops[i + 1]);
  return out.copy(ramp).lerp(next, x - i);
}

/** Key of a family's variant and tier in the authored library. */
export function rockLibraryKey(
  family: RockLibraryFamily,
  variant = 0,
  detail: 0 | 1 = 1,
): string {
  const v =
    ((Math.floor(variant) % ROCK_VARIANTS) + ROCK_VARIANTS) % ROCK_VARIANTS;
  return `${family}_${v}_${detail}`;
}

/** A fresh, caller-owned copy of a library rock with smooth normals and vertex colours. */
export function rockLibraryGeometry(
  options: RockLibraryOptions,
): THREE.BufferGeometry {
  const key = rockLibraryKey(
      options.family,
      options.variant ?? 0,
      options.detail ?? 1,
    ),
    base = source(key),
    tone = base.getAttribute('tone'),
    colours = new Float32Array(tone.count * 3),
    c = new THREE.Color();
  for (let i = 0; i < tone.count; i++) {
    const t = tone.getX(i);
    if (options.palette) paletteColour(options.palette, t, c);
    else {
      // Neutral light multiplier: restrained (0.74 .. 1), a touch warmer in the light.
      const l = 0.74 + 0.26 * t;
      c.setRGB(l * (0.99 + 0.02 * t), l, l * (0.985 - 0.01 * t));
    }
    colours.set([c.r, c.g, c.b], i * 3);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', base.getAttribute('position').clone());
  g.setAttribute('normal', base.getAttribute('normal').clone());
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  g.setIndex(base.index!.clone());
  if (options.nonIndexed) {
    const flat = g.toNonIndexed();
    g.dispose();
    g = flat;
  }
  g.name = `Rock ${key}`;
  g.userData.rockFamily = options.family;
  g.userData.softRock = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const hulls = new Map<string, Float32Array>();
/**
 * The convex hull of a library stone (triangle positions, in the library's own space), built once
 * per variant and tier. Any later scale and offset of the stone maps its hull exactly.
 */
export function rockLibraryHull(
  family: RockLibraryFamily,
  variant = 0,
  detail: 0 | 1 = 1,
): Float32Array {
  const key = rockLibraryKey(family, variant, detail);
  let hull = hulls.get(key);
  if (!hull) {
    const p = source(key).getAttribute('position'),
      points: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++)
      points.push(new THREE.Vector3().fromBufferAttribute(p, i));
    const convex = new ConvexGeometry(points);
    hull = (convex.getAttribute('position').array as Float32Array).slice();
    convex.dispose();
    hulls.set(key, hull);
  }
  return hull;
}

/** Number of designed variants per family. */
export const ROCK_LIBRARY_VARIANTS = ROCK_VARIANTS;
