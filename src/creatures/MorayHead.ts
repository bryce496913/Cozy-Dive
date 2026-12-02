import * as THREE from 'three';
import { blenderGeometry } from './lowPoly/blender/blenderGeometry';
import type { BlenderMesh } from './lowPoly/blender/smallMeshes';
import { BLENDER_MORAY_MESHES } from '../fish/lowPoly/blender/fishMeshes';

/**
 * Pass 019 hotfix: a sculpted moray head in place of the earlier ellipsoid. A long tapering snout
 * over a deep gape, a raised brow behind small forward-set eyes, tubular front nostrils, a hinged
 * lower jaw with fine teeth, and gill openings. Local frame: +z towards the snout, y up, origin at
 * the end of the body centreline. Skin vertices carry `moraySkinMask` 1 so the shared moray shader
 * mottles them like the body; eyes, mouth lining and teeth keep their own colours (mask 0).
 */

/** Hinge of the lower jaw in head space. */
export const MORAY_JAW_HINGE = new THREE.Vector3(0, -0.012, -0.07);

export interface MorayHeadParts {
  /** Textured-skin surfaces (with UVs) and small coloured details, for head and lower jaw. */
  readonly headSkin: THREE.BufferGeometry;
  readonly head: THREE.BufferGeometry[];
  /** Lower jaw parts in jaw space (pivot at `MORAY_JAW_HINGE`). */
  readonly jawSkin: THREE.BufferGeometry;
  readonly jaw: THREE.BufferGeometry[];
}

/** A Blender part (Pass B6b) with the moray shader's attributes: zero UVs and no shader mottle. */
function blenderPart(mesh: BlenderMesh): THREE.BufferGeometry {
  const g = blenderGeometry(mesh),
    count = g.getAttribute('position').count;
  g.setAttribute(
    'uv',
    new THREE.BufferAttribute(new Float32Array(count * 2), 2),
  );
  g.setAttribute(
    'moraySkinMask',
    new THREE.BufferAttribute(new Float32Array(count), 1),
  );
  return g;
}
/**
 * Pass B6b: the head and jaw are authored in Blender (tools/art/lowpoly/fish_anchored.py) in the
 * same head and hinge frames: faceted skin with the snowflake blotches as colour blocks, eyes,
 * nostrils, gill openings and teeth.
 */
export function morayHeadParts(): MorayHeadParts {
  return {
    headSkin: blenderPart(BLENDER_MORAY_MESHES.morayHead),
    head: [blenderPart(BLENDER_MORAY_MESHES.morayHeadDetail)],
    jawSkin: blenderPart(BLENDER_MORAY_MESHES.morayJaw),
    jaw: [blenderPart(BLENDER_MORAY_MESHES.morayJawDetail)],
  };
}
