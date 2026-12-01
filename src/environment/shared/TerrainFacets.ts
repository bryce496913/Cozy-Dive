import * as THREE from 'three';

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
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    v = new THREE.Vector3();
  for (let t = 0; t + 2 < p.count; t += 3) {
    a.fromBufferAttribute(p, t);
    b.fromBufferAttribute(p, t + 1).sub(a);
    c.fromBufferAttribute(p, t + 2).sub(a);
    b.cross(c).normalize();
    for (let j = 0; j < 3; j++) {
      v.fromBufferAttribute(n, t + j)
        .multiplyScalar(1 - amount)
        .addScaledVector(b, amount)
        .normalize();
      n.setXYZ(t + j, v.x, v.y, v.z);
    }
  }
  n.needsUpdate = true;
}

/**
 * Area-weighted smooth normals shared by every vertex at the same position (to 0.1 mm), so seams
 * between separately built pieces of one surface shade as one. Indexed or not.
 */
export function smoothNormals(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position'),
    index = g.index,
    n = p.count,
    weld = new Int32Array(n),
    ids = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
    let id = ids.get(k);
    if (id === undefined) {
      id = ids.size;
      ids.set(k, id);
    }
    weld[i] = id;
  }
  const sums = new Float64Array(ids.size * 3),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    count = index ? index.count : n,
    at = (k: number) => (index ? index.getX(k) : k);
  for (let t = 0; t + 2 < count; t += 3) {
    const i0 = at(t),
      i1 = at(t + 1),
      i2 = at(t + 2);
    a.fromBufferAttribute(p, i0);
    b.fromBufferAttribute(p, i1).sub(a);
    c.fromBufferAttribute(p, i2).sub(a);
    b.cross(c);
    for (const i of [i0, i1, i2]) {
      const w = weld[i] * 3;
      sums[w] += b.x;
      sums[w + 1] += b.y;
      sums[w + 2] += b.z;
    }
  }
  const normals = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const w = weld[i] * 3,
      x = sums[w],
      y = sums[w + 1],
      z = sums[w + 2],
      l = Math.hypot(x, y, z) || 1;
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
