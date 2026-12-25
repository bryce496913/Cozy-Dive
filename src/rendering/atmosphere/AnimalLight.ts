import * as THREE from 'three';
import { LIGHT_BEAMS } from '../../config/lightBeams';
import { WATER_PROFILES, type WaterWorldId } from '../../config/waterProfiles';

/**
 * Astra A12: how water lights an animal, over and above its world's sky, sun and fill.
 *
 *   graze   daylight from the surface catching the edge of the back. It draws the upper outline
 *           against a wall or water of the same value; the belly keeps its own, countershaded.
 *   bounce  light scattered back up from the water and the bottom, so pale undersides stay pale
 *           rather than black.
 *   shaft   the light of a beam the animal is crossing (`config/lightBeams.ts`, where the drawn
 *           shafts are too), on its back only: against the bright beam the belly stays dark.
 *
 * The first two are for looking across the water, where a wall or open water has the animal's own
 * value. Looking down on pale sand, or up at bright ice, a dark silhouette is what reads, and what
 * is natural: there they fade out and leave the animal alone.
 *
 * Pale animals take little of any of it: they are light enough already, and more would bleach them.
 *
 * One addition to the existing animal materials: no lamp, draw, texture or pass. The uniforms are
 * shared by every world, because the animals' materials are; each world sets them as its render
 * begins (`lightAnimals`). It is added before the fog, so distance veils it like everything else.
 */
export const MAX_BEAMS = 10;
const uniforms = {
  animalGraze: { value: new THREE.Color(0, 0, 0) },
  animalBounce: { value: new THREE.Color(0, 0, 0) },
  animalShaft: { value: new THREE.Color(0, 0, 0) },
  /** Each beam: x, z, radius at the top and at the foot (radius 0: none). */
  animalBeams: {
    value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()),
  },
  /** Beams' top height, sideways lean per metre (x, z) and length. */
  animalBeamShape: { value: new THREE.Vector4(0, 0, 0, 1) },
};
export const animalLightUniforms: Readonly<typeof uniforms> = uniforms;

/** Set the light for the world about to be drawn; `dim` as its own lamps are dimmed (0..1). */
export function lightAnimals(world: WaterWorldId, dim = 1): void {
  const { graze, bounce, shaft } = WATER_PROFILES[world].animals,
    field = LIGHT_BEAMS[world];
  uniforms.animalGraze.value.set(graze.color).multiplyScalar(graze.intensity);
  uniforms.animalBounce.value
    .set(bounce.color)
    .multiplyScalar(bounce.intensity);
  uniforms.animalShaft.value.set(shaft.color).multiplyScalar(shaft.intensity);
  for (const u of [
    uniforms.animalGraze,
    uniforms.animalBounce,
    uniforms.animalShaft,
  ])
    u.value.multiplyScalar(dim);
  uniforms.animalBeamShape.value.set(
    field.top,
    field.lean[0],
    field.lean[1],
    field.length,
  );
  uniforms.animalBeams.value.forEach((v, i) => {
    const b = field.beams[i];
    if (b) v.set(b[0], b[1], b[2], b[3]);
    else v.set(0, 0, 0, 0);
  });
}

/** Vertex GLSL: sets `vAnimalLit`, how much of a beam's light reaches the vertex. */
export const BEAM_PARS = /* glsl */ `
#define ANIMAL_BEAMS ${MAX_BEAMS}
uniform vec4 animalBeams[ ANIMAL_BEAMS ];
uniform vec4 animalBeamShape;
varying float vAnimalLit;
float animalRamp( float v ) { return smoothstep( 0.0, 1.0, v ); }
`;
export const BEAM_MAIN = /* glsl */ `
{
	vec4 animalAt = vec4( transformed, 1.0 );
	#ifdef USE_INSTANCING
		animalAt = instanceMatrix * animalAt;
	#endif
	vec3 animalWorld = ( modelMatrix * animalAt ).xyz;
	float animalDepth = animalBeamShape.x - animalWorld.y;
	float animalFall = animalDepth / animalBeamShape.w;
	vAnimalLit = 0.0;
	if ( animalFall > 0.0 && animalFall < 1.0 ) {
		vec2 animalFlat = animalWorld.xz - animalBeamShape.yz * animalDepth;
		for ( int i = 0; i < ANIMAL_BEAMS; i ++ ) {
			vec4 b = animalBeams[ i ];
			if ( b.z <= 0.0 ) break;
			vAnimalLit += animalRamp( 1.0 - distance( animalFlat, b.xy ) / mix( b.z, b.w, animalFall ) );
		}
		vAnimalLit = min( vAnimalLit, 1.0 ) * animalRamp( ( 1.0 - animalFall ) * 1.6 );
	}
}
`;
const FRAGMENT_PARS = /* glsl */ `
uniform vec3 animalGraze;
uniform vec3 animalBounce;
uniform vec3 animalShaft;
varying float vAnimalLit;
`;
const FRAGMENT_MAIN = /* glsl */ `
#include <lights_fragment_end>
{
	float animalUp = inverseTransformDirection( normal, viewMatrix ).y;
	float animalBack = smoothstep( -0.15, 0.7, animalUp );
	float animalEdge = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
	float animalAcross = 1.0 - smoothstep( 0.2, 0.5, abs( inverseTransformDirection( normalize( vViewPosition ), viewMatrix ).y ) );
	float animalRoom = 1.0 - smoothstep( 0.25, 0.7, luminance( diffuseColor.rgb ) );
	animalAcross *= animalRoom;
	reflectedLight.directDiffuse += animalGraze * animalAcross * ( 0.06 + diffuseColor.rgb ) * ( animalEdge * animalEdge * animalBack );
	reflectedLight.directDiffuse += animalShaft * ( 0.05 + diffuseColor.rgb ) * ( vAnimalLit * animalBack * ( 0.3 + 0.7 * animalRoom ) );
	reflectedLight.indirectDiffuse += animalBounce * animalAcross * diffuseColor.rgb * ( ( 1.0 - 0.6 * animalBack ) * ( 1.0 - vAnimalLit ) );
}
`;
const lit = new WeakSet<THREE.Material>();
export const hasAnimalLight = (material: THREE.Material): boolean =>
  lit.has(material);

/** Give an animal's material the water's light (in place, once). */
export function addAnimalLight(material: THREE.Material): void {
  if (!(material instanceof THREE.MeshStandardMaterial) || lit.has(material))
    return;
  lit.add(material);
  const previous = material.onBeforeCompile.bind(material),
    key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${BEAM_PARS}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\n${BEAM_MAIN}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace('#include <lights_fragment_end>', FRAGMENT_MAIN);
  };
  // Without a hook of its own a material's key is that hook's source: shared by every animal.
  material.customProgramCacheKey = () => `${key()}|animal-light-v1`;
  material.needsUpdate = true;
}
/** Give every animal in a loaded model the water's light. */
export function lightAnimalModel(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material])
      addAnimalLight(m as THREE.Material);
  });
}
/** A tinted or faded copy of an animal's material (three's own `clone` drops shader hooks). */
export function cloneAnimalMaterial<T extends THREE.Material>(source: T): T {
  const copy = source.clone();
  if (lit.has(source)) addAnimalLight(copy);
  return copy;
}
