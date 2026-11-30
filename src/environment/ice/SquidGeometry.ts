import * as THREE from 'three';
import { blenderGeometry } from '../../creatures/lowPoly/blender/blenderGeometry';
import { BLENDER_SMALL_MESHES_B8 } from '../../creatures/lowPoly/blender/smallMeshesB8';

/** Mantle, paired fins and eight tapering arms in one draw, with two swimming poses. */
export function squidGeometry(): THREE.BufferGeometry {
  // Pass B8: the faceted Blender squid (tools/art/lowpoly/small_b8.py), in the code shape's
  // bounds; its two swimming poses are derived from its positions as before.
  const geometry = blenderGeometry(BLENDER_SMALL_MESHES_B8.colossalSquid);
  const base = geometry.getAttribute('position');
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [-1, 1].map((sign) => {
    const delta = new Float32Array(base.count * 3);
    for (let i = 0; i < base.count; i++) {
      const z = base.getZ(i),
        weight = Math.max(0, z) / 3.2;
      delta[i * 3] =
        sign * 0.22 * weight * weight * Math.sin(z * 2 + base.getX(i) * 3);
      delta[i * 3 + 1] = sign * 0.16 * weight * Math.sin(z * 2.3);
    }
    return new THREE.BufferAttribute(delta, 3);
  });
  geometry.computeBoundingSphere();
  return geometry;
}
