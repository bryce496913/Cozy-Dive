import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import {
  mergeVertices,
  toCreasedNormals,
} from 'three/addons/utils/BufferGeometryUtils.js';

export interface RockTemplates {
  readonly major: readonly THREE.BufferGeometry[];
  readonly pebbles: readonly THREE.BufferGeometry[];
}
/** Distance from the origin along unit `d` to the convex hull given as triangle planes. */
function hullRadius(
  planes: readonly (readonly [number, number, number, number])[],
  dx: number,
  dy: number,
  dz: number,
): number {
  let r = Infinity;
  for (const [nx, ny, nz, off] of planes) {
    const dn = nx * dx + ny * dy + nz * dz;
    if (dn > 1e-9) r = Math.min(r, off / dn);
  }
  return Number.isFinite(r) ? r : 0;
}
/**
 * V0.7 Pass 070: a finer surface on the hull, carved inward: a few fracture planes (flat broken
 * faces with crisp edges), bedding grooves for slabs, solution pits, and fine rounded wear. Returns
 * indexed-then-creased geometry with a `carve` attribute (depth carved, for colouring).
 */
/**
 * V0.7 Pass 079: optional large-scale massing for big boulders seen from afar: extra, deeper
 * fracture caps and a few clefts (great-circle grooves) that split the silhouette into
 * recognisable masses. Still carved only inward.
 */
export interface RockMassing {
  /** Extra fracture caps, and how low they may cut (fraction of the hull radius). */
  readonly cuts: number;
  readonly cutLow: number;
  /** Clefts across the rock, their depth (fraction of the hull radius) and width (radians). */
  readonly clefts: number;
  readonly cleftDepth: number;
  readonly cleftWidth: number;
}
function carvedRock(
  hullPositions: readonly number[],
  family: number,
  detail: number,
  random: () => number,
  phase: number,
  massing?: RockMassing,
): THREE.BufferGeometry {
  const planes: [number, number, number, number][] = [],
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    n = new THREE.Vector3();
  for (let i = 0; i + 8 < hullPositions.length; i += 9) {
    a.fromArray(hullPositions, i);
    b.fromArray(hullPositions, i + 3);
    c.fromArray(hullPositions, i + 6);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const off = n.dot(a);
    // Hull triangles wind outward; keep the outward-facing support plane either way.
    if (off < 0) planes.push([-n.x, -n.y, -n.z, -off]);
    else planes.push([n.x, n.y, n.z, off]);
  }
  // Fracture planes cutting caps off the rock (more for the fractured family).
  const cuts: [number, number, number, number][] = [];
  const count = family === 2 ? 5 : family === 1 ? 3 : 2;
  for (let k = 0; k < count; k++) {
    const t = random() * Math.PI * 2,
      up = random() * 1.2 - 0.3,
      cx = Math.cos(t) * Math.cos(up),
      cy = Math.sin(up),
      cz = Math.sin(t) * Math.cos(up);
    cuts.push([cx, cy, cz, 0.66 + random() * 0.14]);
  }
  const clefts: [number, number, number][] = [];
  if (massing) {
    for (let k = 0; k < massing.cuts; k++) {
      const t = random() * Math.PI * 2,
        up = random() * 1.4 - 0.4;
      cuts.push([
        Math.cos(t) * Math.cos(up),
        Math.sin(up),
        Math.sin(t) * Math.cos(up),
        massing.cutLow + random() * 0.12,
      ]);
    }
    // Cleft planes through the centre, mostly steep (joints in the bedrock run near vertical).
    for (let k = 0; k < massing.clefts; k++) {
      const t = random() * Math.PI * 2,
        tip = (random() - 0.5) * 0.6;
      clefts.push([Math.cos(t), tip, Math.sin(t)]);
    }
  }
  // Solution pits and cavities: dimples at random points on the surface.
  const pits: [number, number, number, number, number][] = [];
  const pitCount = family === 0 ? 14 : 8;
  for (let k = 0; k < pitCount; k++) {
    const t = random() * Math.PI * 2,
      u = random() * 1.6 - 0.6;
    pits.push([
      Math.cos(t) * Math.sqrt(1 - u * u),
      u,
      Math.sin(t) * Math.sqrt(1 - u * u),
      0.08 + random() * 0.16,
      0.04 + random() * 0.07,
    ]);
  }
  const level = detail <= 1 ? 3 : Math.min(4, detail + 2);
  const source = new THREE.IcosahedronGeometry(1, level);
  source.deleteAttribute('normal');
  source.deleteAttribute('uv');
  const g = mergeVertices(source, 1e-6);
  source.dispose();
  const p = g.getAttribute('position'),
    carve = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i),
      dy = p.getY(i),
      dz = p.getZ(i),
      len = Math.hypot(dx, dy, dz),
      ux = dx / len,
      uy = dy / len,
      uz = dz / len,
      hull = hullRadius(planes, ux, uy, uz);
    let r = hull;
    for (const [cx, cy, cz, h] of cuts) {
      const dn = cx * ux + cy * uy + cz * uz;
      if (dn > 1e-6) r = Math.min(r, (h * hull) / dn);
    }
    const y = uy * r;
    // Bedding: fine horizontal grooves where slab layers weather back.
    if (family === 1)
      r -= 0.028 * Math.pow(0.5 + 0.5 * Math.cos(y * 22 + phase), 10);
    for (const [kx, ky, kz] of clefts) {
      // Angle from the cleft's plane; the groove is deepest low on the rock, closing toward the top.
      const off = Math.asin(
          Math.max(
            -1,
            Math.min(1, (kx * ux + ky * uy + kz * uz) / Math.hypot(kx, ky, kz)),
          ),
        ),
        low = 1 - 0.45 * Math.max(0, uy);
      r -=
        (massing?.cleftDepth ?? 0) *
        hull *
        low *
        Math.exp(-((off / (massing?.cleftWidth ?? 1)) ** 2));
    }
    for (const [px, py, pz, w, depth] of pits) {
      const ang = Math.acos(Math.min(1, px * ux + py * uy + pz * uz));
      r -= depth * Math.exp(-((ang / w) ** 2));
    }
    // Erosion: lumpy mid-scale relief and fine rounded wear (two octaves, never outward).
    const lumps =
      0.5 +
      0.5 *
        Math.sin(ux * 5.3 + uy * 2.1 + phase) *
        Math.sin(uz * 4.7 - uy * 3.3 + phase * 1.7);
    r -=
      0.05 * lumps * lumps +
      0.014 *
        (1 +
          Math.sin(ux * 13 + phase) * Math.sin(uz * 11 - uy * 7 + phase * 0.6));
    r = Math.max(r, hull * 0.55);
    carve[i] = Math.max(0, hull - r) / Math.max(hull, 1e-6);
    p.setXYZ(i, ux * r, uy * r, uz * r);
  }
  g.setAttribute('carve', new THREE.BufferAttribute(carve, 1));
  g.computeVertexNormals();
  // Crisp where fractures fold the surface, smooth over worn rock.
  const out = toCreasedNormals(g, Math.PI / 4);
  g.dispose();
  return withHullBounds(out, hullPositions);
}
/**
 * Callers fit each rock to its bounding box, so the rendered bounds must be exactly the hull's or a
 * carved (slightly smaller) surface would be scaled up, and its collider with it. Append the hull's
 * six extreme points as zero-area triangles: invisible, inside the hull, and they pin the bounds.
 */
