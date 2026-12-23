import * as THREE from 'three';

/**
 * Pass 027C.2: an asset's real attachment shape, measured from its own geometry (in its model
 * space: the attachment origin at (0, 0, 0), growth towards +Y), so placement validates the actual
 * model, not a family-wide cylinder:
 *
 * - `footprint`: points of the base that rest on the support (the lowest band of the model, spread
 *   by farthest-point sampling, so a narrow stalk, a broad dome or an asymmetric foot are each
 *   sampled where they really touch);
 * - `body`: samples of the rest of the model (one per occupied cell of a coarse grid over its
 *   bounds; the attachment region near the root is excluded, since controlled seating is allowed
 *   there);
 * - `spheres`: a sphere proxy of the body (one sphere per occupied cell, sized to the vertices in
 *   it), so a branching colony's negative space stays free for its neighbours;
 * - `rootHeight`: the height of the permitted attachment region (model units).
 *
 * Measured once per geometry and cached (geometries are shared by every instance).
 */
export interface AttachmentShape {
  /** Footprint contact points, xyz triplets (model units). */
  readonly footprint: Float32Array;
  /** Body samples above the attachment region, xyz triplets (model units). */
  readonly body: Float32Array;
  /** Sphere proxy of the whole model: x, y, z, radius per sphere (model units). */
  readonly spheres: Float32Array;
  /** Model bounds. */
  readonly min: THREE.Vector3;
  readonly max: THREE.Vector3;
  /** Height of the permitted attachment region above the model's lowest point (model units). */
  readonly rootHeight: number;
}

export interface ShapeOptions {
  /** Share of the model's height that counts as its attachment region (default 0.12). */
  readonly rootBand?: number;
  /** Grid cells per axis for the body samples and spheres (default 6). */
  readonly cells?: number;
  /** Footprint points (default 12). */
  readonly footprintPoints?: number;
  /** Most body samples kept (spread by farthest-point sampling; default all). */
  readonly bodyPoints?: number;
}

const cache = new WeakMap<THREE.BufferGeometry, Map<string, AttachmentShape>>();

/** The attachment shape of a geometry (cached per geometry and options). */
export function shapeOf(
  geometry: THREE.BufferGeometry,
  options: ShapeOptions = {},
): AttachmentShape {
  const key = `${options.rootBand ?? 0.12}/${options.cells ?? 6}/${options.footprintPoints ?? 12}/${options.bodyPoints ?? 0}`;
  let byKey = cache.get(geometry);
  if (!byKey) cache.set(geometry, (byKey = new Map()));
  let shape = byKey.get(key);
  if (!shape) byKey.set(key, (shape = measure(geometry, options)));
  return shape;
}

/**
 * Astra A08: give a geometry its shape for placement instead of measuring it (the coral library's
 * frozen seats). Holds for the default options and the geometry as it is now: a caller that
 * reshapes it afterwards must measure a copy.
 */
export function seatShape(
  geometry: THREE.BufferGeometry,
  shape: AttachmentShape,
): void {
  cache.set(geometry, new Map([['0.12/6/12/0', shape]]));
}

/** Forget what was measured or given for a geometry that is being reshaped. */
export function forgetShape(geometry: THREE.BufferGeometry): void {
  cache.delete(geometry);
}

