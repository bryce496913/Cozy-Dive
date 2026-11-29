import * as THREE from 'three';

/**
 * Pass 024: the shared faceted rock surface. The rock formations are re-authored in Blender
 * (tools/art/lowpoly/rocks/) as flat facets coloured in clean blocks: sunlit tops of algae or silt,
 * the stone's two tones on the sides, shadowed undersides and clustered coralline patches. This
 * surface shows exactly those colours: flat facets, matte, no photographic maps. Caller-owned.
 */
export function rockMaterial(tint = 0xffffff): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: tint,
    vertexColors: true,
    // Pass 027B: smooth shading; the soft rock library's planes carry the low-poly character.
    roughness: 0.92,
    metalness: 0,
  });
  material.name = 'Pass024_rock';
  return material;
}
