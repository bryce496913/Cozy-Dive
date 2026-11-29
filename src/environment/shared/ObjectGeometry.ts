import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

/**
 * Pass 025b: the shared low-poly object language. Man-made rectangular parts keep their exact
 * outer dimensions but lose the blockout look: each edge carries one deliberate chamfer (a single
 * bevel plane, never a rounded multi-segment bevel), so furniture, the tank housing and trim catch
 * a clean highlight along their edges.
 */
export const CHAMFER = { fraction: 0.18, max: 0.012 } as const;

/** A box with one chamfer plane per edge, centred like THREE.BoxGeometry. Non-indexed, flat. */
export function chamferedBox(
  width: number,
  height: number,
  depth: number,
): THREE.BufferGeometry {
  const c = Math.min(
      CHAMFER.max,
      CHAMFER.fraction * Math.min(width, height, depth),
    ),
    hx = width / 2,
    hy = height / 2,
    hz = depth / 2;
  if (c <= 1e-5)
    return new THREE.BoxGeometry(width, height, depth).toNonIndexed();
  const points: THREE.Vector3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        // Each corner becomes three points, each pulled in along two axes: a chamfered corner.
        points.push(
          new THREE.Vector3(sx * hx, sy * (hy - c), sz * (hz - c)),
          new THREE.Vector3(sx * (hx - c), sy * hy, sz * (hz - c)),
          new THREE.Vector3(sx * (hx - c), sy * (hy - c), sz * hz),
        );
      }
  const g = new ConvexGeometry(points);
  g.deleteAttribute('uv');
  g.name = 'Chamfered box';
  return g;
}

/** The chamfered equivalent of a THREE.BoxGeometry (same size and centre); other shapes as given. */
export function chamferIfBox(
  source: THREE.BufferGeometry,
): THREE.BufferGeometry {
  if (!(source instanceof THREE.BoxGeometry)) return source;
  const { width, height, depth } = source.parameters;
  // The box may have been moved (or turned) after it was made: follow its actual bounds, and
  // keep any box that no longer matches its parameters (turned or deformed) as it is.
  source.computeBoundingBox();
  const b = source.boundingBox!,
    size = b.getSize(new THREE.Vector3()),
    centre = b.getCenter(new THREE.Vector3());
  if (
    Math.abs(size.x - width) > 1e-6 ||
    Math.abs(size.y - height) > 1e-6 ||
    Math.abs(size.z - depth) > 1e-6
  )
    return source;
  return chamferedBox(width, height, depth).translate(
    centre.x,
    centre.y,
    centre.z,
  );
}
