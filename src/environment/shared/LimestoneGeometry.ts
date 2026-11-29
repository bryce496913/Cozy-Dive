import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rockShape } from '../RockGeometry';

/**
 * Weathered limestone. Pass 027B: a designed library stone (rockShape) cut by two bedding planes
 * and oblique breaks, so the broad flat limestone faces are kept, but drawn as its own softly
 * shaded mesh (the cuts meet the weathered stone in rounded transitions) instead of the
 * sharp-edged convex hull of the cut points. The collider is the convex hull of the drawn rock,
 * carried for `rockCollider`; `carved`, `detail` and `massing` are kept for the callers' seeds.
 */
export function limestoneGeometry(
  seed: number,
  family: number,
  carved = false,
  detail = 3,
  massing = true,
): THREE.BufferGeometry {
  void carved;
  void detail;
  void massing;
  const source = rockShape(seed, family, 2);
  source.deleteAttribute('normal');
  const indexed = mergeVertices(source, 1e-5);
  source.dispose();
  const vertices = indexed.getAttribute('position'),
    colours = indexed.getAttribute('color'),
    tilt = Math.sin(seed) * 0.16,
    points: THREE.Vector3[] = [];
  for (let i = 0; i < vertices.count; i++) {
    let x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i);
    // Two bedding planes and oblique breaks expose broad, irregular flat faces.
    y = Math.max(-0.55 + z * 0.09, Math.min(0.56 + x * tilt, y));
    x = Math.max(-0.72 - y * 0.18, Math.min(0.75 - z * 0.2, x));
    z = Math.min(0.76 + y * 0.12, z);
    vertices.setXYZ(i, x, y, z);
    points.push(new THREE.Vector3(x, y, z));
    // Warm pale limestone over the stone's own smooth tone field.
    if (colours)
      colours.setXYZ(
        i,
        colours.getX(i),
        colours.getY(i) * 0.98,
        colours.getZ(i) * 0.92,
      );
  }
  indexed.computeVertexNormals();
  const result = indexed.toNonIndexed();
  indexed.dispose();
  const hull = new ConvexGeometry(points);
  result.computeBoundingBox();
  result.userData.collisionHull = Array.from(
    hull.getAttribute('position').array as Float32Array,
  );
  hull.dispose();
  result.userData.collisionBox = result
    .boundingBox!.min.toArray()
    .concat(result.boundingBox!.max.toArray());
  result.userData.softRock = true;
  return result;
}
