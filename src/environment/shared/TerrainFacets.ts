import * as THREE from 'three';
import { numbersOf } from './rawAttributes';

/**
 * Pass 024b: faceted low-poly terrain. The code-generated seabeds, walls, tunnels and ice keep
 * their shapes (and so every collider, anchor and passage), but are drawn as flat facets in clean
 * colour blocks: each triangle takes its own vertex colours' mean, stepped to a small palette, so
 * the ground reads as deliberate planes instead of smooth gradients.
 */
/**
 * Colour steps for blocked terrain; 0 keeps each facet's own mean colour. Pass 024c: stepping a
 * smooth gradient across a regular grid drew sawtooth bands (the wreck's scour, the cave's light
 * pool), so terrain keeps its facets' means; the broad planes and lighting carry the style.
 */
export const TERRAIN_COLOUR_STEPS = 0;
/** Warm sand tone for sand that used to take its colour from a photographic map. */
export const SAND_TONE = 0xe6dfcc;

/** Flat-faceted, colour-blocked copy of a terrain geometry. Disposes the source. */
export function facetTerrain(
  source: THREE.BufferGeometry,
  steps = TERRAIN_COLOUR_STEPS,
): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source;
  if (g !== source) {
    g.name = source.name;
    source.dispose();
  }
  const colour = g.getAttribute('color');
  if (colour) {
    const n = colour.count,
      size = colour.itemSize,
      blocked = new Float32Array(n * size);
    for (let t = 0; t + 2 < n; t += 3)
      for (let k = 0; k < size; k++) {
        const mean =
          (colour.getComponent(t, k) +
            colour.getComponent(t + 1, k) +
            colour.getComponent(t + 2, k)) /
          3;
        const v = k < 3 && steps > 0 ? Math.round(mean * steps) / steps : mean;
        for (let j = 0; j < 3; j++) blocked[(t + j) * size + k] = v;
      }
    g.setAttribute('color', new THREE.BufferAttribute(blocked, size));
  }
  g.computeVertexNormals();
  g.userData.faceted = true;
  return g;
}

/**
 * Pass 027B: soft low-poly terrain and rock. Large natural surfaces keep their low-poly
 * construction (the same vertices, so every collider, anchor and passage is unchanged) and their
 * smooth vertex colours (no per-triangle colour blocks), with smooth normals welded across every
 * coincident position, so lighting reveals broad landforms instead of each triangle. Non-indexed
 * output (as before), disposing the source.
 */
export function softTerrain(
  source: THREE.BufferGeometry,
  facet = TERRAIN_FACET_HINT,
): THREE.BufferGeometry {
  // Weld on the indexed source (far fewer vertices), then expand: normals ride along.
  smoothNormals(source);
  const g = source.index ? source.toNonIndexed() : source;
  if (g !== source) {
    g.name = source.name;
    source.dispose();
  }
  if (facet > 0) facetHint(g, facet);
  g.userData.faceted = false;
  g.userData.softTerrain = true;
  return g;
}

/**
 * How much of each triangle's own normal soft terrain keeps (0 fully smooth, 1 flat facets): a
 * hint of the low-poly planes, so large walls and seabeds keep a broad polygonal character
 * without every triangle's outline (Pass 027B).
 */
export const TERRAIN_FACET_HINT = 0.25;

/** Blend each vertex normal of non-indexed geometry toward its triangle's face normal. */
function facetHint(g: THREE.BufferGeometry, amount: number): void {
  const p = numbersOf(g.getAttribute('position')),
    n = g.getAttribute('normal') as THREE.BufferAttribute,
    to = n.array,
    keep = 1 - amount;
  for (let t = 0; t + 8 < p.length; t += 9) {
    const ux = p[t + 3] - p[t],
      uy = p[t + 4] - p[t + 1],
      uz = p[t + 5] - p[t + 2],
      wx = p[t + 6] - p[t],
      wy = p[t + 7] - p[t + 1],
      wz = p[t + 8] - p[t + 2],
      fx = uy * wz - uz * wy,
      fy = uz * wx - ux * wz,
      fz = ux * wy - uy * wx,
      own = amount / (Math.sqrt(fx * fx + fy * fy + fz * fz) || 1);
    for (let i = t; i < t + 9; i += 3) {
      const x = to[i] * keep + fx * own,
        y = to[i + 1] * keep + fy * own,
        z = to[i + 2] * keep + fz * own,
        l = Math.sqrt(x * x + y * y + z * z) || 1;
      to[i] = x / l;
      to[i + 1] = y / l;
      to[i + 2] = z / l;
    }
  }
  n.needsUpdate = true;
}

