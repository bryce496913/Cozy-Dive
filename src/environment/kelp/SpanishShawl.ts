import * as THREE from 'three';
import { blenderSmall } from '../../creatures/lowPoly/blender/blenderGeometry';

/**
 * v0.6 Pass 053 (visual consistency): the Spanish shawl nudibranch rebuilt to the creature
 * standard. Same contract as the Pass 044 geometry: facing +z, its foot at y 0, about 7 cm long,
 * vertex-coloured. What it adds over the old ellipsoid and cones:
 *   - a slender, tapering body with a flared foot margin and a pointed tail;
 *   - long purple oral tentacles sweeping out at the front;
 *   - two scarlet, ringed (lamellate) rhinophores;
 *   - dense clusters of fat, curved orange cerata in rows down each side of the back, with paler
 *     tips, overlapping as the real animal's do.
 */

/**
 * Low-poly pass B2: the Blender-authored faceted model (tools/art/lowpoly/), same orientation,
 * size, base and attributes as the code-built shape it replaces (kept below as the reference).
 */
export function spanishShawlGeometry(): THREE.BufferGeometry {
  return blenderSmall('spanishShawl');
}