function withHullBounds(
  g: THREE.BufferGeometry,
  hullPositions: readonly number[],
): THREE.BufferGeometry {
  const extremes: number[] = [];
  for (let axis = 0; axis < 3; axis++) {
    let lo = 0,
      hi = 0;
    for (let i = 0; i < hullPositions.length; i += 3) {
      if (hullPositions[i + axis] < hullPositions[lo + axis]) lo = i;
      if (hullPositions[i + axis] > hullPositions[hi + axis]) hi = i;
    }
    for (const at of [lo, hi])
      for (let k = 0; k < 3; k++)
        extremes.push(
          hullPositions[at],
          hullPositions[at + 1],
          hullPositions[at + 2],
        );
  }
  const extra = extremes.length / 3,
    out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'carve'] as const) {
    const src = g.getAttribute(name),
      size = src.itemSize,
      data = new Float32Array((src.count + extra) * size);
    data.set(src.array as Float32Array);
    for (let v = 0; v < extra; v++) {
      const x = extremes[v * 3],
        y = extremes[v * 3 + 1],
        z = extremes[v * 3 + 2],
        l = Math.hypot(x, y, z) || 1,
        o = (src.count + v) * size;
      if (name === 'position') data.set([x, y, z], o);
      else if (name === 'normal') data.set([x / l, y / l, z / l], o);
      else data[o] = 0;
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  g.dispose();
  return out;
}
/**
 * V0.7 Pass 079: carve the given convex hull (its triangle positions) with the Pass 070 surface,
 * plus optional massing. Returns geometry inside the hull with the hull's exact bounds and a
 * `carve` attribute (0 on the envelope, larger where carved), for callers to colour.
 */
export function carveConvexHull(
  hullPositions: readonly number[],
  family: number,
  detail: number,
  seed: number,
  massing?: RockMassing,
): THREE.BufferGeometry {
  let state = seed >>> 0;
  const random = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return carvedRock(
    hullPositions,
    family,
    detail,
    random,
    random() * Math.PI * 2,
    massing,
  );
}
/**
 * Pass 024c: the shared low-poly rock language. Every code-built rock is one of these deliberately
 * shaped families (the brief's rounded, layered, fractured, shelf, tall and pebble forms), drawn as
 * broad flat planes. Families 0-3 keep their historical envelopes (so every existing placement,
 * collider and shelter is unchanged); 4-6 are new profiles.
 */
export const ROCK_FAMILIES = [
  'Rounded weathered stone',
  'Broad layered rock',
  'Angular fractured rock',
  'Weathered boulder',
  'Flat shelf rock',
  'Tall irregular formation',
  'Pebble',
] as const;
/** Facet budget (hull points kept) per family: fewer points, broader planes. */
const FAMILY_POINTS = [26, 22, 14, 24, 16, 18, 11];

/** Profile of each family, applied to the unit icosphere before the hull is taken. */
function shapeProfile(
  p: THREE.Vector3,
  raw: THREE.Vector3,
  family: number,
  phase: number,
  tilt: number,
): void {
  // The historical families read the unit icosphere's coordinates (before the surface waves).
  const { x, y } = raw;
  if (family === 1) {
    p.y *= 0.75;
    p.x += p.y * tilt;
    p.z *= 0.95;
  } else if (family === 2) {
    p.x *= 0.9 + 0.07 * Math.sin(y * 3 + phase);
    p.y += x * 0.09;
    p.z *= 0.92;
  } else if (family === 4) {
    // Flat shelf: a broad slab, slightly dipping.
    p.y = p.y * 0.4 + p.x * tilt * 0.15;
    p.z *= 0.85;
  } else if (family === 5) {
    // Tall irregular formation: narrow, leaning a little, wider at the foot.
    const foot = 0.62 - 0.12 * y;
    p.x = p.x * foot + y * tilt * 0.2;
    p.z *= foot * 0.9;
  } else if (family === 6) {
    p.y *= 0.7;
    p.z *= 0.85;
  }
}

/** Farthest-point subset of the hull vertices, seeded by the six axis extremes (keeps the bounds). */
function broadPlanes(points: readonly THREE.Vector3[], count: number) {
  const unique: THREE.Vector3[] = [];
  for (const p of points)
    if (!unique.some((q) => q.distanceToSquared(p) < 1e-12)) unique.push(p);
  if (unique.length <= count) return unique;
  const chosen = new Set<number>();
  for (const axis of ['x', 'y', 'z'] as const) {
    let lo = 0,
      hi = 0;
    unique.forEach((p, i) => {
      if (p[axis] < unique[lo][axis]) lo = i;
      if (p[axis] > unique[hi][axis]) hi = i;
    });
    chosen.add(lo).add(hi);
  }
  const gap = unique.map(() => Infinity);
  const update = (k: number) =>
    unique.forEach((p, i) => {
      gap[i] = Math.min(gap[i], p.distanceToSquared(unique[k]));
    });
  chosen.forEach(update);
  while (chosen.size < count) {
    let best = -1;
    gap.forEach((d, i) => {
      if (!chosen.has(i) && (best < 0 || d > gap[best])) best = i;
    });
    chosen.add(best);
    update(best);
  }
  return [...chosen].sort((a, b) => a - b).map((i) => unique[i]);
}

/** Tonal facet colour (a light multiplier; each world's rock material carries its hue). */
function facetTone(
  family: number,
  cx: number,
  cy: number,
  cz: number,
  ny: number,
  phase: number,
): number {
  const strata =
    family === 1 || family === 4
      ? Math.sin(cy * 9 + phase) > 0
        ? 0.04
        : -0.04
      : 0;
  const patch = Math.sin(cx * 2.3 + cz * 1.7 + phase) > 0.35 ? 0.03 : 0;
  if (ny > 0.55) return 0.96 + patch; // lit tops
  if (ny < -0.35) return 0.66; // shadowed undersides
  return (ny > 0 ? 0.86 : 0.78) + strata + patch * 0.5;
}

export interface RockOptions {
  /**
   * 'full' keeps the whole convex envelope as the drawn rock (the aquarium templates, whose
   * envelope is the accepted collision for the authored reef rocks); 'faceted' (default) keeps
   * only the family's facet budget of envelope points, and the collider becomes that same shape.
   */
  readonly envelope?: 'full' | 'faceted';
}

/** A small reusable rock of one family. Surface-detail seeds never consume the aquarium layout RNG. */
export function createRockGeometry(
  seed: number,
  family: number,
  detail = 2,
  options: RockOptions = {},
): THREE.BufferGeometry {
  let state = seed >>> 0;
  const random = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const phase = random() * Math.PI * 2,
    tilt = random() * 0.8 - 0.4;
  const source = new THREE.IcosahedronGeometry(1, detail),
    attribute = source.getAttribute('position');
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < attribute.count; i++) {
    const x = attribute.getX(i),
      y = attribute.getY(i),
      z = attribute.getZ(i);
    const wave =
      Math.sin(x * 3.1 + y * 1.7 + phase) *
      Math.cos(z * 2.7 - y * 1.5 + phase * 0.7);
    const layers = Math.sin(y * 7 + x * 2 + phase) * 0.025;
    const radius = 0.91 + wave * 0.07 + layers;
    const p = new THREE.Vector3(x * radius, y * radius, z * radius);
    shapeProfile(p, new THREE.Vector3(x, y, z), family, phase, tilt);
    // Keep all templates inside the original unit-rock envelope, preserving the open channel.
    if (p.length() > 1) p.normalize();
    points.push(p);
  }
  source.dispose();
  // The convex envelope of the profiled points (unchanged since Pass 070 for families 0-3).
  const envelope = new ConvexGeometry(points);
  const ep = envelope.getAttribute('position'),
    envelopePoints: THREE.Vector3[] = [];
  for (let i = 0; i < ep.count; i++)
    envelopePoints.push(new THREE.Vector3().fromBufferAttribute(ep, i));
  const budget = Math.max(
    8,
    Math.round(
      (FAMILY_POINTS[family] ?? FAMILY_POINTS[3]) * (detail >= 2 ? 1 : 0.7),
    ),
  );
  // Flat facets: the envelope itself, or the hull of the kept points (inside the envelope, with its
  // exact bounds).
  let hull: THREE.BufferGeometry = envelope;
  if (options.envelope !== 'full') {
    hull = new ConvexGeometry(broadPlanes(envelopePoints, budget));
    envelope.dispose();
  }
  const geometry = hull.index ? hull.toNonIndexed() : hull;
  if (geometry !== hull) hull.dispose();
  geometry.computeVertexNormals();
  const positions = geometry.getAttribute('position'),
    normals = geometry.getAttribute('normal'),
    colors = new Float32Array(positions.count * 3);
  for (let t = 0; t < positions.count; t += 3) {
    let cx = 0,
      cy = 0,
      cz = 0;
    for (let j = 0; j < 3; j++) {
      cx += positions.getX(t + j) / 3;
      cy += positions.getY(t + j) / 3;
      cz += positions.getZ(t + j) / 3;
    }
    const light = facetTone(family, cx, cy, cz, normals.getY(t), phase);
    for (let j = 0; j < 3; j++)
      colors.set(
        [
          light * (1 + 0.03 * Math.sin(phase)),
          light,
          light * (0.97 + 0.025 * Math.cos(phase)),
        ],
        (t + j) * 3,
      );
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // The drawn rock is its own collider: visual and collision agree exactly. Plain data, so clones
  // keep it; the collider uses it while the geometry is untransformed (see rockCollider).
  geometry.userData.collisionHull = Array.from(positions.array as Float32Array);
  geometry.computeBoundingBox();
  geometry.userData.collisionBox = geometry
    .boundingBox!.min.toArray()
    .concat(geometry.boundingBox!.max.toArray());
  geometry.computeBoundingSphere();
  geometry.userData.faceted = true;
  geometry.name = ROCK_FAMILIES[family] ?? ROCK_FAMILIES[3];
  return geometry;
}
export function createRockTemplates(seed = 94721): RockTemplates {
  return {
    major: Array.from({ length: 6 }, (_, i) =>
      // The full envelope: it is the accepted collision of the authored tank rocks.
      createRockGeometry(seed + i * 193, Math.floor(i / 2), 2, {
        envelope: 'full',
      }),
    ),
    pebbles: Array.from({ length: 3 }, (_, i) =>
      createRockGeometry(seed + 1709 + i * 127, i, 1, { envelope: 'full' }),
    ),
  };
}

/**
 * v0.6 Pass 046 review: a copy of a rock shape, generating each (seed, family, detail) only once. Each
 * rock takes 1–2 ms to generate; an area's builds reuse a small set of shapes (varied by scale and
 * turn), so building a world no longer stalls a frame for hundreds of milliseconds. The cache
 * holds plain CPU-side geometry (never uploaded); callers own and dispose their copies.
 */
const shapes = new Map<string, THREE.BufferGeometry>();
export function rockShape(
  seed: number,
  family: number,
  detail = 2,
): THREE.BufferGeometry {
  const key = `${seed}/${family}/${detail}/faceted`;
  let shape = shapes.get(key);
  if (!shape) {
    shape = createRockGeometry(seed, family, detail);
    shapes.set(key, shape);
  }
  return shape.clone();
}
