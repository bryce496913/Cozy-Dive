import * as THREE from 'three';
import { compactGeometry, fitToBox } from './CoralLibrary';
import { VEGETATION_MESHES, VEGETATION_VARIANTS } from './vegetationMeshes';

/**
 * Pass 023: the shared faceted low-poly aquatic plant and anemone library, authored in Blender
 * (tools/art/lowpoly/vegetation_library.py). Every plant is authored at unit height and is fitted
 * exactly to the bounds of the template it replaces, so distribution, footprints, fish interests
 * and the shared water motion (anchored bases, flexible tips) all stay as they were.
 */
export type PlantKind =
  | 'seagrass'
  | 'seagrassShort'
  | 'meadowBlade'
  | 'caulerpa'
  | 'redAlga'
  | 'halimeda'
  | 'strapAlga'
  | 'bushyAlga';

export type Bounds = readonly [number, number, number, number, number, number];

function hash(seed: number): number {
  let h = Math.imul((seed | 0) ^ 0x5bd1e995, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Zero UVs (the plant conversions expect them) unless given. */
function withUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.getAttribute('uv'))
    g.setAttribute(
      'uv',
      new THREE.BufferAttribute(
        new Float32Array(g.getAttribute('position').count * 2),
        2,
      ),
    );
  return g;
}

/** A library plant of a kind; the seed picks the variant. Caller-owned. */
export function plantGeometry(
  kind: PlantKind,
  seed: number,
): THREE.BufferGeometry {
  const variant = Math.floor(hash(seed) * VEGETATION_VARIANTS),
    mesh = VEGETATION_MESHES[`${kind}_${variant}`];
  if (!mesh) throw Error(`Missing plant ${kind} ${variant}`);
  const g = withUv(compactGeometry(mesh));
  g.name = `Pass023_${kind}_${variant}`;
  return g;
}

/** The bounds of a geometry, as a fit target. */
export function boundsOf(geometry: THREE.BufferGeometry): Bounds {
  geometry.computeBoundingBox();
  const b = geometry.boundingBox!;
  return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
}

/**
 * The bounds of a library node to fit a shape to: those stored with the node, for a template the
 * game only measures (tools/art/lowpoly/trim_libraries.mjs), or its own meshes' (which sit at the
 * node's origin).
 */
export function nodeBounds(node: THREE.Object3D): Bounds {
  const stored: unknown = node.userData.bounds;
  if (Array.isArray(stored) && stored.length === 6) {
    const [a, b, c, d, e, f] = stored.map((n) => Math.fround(Number(n)));
    if (d >= a && e >= b && f >= c) return [a, b, c, d, e, f];
    throw Error(`${node.name}: invalid stored bounds`);
  }
  const box = new THREE.Box3();
  node.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox!);
  });
  if (box.isEmpty()) throw Error(`${node.name} has no shape to measure`);
  return [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
}

/**
 * Largest permitted ratio between a fitted plant's horizontal and vertical scale (Pass 027D).
 * Exact box fitting crushed the meadow blades 20-44x flat and stretched halimeda and caulerpa
 * tufts 2-3x wide; within this ratio a tuft keeps its authored proportions.
 */
export const PLANT_FIT_MAX_ANISOTROPY = 1.6;

/**
 * A library plant fitted to the template it replaces: its height and base centre exactly, its
 * width and depth as close to the template's as `PLANT_FIT_MAX_ANISOTROPY` allows (so a plant is
 * never visibly flattened or stretched to fill an old model's box).
 */
export function fittedPlant(
  kind: PlantKind,
  seed: number,
  template: THREE.BufferGeometry | Bounds,
): THREE.BufferGeometry {
  const g = plantGeometry(kind, seed),
    [x0, y0, z0, x1, y1, z1] =
      template instanceof THREE.BufferGeometry ? boundsOf(template) : template,
    [a0, b0, c0, a1, b1, c1] = boundsOf(g),
    sy = (y1 - y0) / Math.max(1e-6, b1 - b0),
    clamp = (s: number) =>
      Math.min(
        sy * PLANT_FIT_MAX_ANISOTROPY,
        Math.max(sy / PLANT_FIT_MAX_ANISOTROPY, s),
      ),
    sx = clamp((x1 - x0) / Math.max(1e-6, a1 - a0)),
    sz = clamp((z1 - z0) / Math.max(1e-6, c1 - c0)),
    hx = ((a1 - a0) * sx) / 2,
    hz = ((c1 - c0) * sz) / 2,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  return withUv(fitToBox(g, [cx - hx, y0, cz - hz, cx + hx, y1, cz + hz]));
}

/** The library plant kind that redraws a reef-library or composed-section plant template. */
export function plantKindForNode(node: string): PlantKind | undefined {
  if (/GrassShort/.test(node)) return 'seagrassShort';
  if (/Meadow_Blade|OuterPlant_blade/.test(node)) return 'meadowBlade';
  if (/Turtle_Grass|Plant_Grass|PlantSpot_Grass_|OuterPlant_grass/.test(node))
    return 'seagrass';
  if (/Caulerpa/.test(node)) return 'caulerpa';
  if (/Halimeda/.test(node)) return 'halimeda';
  if (/Red_Algae|RedAlga/.test(node)) return 'redAlga';
  return undefined;
}

export type AnemonePart = 'hostAnemone' | 'anemoneColumn' | 'anemoneCrown';

/**
 * An anemone part (the clownfish's host anemone, or the kelp-forest and Antarctic anemone's column
 * and its pivoting crown), fitted to the bounds of the shape it replaces. Caller-owned.
 */
export function anemoneGeometry(
  part: AnemonePart,
  bounds?: Bounds,
): THREE.BufferGeometry {
  const g = compactGeometry(VEGETATION_MESHES[part]);
  if (bounds) fitToBox(g, bounds);
  g.name = `Pass023_${part}`;
  return withUv(g);
}
