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
export const SAND_TONE = 0xb8aa8a;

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

/** Make a terrain material faceted: flat shading, no photographic maps. */
export function facetMaterial<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.map = null;
  m.normalMap = null;
  m.roughnessMap = null;
  // Pass 028: every photographic slot (the sand still carried its metalness map).
  m.metalnessMap = null;
  m.aoMap = null;
  m.flatShading = true;
  m.needsUpdate = true;
  return m;
}
