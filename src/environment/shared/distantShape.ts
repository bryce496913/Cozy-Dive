import * as THREE from 'three';
import { compactGeometry } from './CoralLibrary';
import type { CompactMesh } from './compactMesh';
import { numbersOf } from './rawAttributes';
import { DISTANT_SHAPES } from './distantShapes';

/**
 * Model and performance pass: the light stand-ins for props that are drawn hundreds of times, for
 * the copies only a few dozen pixels tall (`GrowthVisibility` picks them by size on screen). They
 * are made from the full models by tools/art/lowpoly/distant_shapes.mjs, which keeps the candidate
 * closest in outline and colour, and `tests/distant-shapes.test.ts` holds them to it.
 */
export interface DistantShape extends CompactMesh {
  /** Positions are in 1/(1000 unit) m, so small props keep their proportions. */
  readonly unit: number;
  /** The box of the full model it was made from (x, y, z, then the far corner). */
  readonly of: readonly number[];
}
export type DistantId = keyof typeof DISTANT_SHAPES;

/**
 * The stand-in for `near`, with its attributes (whatever the material reads: sway weights and the
 * like are taken from the nearest point of the full model). A model fitted to another box than the
 * one the stand-in was made from (the plants are) takes its stand-in along. Caller-owned.
 */
export function distantShape(
  id: DistantId,
  near: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const { unit, of, ...mesh }: DistantShape = DISTANT_SHAPES[id],
    g = compactGeometry(mesh),
    p = g.getAttribute('position');
  if (!near.boundingBox) near.computeBoundingBox();
  const lo = near.boundingBox!.min.toArray(),
    hi = near.boundingBox!.max.toArray();
  for (let k = 0; k < 3; k++) {
    const from = of[k + 3] - of[k],
      scale = from > 1e-9 ? (hi[k] - lo[k]) / from : 1;
    for (let i = 0; i < p.count; i++)
      p.setComponent(
        i,
        k,
        lo[k] + (p.getComponent(i, k) / unit - of[k]) * scale,
      );
  }
  g.computeVertexNormals();
  return matchAttributes(g, near);
}

/** The stand-in made for the library plant (see `plantGeometry`) that `near` is. */
export function plantShapeId(near: THREE.BufferGeometry): DistantId {
  if (!hasPlantShape(near))
    throw Error(`No distant shape for the plant ${near.name || '(unnamed)'}`);
  return near.name.replace(/^Pass023_/, '') as DistantId;
}
export const hasPlantShape = (near: THREE.BufferGeometry): boolean =>
  Object.hasOwn(DISTANT_SHAPES, near.name.replace(/^Pass023_/, ''));

/** Give `far` exactly the attributes of `near`, from its nearest vertices. */
export function matchAttributes(
  far: THREE.BufferGeometry,
  near: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const p = far.getAttribute('position'),
    extra = Object.keys(near.attributes).filter(
      (name) => !['position', 'normal', 'color'].includes(name),
    );
  for (const name of Object.keys(far.attributes))
    if (!near.getAttribute(name)) far.deleteAttribute(name);
  if (extra.length) {
    const nearest = new Uint32Array(p.count),
      from = numbersOf(p),
      to = numbersOf(near.getAttribute('position'));
    for (let i = 0; i < p.count; i++) {
      const x = from[i * 3],
        y = from[i * 3 + 1],
        z = from[i * 3 + 2];
      let best = Infinity;
      for (let j = 0; j < to.length; j += 3) {
        const dx = to[j] - x,
          dy = to[j + 1] - y,
          dz = to[j + 2] - z,
          d = dx * dx + dy * dy + dz * dz;
        if (d < best) {
          best = d;
          nearest[i] = j / 3;
        }
      }
    }
    for (const name of extra) {
      const from = near.getAttribute(name),
        to = new Float32Array(p.count * from.itemSize);
      nearest.forEach((j, i) => {
        for (let k = 0; k < from.itemSize; k++)
          to[i * from.itemSize + k] = from.getComponent(j, k);
      });
      far.setAttribute(name, new THREE.BufferAttribute(to, from.itemSize));
    }
  }
  far.computeBoundingBox();
  far.computeBoundingSphere();
  return far;
}
