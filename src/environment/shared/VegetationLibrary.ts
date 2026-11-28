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

type Bounds = readonly [number, number, number, number, number, number];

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

/** A library plant fitted exactly to the bounds of the template it replaces. */
export function fittedPlant(
  kind: PlantKind,
  seed: number,
  template: THREE.BufferGeometry,
): THREE.BufferGeometry {
  return withUv(fitToBox(plantGeometry(kind, seed), boundsOf(template)));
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