/**
 * Area-weighted smooth normals shared by every vertex at the same position (to 0.1 mm), so seams
 * between separately built pieces of one surface shade as one. Indexed or not.
 */
export function smoothNormals(g: THREE.BufferGeometry): void {
  const position = g.getAttribute('position'),
    p = numbersOf(position),
    index = g.index?.array,
    n = position.count,
    weld = new Int32Array(n);
  // One id a place: a table open at the next free slot (0: empty), told apart by the places
  // themselves.
  let size = 1024;
  while (size < n * 2) size *= 2;
  const table = new Int32Array(size),
    places = new Float64Array(n * 3);
  let ids = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.round(p[i * 3] * 1e4),
      y = Math.round(p[i * 3 + 1] * 1e4),
      z = Math.round(p[i * 3 + 2] * 1e4);
    let slot =
      Math.imul(
        Math.imul(x, 73856093) ^
          Math.imul(y, 19349663) ^
          Math.imul(z, 83492791),
        0x9e3779b1,
      ) >>> 8;
    for (; ; slot++) {
      slot &= size - 1;
      const at = (table[slot] - 1) * 3;
      if (at < 0) {
        places[ids * 3] = x;
        places[ids * 3 + 1] = y;
        places[ids * 3 + 2] = z;
        weld[i] = ids++;
        table[slot] = ids;
        break;
      }
      if (places[at] === x && places[at + 1] === y && places[at + 2] === z) {
        weld[i] = at / 3;
        break;
      }
    }
  }
  const sums = new Float64Array(ids * 3),
    count = index ? index.length : n;
  for (let t = 0; t + 2 < count; t += 3) {
    const i0 = index ? index[t] : t,
      i1 = index ? index[t + 1] : t + 1,
      i2 = index ? index[t + 2] : t + 2,
      a = i0 * 3,
      b = i1 * 3,
      c = i2 * 3,
      ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      wx = p[c] - p[a],
      wy = p[c + 1] - p[a + 1],
      wz = p[c + 2] - p[a + 2],
      x = uy * wz - uz * wy,
      y = uz * wx - ux * wz,
      z = ux * wy - uy * wx;
    for (let k = 0; k < 3; k++) {
      const w = weld[k === 0 ? i0 : k === 1 ? i1 : i2] * 3;
      sums[w] += x;
      sums[w + 1] += y;
      sums[w + 2] += z;
    }
  }
  const normals = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const w = weld[i] * 3,
      x = sums[w],
      y = sums[w + 1],
      z = sums[w + 2],
      l = Math.sqrt(x * x + y * y + z * z) || 1;
    normals[i * 3] = x / l;
    normals[i * 3 + 1] = y / l;
    normals[i * 3 + 2] = z / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
}

/**
 * Pass 027B: the surface treatment for a world mesh. Natural stone, sand and sediment are soft
 * (softTerrain); materials marked `userData.hardFacets` (ice, which keeps its own crisp faceted
 * identity) keep the Pass 024b colour-blocked facets.
 */
export function terrainSurface(
  g: THREE.BufferGeometry,
  material: THREE.Material,
): THREE.BufferGeometry {
  if (!facetsSurface(material)) return g;
  return material.userData.hardFacets ? facetTerrain(g) : softTerrain(g);
}

/**
 * Whether a mesh of this material is a solid lit surface to facet. Light shafts, pools, skylights
 * and other transparent or unlit glows keep their smooth gradients.
 */
export function facetsSurface(material: THREE.Material): boolean {
  return (
    material instanceof THREE.MeshStandardMaterial &&
    !material.transparent &&
    material.blending === THREE.NormalBlending
  );
}

/**
 * Make a terrain material map-free (Pass 024b). Pass 027B: smoothly shaded (the geometry's normals
 * carry the low-poly planes); `hard` keeps flat shading for deliberately crisp surfaces.
 */
export function facetMaterial<T extends THREE.MeshStandardMaterial>(
  m: T,
  hard = false,
): T {
  m.map = null;
  m.normalMap = null;
  m.roughnessMap = null;
  // Pass 028: every photographic slot (the sand still carried its metalness map).
  m.metalnessMap = null;
  m.aoMap = null;
  m.flatShading = hard;
  m.needsUpdate = true;
  return m;
}
