import * as THREE from 'three';
import {
  ROCK_LIBRARY_VARIANTS,
  rockLibraryGeometry,
  rockLibraryHull,
  type RockLibraryFamily,
} from './shared/RockLibrary';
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

export interface RockOptions {
  /**
   * 'full' keeps the whole convex envelope as the drawn rock (the aquarium templates, whose
   * envelope is the accepted collision for the authored reef rocks); 'faceted' (default) keeps
   * only the family's facet budget of envelope points, and the collider becomes that same shape.
   */
  readonly envelope?: 'full' | 'faceted';
}

/**
 * The accepted envelope of a rock (Passes 070-024c): the convex hull every placement, collider and
 * shelter was tuned to. Pass 027B draws a designed library stone fitted to its box instead of this
 * hull; the hull remains the collider of the aquarium templates ('full').
 */
function legacyEnvelope(
  seed: number,
  family: number,
  detail: number,
  options: RockOptions,
): { box: THREE.Box3; hull?: number[] } {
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
  // The box of the convex envelope of the profiled points (unchanged since Pass 070 for families
  // 0-3) is the box of the points; Pass 024c's broad-plane subset kept the same axis extremes. Only
  // the aquarium templates ('full') need the envelope itself: it is their accepted collision.
  const box = new THREE.Box3().setFromPoints(points);
  if (options.envelope !== 'full') return { box };
  const envelope = new ConvexGeometry(points),
    hull = Array.from(envelope.getAttribute('position').array as Float32Array);
  envelope.dispose();
  return { box, hull };
}

/**
 * Pull any vertex outside the convex envelope (triangle positions) back onto it, along its ray from
 * the origin (inside every envelope): the aquarium templates' envelope is their accepted collider,
 * so the drawn stone must never stand outside it.
 */
function clipToHull(g: THREE.BufferGeometry, hull: readonly number[]): void {
  const planes: [number, number, number, number][] = [],
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    n = new THREE.Vector3();
  for (let i = 0; i + 8 < hull.length; i += 9) {
    a.fromArray(hull, i);
    b.fromArray(hull, i + 3);
    c.fromArray(hull, i + 6);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const off = n.dot(a);
    if (off < 0) planes.push([-n.x, -n.y, -n.z, -off]);
    else planes.push([n.x, n.y, n.z, off]);
  }
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      len = Math.hypot(x, y, z);
    if (len < 1e-9) continue;
    // 0.5 mm inside, room for float rounding.
    const r = hullRadius(planes, x / len, y / len, z / len) - 5e-4;
    if (len > r) p.setXYZ(i, (x / len) * r, (y / len) * r, (z / len) * r);
  }
}

/** Library family of each historical rock family (ROCK_FAMILIES order). */
const LIBRARY_FAMILY: readonly RockLibraryFamily[] = [
  'rounded',
  'layered',
  'chiselled',
  'boulder',
  'shelf',
  'pillar',
  'pebble',
];

/**
 * A small reusable rock of one family. Surface-detail seeds never consume the aquarium layout RNG.
 *
 * Pass 027B: drawn as a designed stone from the soft low-poly rock library (a variant chosen by the
 * seed; the near tier for hero rocks at detail 3, the lighter far tier of the same stone below), fitted exactly to the box of the
 * rock's accepted envelope, so every placement, footprint and height is unchanged. Normals are smooth
 * (computed after fitting, so stretching never creates harsh shading); colours are the library's
 * smooth tone field as a light multiplier under each world's tinted material. The collider is the
 * convex hull of the drawn stone ('faceted', default) or the accepted envelope ('full').
 */
export function createRockGeometry(
  seed: number,
  family: number,
  detail = 2,
  options: RockOptions = {},
): THREE.BufferGeometry {
  const envelope = legacyEnvelope(seed, family, detail, options);
  const box = envelope.box,
    variant =
      (Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0) %
      ROCK_LIBRARY_VARIANTS,
    libraryFamily = LIBRARY_FAMILY[family] ?? LIBRARY_FAMILY[3],
    tier = detail >= 3 || options.envelope === 'full' ? 1 : 0,
    stone = rockLibraryGeometry({
      family: libraryFamily,
      variant,
      detail: tier,
    });
  const from = stone.boundingBox!,
    size = box.getSize(new THREE.Vector3()),
    have = from.getSize(new THREE.Vector3()),
    fit = new THREE.Matrix4()
      .makeTranslation(
        (box.min.x + box.max.x) / 2,
        box.min.y,
        (box.min.z + box.max.z) / 2,
      )
      .multiply(
        new THREE.Matrix4().makeScale(
          size.x / have.x,
          size.y / have.y,
          size.z / have.z,
        ),
      )
      .multiply(
        new THREE.Matrix4().makeTranslation(
          -(from.min.x + from.max.x) / 2,
          -from.min.y,
          -(from.min.z + from.max.z) / 2,
        ),
      );
  stone.applyMatrix4(fit);
  if (envelope.hull) clipToHull(stone, envelope.hull);
  stone.computeVertexNormals();
  const geometry = stone.toNonIndexed();
  let hull: ArrayLike<number>;
  if (envelope.hull) hull = envelope.hull;
  else {
    // The stone's own convex hull (cached per variant), fitted the same way.
    const h = rockLibraryHull(libraryFamily, variant, tier).slice(),
      v = new THREE.Vector3();
    for (let i = 0; i < h.length; i += 3) {
      v.fromArray(h, i).applyMatrix4(fit);
      v.toArray(h, i);
    }
    hull = h;
  }
  // Plain data, so clones keep it; the collider uses it while the geometry is untransformed (see
  // rockCollider).
  geometry.userData.collisionHull = Array.from(hull);
  stone.dispose();
  geometry.computeBoundingBox();
  geometry.userData.collisionBox = geometry
    .boundingBox!.min.toArray()
    .concat(geometry.boundingBox!.max.toArray());
  geometry.computeBoundingSphere();
  geometry.userData.softRock = true;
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
