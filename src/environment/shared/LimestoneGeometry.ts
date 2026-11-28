import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { rockShape } from '../RockGeometry';

/**
 * Fractured limestone rather than rounded river stones. The hull is the collider. By default the
 * rendered rock is that hull (tunnel-mouth rubble); with `carved` (V0.7 Pass 079) the rendered
 * rock is carved inside it, with the hull's exact bounds and the hull carried for `rockCollider`,
 * so fitting, placement and collision are unchanged.
 */
export function limestoneGeometry(
  seed: number,
  family: number,
  carved = false,
  detail = 3,
  massing = true,
): THREE.BufferGeometry {
  const source = rockShape(seed, family, 2),
    vertices = source.getAttribute('position');
  const points: THREE.Vector3[] = [];
  const tilt = Math.sin(seed) * 0.16;
  for (let i = 0; i < vertices.count; i++) {
    let x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i);
    // Two bedding planes and oblique breaks expose broad, irregular angular faces.
    y = Math.max(-0.55 + z * 0.09, Math.min(0.56 + x * tilt, y));
    x = Math.max(-0.72 - y * 0.18, Math.min(0.75 - z * 0.2, x));
    z = Math.min(0.76 + y * 0.12, z);
    points.push(new THREE.Vector3(x, y, z));
  }
  source.dispose();
  // Pass 024c: drawn as the hull's own broad planes (it was carved inside it), so the rendered
  // rock and its collider are the same shape. `carved`, `detail` and `massing` are kept for the
  // callers' seeds but no longer add surface relief.
  void carved;
  void detail;
  void massing;
  const hull = new ConvexGeometry(points),
    result = hull.index ? hull.toNonIndexed() : hull;
  if (result !== hull) hull.dispose();
  result.computeVertexNormals();
  const pos = result.getAttribute('position'),
    normal = result.getAttribute('normal'),
    colors = new Float32Array(pos.count * 3);
  for (let t = 0; t < pos.count; t += 3) {
    const y = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3,
      ny = normal.getY(t),
      // Tonal blocks: lit tops, two bedding tones on the sides, shadowed undersides.
      tone =
        ny > 0.55
          ? 0.92
          : ny < -0.35
            ? 0.62
            : Math.sin(y * 7 + seed) > 0
              ? 0.82
              : 0.75;
    for (let j = 0; j < 3; j++)
      colors.set([tone, tone * 0.98, tone * 0.91], (t + j) * 3);
  }
  result.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  result.computeBoundingBox();
  result.userData.collisionHull = Array.from(pos.array as Float32Array);
  result.userData.collisionBox = result
    .boundingBox!.min.toArray()
    .concat(result.boundingBox!.max.toArray());
  result.userData.faceted = true;
  return result;
}