function measure(
  geometry: THREE.BufferGeometry,
  options: ShapeOptions,
): AttachmentShape {
  const p = geometry.getAttribute('position'),
    band = options.rootBand ?? 0.12,
    cells = options.cells ?? 6,
    want = options.footprintPoints ?? 12,
    min = new THREE.Vector3(Infinity, Infinity, Infinity),
    max = new THREE.Vector3(-Infinity, -Infinity, -Infinity),
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    min.min(v);
    max.max(v);
  }
  const size = max.clone().sub(min),
    height = Math.max(1e-6, size.y),
    rootHeight = band * height,
    baseTop = min.y + rootHeight;
  // Footprint: the base band's vertices, spread by farthest-point sampling in the root plane.
  const base: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // The lowest 5% of the model only (the root band below is a separate, larger region).
    if (v.y <= min.y + 0.05 * height) base.push(v.x, v.y, v.z);
  }
  const footprint = farthest(base, want);
  // Body samples and spheres: one per occupied cell of a coarse grid.
  const step = new THREE.Vector3(
      Math.max(1e-6, size.x / cells),
      Math.max(1e-6, size.y / cells),
      Math.max(1e-6, size.z / cells),
    ),
    acc = new Map<number, number[]>();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ix = Math.min(cells - 1, Math.floor((v.x - min.x) / step.x)),
      iy = Math.min(cells - 1, Math.floor((v.y - min.y) / step.y)),
      iz = Math.min(cells - 1, Math.floor((v.z - min.z) / step.z)),
      k = (ix * cells + iy) * cells + iz;
    let a = acc.get(k);
    if (!a) acc.set(k, (a = []));
    a.push(v.x, v.y, v.z);
  }
  const body: number[] = [],
    spheres: number[] = [],
    cellSize = Math.max(step.x, step.y, step.z);
  for (const list of acc.values()) {
    let cx = 0,
      cy = 0,
      cz = 0;
    const n = list.length / 3;
    for (let i = 0; i < list.length; i += 3) {
      cx += list[i];
      cy += list[i + 1];
      cz += list[i + 2];
    }
    cx /= n;
    cy /= n;
    cz /= n;
    let r = 0;
    for (let i = 0; i < list.length; i += 3)
      r = Math.max(
        r,
        Math.hypot(list[i] - cx, list[i + 1] - cy, list[i + 2] - cz),
      );
    // A sphere covering most of the cell's material, never a point, never the whole grid.
    spheres.push(
      cx,
      cy,
      cz,
      THREE.MathUtils.clamp(r * 0.8, cellSize * 0.2, cellSize * 0.75),
    );
    if (cy > baseTop) body.push(cx, cy, cz);
  }
  const kept =
    options.bodyPoints && body.length / 3 > options.bodyPoints
      ? spread3(body, options.bodyPoints)
      : body;
  return {
    footprint: new Float32Array(footprint),
    body: new Float32Array(kept),
    spheres: new Float32Array(spheres),
    min,
    max,
    rootHeight,
  };
}

/** Up to `n` points of `pts` (xyz triplets) spread by farthest-point sampling in 3D. */
function spread3(pts: readonly number[], n: number): number[] {
  const count = pts.length / 3,
    chosen = [0],
    dist = new Float64Array(count).fill(Infinity);
  while (chosen.length < n) {
    const last = chosen[chosen.length - 1];
    let pick = -1,
      far = -1;
    for (let i = 0; i < count; i++) {
      const d = Math.hypot(
        pts[i * 3] - pts[last * 3],
        pts[i * 3 + 1] - pts[last * 3 + 1],
        pts[i * 3 + 2] - pts[last * 3 + 2],
      );
      if (d < dist[i]) dist[i] = d;
      if (dist[i] > far) {
        far = dist[i];
        pick = i;
      }
    }
    if (far <= 1e-9) break;
    chosen.push(pick);
  }
  return chosen.flatMap((i) => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]]);
}

