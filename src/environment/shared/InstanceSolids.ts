import * as THREE from 'three';
import type { ConvexCollider } from '../../player/collision';
import { rockCollider } from '../rockCollider';

/** Playtest: how much of a piece's width each side its solid leaves out (soft tips). */
const SOLID_TRIM = 0.15;

/**
 * Playtest: every placed copy of an instanced coral (sea fans, soft corals) solid to the swimmer.
 * One oriented box per copy: the template's own bounds, trimmed a little at the sides and top so
 * the tips can still be brushed past, turned and scaled with the copy (so a flat fan stays a thin
 * slab, not the square its turned outline would fill). Copies shorter than `minHeight` (m) stay
 * open.
 */
export function instanceSolids(
  mesh: THREE.InstancedMesh,
  minHeight = 0.3,
): ConvexCollider[] {
  const g = mesh.geometry;
  g.computeBoundingBox();
  const b = g.boundingBox!,
    size = b.getSize(new THREE.Vector3());
  if (!(size.x > 0 && size.y > 0 && size.z > 0)) return [];
  const box = new THREE.BoxGeometry(
    size.x * (1 - 2 * SOLID_TRIM),
    size.y * 0.9,
    size.z * (1 - 2 * SOLID_TRIM),
  );
  box.translate(
    (b.min.x + b.max.x) / 2,
    b.min.y + size.y * 0.45,
    (b.min.z + b.max.z) / 2,
  );
  const m = new THREE.Matrix4(),
    world = new THREE.Box3(),
    out: ConvexCollider[] = [];
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    m.premultiply(mesh.matrixWorld);
    world.copy(b).applyMatrix4(m);
    if (world.max.y - world.min.y < minHeight) continue;
    out.push(rockCollider(box, m));
  }
  box.dispose();
  return out;
}
