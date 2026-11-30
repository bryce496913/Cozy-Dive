import * as THREE from 'three';

/**
 * Motion for the collection's code-assembled shapes (the field guide's cards and the tank's
 * little ones): two relative morph targets per shape, driven a quarter-cycle apart, so a body
 * wave travels along a swimmer or crawler, a ripple runs round a star's or octopus's arms, and
 * fixed life sways in the current. Geometry-only and allocation-free per frame.
 *
 * - `swim`: a body wave along the long axis, growing toward the ends;
 * - `crawl`: the same, smaller and slower (legs and bodies shuffling);
 * - `radial`: a round animal's arms rising and falling in a wave round the body;
 * - `sway`: fixed life leaning with the current, more toward its top.
 */
export type ShapeMotionKind = 'swim' | 'crawl' | 'radial' | 'sway' | 'none';

/** Amplitude (fraction of the shape's size) and rate (cycles per second) of each motion. */
export const SHAPE_MOTION: Readonly<
  Record<Exclude<ShapeMotionKind, 'none'>, { amp: number; hz: number }>
> = {
  swim: { amp: 0.07, hz: 0.9 },
  crawl: { amp: 0.035, hz: 0.45 },
  radial: { amp: 0.09, hz: 0.3 },
  sway: { amp: 0.06, hz: 0.22 },
};

/** Which motion suits an album motion on this shape (`none` when it already has its own morphs). */
export function shapeMotionKind(
  motion: 'swim' | 'school' | 'glide' | 'crawl' | 'drift' | 'still',
  geometry: THREE.BufferGeometry,
): ShapeMotionKind {
  if (geometry.morphAttributes.position?.length) return 'none';
  if (motion === 'swim' || motion === 'school' || motion === 'glide')
    return 'swim';
  if (motion === 'crawl') {
    geometry.computeBoundingBox();
    const s = geometry.boundingBox!.getSize(new THREE.Vector3());
    // Round footprints (stars, urchins, octopuses, sea spiders) ripple round; long ones shuffle.
    return Math.max(s.x, s.z) / Math.max(1e-6, Math.min(s.x, s.z)) < 1.45
      ? 'radial'
      : 'crawl';
  }
  return 'sway';
}

/** Add the motion's two relative morph targets to `geometry` (in place). */
export function addShapeMotion(
  geometry: THREE.BufferGeometry,
  kind: ShapeMotionKind,
): void {
  if (kind === 'none') return;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!,
    size = box.getSize(new THREE.Vector3()),
    centre = box.getCenter(new THREE.Vector3()),
    p = geometry.getAttribute('position'),
    a = new Float32Array(p.count * 3),
    b = new Float32Array(p.count * 3),
    amp = SHAPE_MOTION[kind].amp;
  const alongX = size.x >= size.z,
    length = Math.max(size.x, size.z),
    radius = Math.max(1e-6, Math.max(size.x, size.z) / 2),
    height = Math.max(1e-6, size.y);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - centre.x,
      y = p.getY(i) - box.min.y,
      z = p.getZ(i) - centre.z,
      o = i * 3;
    if (kind === 'swim' || kind === 'crawl') {
      // Position along the body (-1 … 1); the wave grows toward the ends.
      const s = (alongX ? x : z) / Math.max(1e-6, length / 2),
        reach = amp * length * (0.25 + 0.75 * s * s),
        k = s * Math.PI * 1.2,
        side = alongX ? 2 : 0;
      a[o + side] = reach * Math.sin(k);
      b[o + side] = reach * Math.cos(k);
    } else if (kind === 'radial') {
      const r = Math.min(1, Math.hypot(x, z) / radius),
        t = Math.atan2(z, x),
        lift = amp * radius * r * r;
      a[o + 1] = lift * Math.sin(3 * t);
      b[o + 1] = lift * Math.cos(3 * t);
    } else {
      const u = y / height,
        lean = amp * Math.max(height, length) * u * u;
      a[o] = lean;
      b[o + 2] = lean;
    }
  }
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [
    new THREE.Float32BufferAttribute(a, 3),
    new THREE.Float32BufferAttribute(b, 3),
  ];
}

/** Pose a mesh with shape motion at time `t` (s); `still` holds it at rest (reduced motion). */
export function driveShapeMotion(
  mesh: THREE.Mesh,
  kind: ShapeMotionKind,
  t: number,
  still = false,
): void {
  const w = mesh.morphTargetInfluences;
  if (kind === 'none' || !w || w.length < 2) return;
  if (still) {
    w[0] = w[1] = 0;
    return;
  }
  const phase = t * SHAPE_MOTION[kind].hz * Math.PI * 2;
  w[0] = Math.sin(phase);
  w[1] = kind === 'sway' ? 0.6 * Math.sin(phase * 0.7 + 1) : Math.cos(phase);
}