/** Up to `n` points of `pts` (xyz triplets) spread by farthest-point sampling in x/z. */
function farthest(pts: readonly number[], n: number): number[] {
  const count = pts.length / 3;
  if (!count) return [0, 0, 0];
  // Start from the point nearest the base's centre, so a centred root is always sampled.
  let cx = 0,
    cz = 0;
  for (let i = 0; i < pts.length; i += 3) {
    cx += pts[i];
    cz += pts[i + 2];
  }
  cx /= count;
  cz /= count;
  let first = 0,
    best = Infinity;
  for (let i = 0; i < count; i++) {
    const d = Math.hypot(pts[i * 3] - cx, pts[i * 3 + 2] - cz);
    if (d < best) {
      best = d;
      first = i;
    }
  }
  const chosen = [first],
    dist = new Float64Array(count).fill(Infinity);
  while (chosen.length < Math.min(n, count)) {
    const last = chosen[chosen.length - 1];
    let pick = -1,
      far = -1;
    for (let i = 0; i < count; i++) {
      const d = Math.hypot(
        pts[i * 3] - pts[last * 3],
        pts[i * 3 + 2] - pts[last * 3 + 2],
      );
      if (d < dist[i]) dist[i] = d;
      if (dist[i] > far) {
        far = dist[i];
        pick = i;
      }
    }
    if (far <= 1e-6) break;
    chosen.push(pick);
  }
  return chosen.flatMap((i) => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]]);
}

/** A shape's spheres in world space, through `matrix` (radius scaled by its largest scale). */
export function worldSpheres(
  shape: AttachmentShape,
  matrix: THREE.Matrix4,
  inflate: (localY01: number) => number = () => 0,
): Float32Array {
  const s = shape.spheres,
    out = new Float32Array(s.length),
    v = new THREE.Vector3(),
    scale = matrix.getMaxScaleOnAxis(),
    h = Math.max(1e-6, shape.max.y - shape.min.y);
  for (let i = 0; i < s.length; i += 4) {
    v.set(s[i], s[i + 1], s[i + 2]).applyMatrix4(matrix);
    out[i] = v.x;
    out[i + 1] = v.y;
    out[i + 2] = v.z;
    out[i + 3] = s[i + 3] * scale + inflate((s[i + 1] - shape.min.y) / h);
  }
  return out;
}

/**
 * How much of sphere set `a` substantially overlaps sphere set `b`: the share of `a`'s spheres
 * that sink into one of `b`'s by more than `depth` of their own radius. Natural touching (a leaf
 * brushing a colony, two colonies' growth meeting) stays below it; one body through another does
 * not.
 */
export function sphereOverlap(
  a: Float32Array,
  b: Float32Array,
  depth = 0.35,
): number {
  if (!a.length || !b.length) return 0;
  // A sphere of `a` can only sink into `b` if it reaches `b`'s bounds (grown by `b`'s largest
  // radius); most pairs of neighbours fail this, so the pairwise test below runs rarely. The test
  // itself compares squared distances (Math.hypot is slow): sink > depth·min(ra, rb) is
  // d < ra + rb − depth·min(ra, rb).
  let x0 = Infinity,
    y0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    z1 = -Infinity,
    rMax = 0;
  for (let j = 0; j < b.length; j += 4) {
    x0 = Math.min(x0, b[j]);
    x1 = Math.max(x1, b[j]);
    y0 = Math.min(y0, b[j + 1]);
    y1 = Math.max(y1, b[j + 1]);
    z0 = Math.min(z0, b[j + 2]);
    z1 = Math.max(z1, b[j + 2]);
    rMax = Math.max(rMax, b[j + 3]);
  }
  let hit = 0;
  for (let i = 0; i < a.length; i += 4) {
    const ax = a[i],
      ay = a[i + 1],
      az = a[i + 2],
      ra = a[i + 3],
      reach = ra + rMax,
      ox = ax < x0 ? x0 - ax : ax > x1 ? ax - x1 : 0,
      oy = ay < y0 ? y0 - ay : ay > y1 ? ay - y1 : 0,
      oz = az < z0 ? z0 - az : az > z1 ? az - z1 : 0;
    if (ox * ox + oy * oy + oz * oz >= reach * reach) continue;
    for (let j = 0; j < b.length; j += 4) {
      const rb = b[j + 3],
        m = ra + rb - depth * Math.min(ra, rb);
      if (m <= 0) continue;
      const dx = ax - b[j],
        dy = ay - b[j + 1],
        dz = az - b[j + 2];
      if (dx * dx + dy * dy + dz * dz < m * m) {
        hit++;
        break;
      }
    }
  }
  return hit / (a.length / 4);
}
