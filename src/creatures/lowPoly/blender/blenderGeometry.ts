import * as THREE from 'three';
import { BLENDER_SMALL_MESHES, type BlenderMesh } from './smallMeshes';

/**
 * A Blender-authored small creature (tools/art/lowpoly/small_rare_creatures.py) as caller-owned
 * geometry: unindexed flat-shaded triangles with per-corner colours and face normals, the same
 * contract as the code-built shapes it replaces.
 */
export function blenderGeometry(mesh: BlenderMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(mesh.position, 3),
  );
  g.setAttribute('color', new THREE.Float32BufferAttribute(mesh.color, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
export type BlenderSmallId = keyof typeof BLENDER_SMALL_MESHES;
export const blenderSmall = (id: BlenderSmallId): THREE.BufferGeometry =>
  blenderGeometry(BLENDER_SMALL_MESHES[id]);
