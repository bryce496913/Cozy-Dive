import type * as THREE from 'three';
import { blenderSmall } from '../../creatures/lowPoly/blender/blenderGeometry';

/**
 * v0.6 Pass 053 (visual consistency): the spiny lobster rebuilt to the creature standard. Same
 * contract as the Pass 041 body: facing +z, underside at y 0, about 0.45 m from horns to tail fan,
 * one vertex-coloured geometry (the long antennae stay separate). What it adds over the old
 * stretched sphere and boxes:
 *   - a cephalothorax shaped as a lobster's: a squarish, slightly tapering carapace with a cervical
 *     groove, forward-raked spines in rows along its top and flanks, and pale spots;
 *   - two big, curved horns over stalked eyes, and short forked antennules;
 *   - an abdomen of six overlapping tergites, each with a groove, a pair of pale spots, and
 *     pointed pleura curving down its sides;
 *   - a real tail fan: a rounded telson between two pairs of paddle-shaped uropods, banded;
 *   - five pairs of walking legs, banded orange and cream. V0.7 Pass 078: articulated podomeres
 *     that overlap at each joint (`podomere`), not cylinders meeting at a ball.
 * Colour: deep red-brown, the spines darker, spots and bands pale yellow-cream.
 */
/**
 * Low-poly pass B2: the Blender-authored faceted model (tools/art/lowpoly/), same orientation,
 * size, base and attributes as the code-built shape it replaces.
 */
export function spinyLobsterBody(): THREE.BufferGeometry {
  return blenderSmall('spinyLobster');
}
