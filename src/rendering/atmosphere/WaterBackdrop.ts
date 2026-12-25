import * as THREE from 'three';
import { WATER_PROFILES, type WaterWorldId } from '../../config/waterProfiles';
import { DEEP_FOG, lookThroughWater } from '../deepFog';

/**
 * Astra A12B: the open water behind everything. It paints `waterToward` (see `deepFog.ts`), the same
 * colour the fog fades to, on a shell round the eye at the far plane: brighter overhead, darker
 * below, black where the view falls away past the reef's edge. Drawn after the solid scenery, so
 * only water that shows costs anything. One draw; owns its resources.
 */
const BACKDROP = {
  radius: 140,
  /** How far along the view the deep-water darkening is taken from (m). */
  reach: 40,
} as const;
const VERTEX = /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vToward;
void main() {
  vToward = position;
  vec4 mvPosition = viewMatrix * vec4( position + cameraPosition, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  gl_Position.z = gl_Position.w; // on the far plane
  #include <fog_vertex>
}`;
// Smooth, dark gradients show steps in eight bits: a fixed half-step of noise hides them.
const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vToward;
void main() {
  #ifdef USE_FOG
    float slope = normalize( vToward ).y;
    float deep = waterDepth( cameraPosition.y + slope * ${BACKDROP.reach.toFixed(1)} );
    vec3 water = waterToward( slope ) * ( 1.0 - ${(1 - DEEP_FOG.darkest).toFixed(4)} * deep );
    gl_FragColor = vec4( water + ( rand( gl_FragCoord.xy ) - 0.5 ) / 255.0, 1.0 );
  #else
    discard;
  #endif
}`;

export class WaterBackdrop {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly level = new THREE.Color();
  private readonly up = new THREE.Color();
  private readonly down = new THREE.Color();
  private disposed = false;
  constructor(world: WaterWorldId, name = `Open water: ${world}`) {
    const p = WATER_PROFILES[world];
    this.level.setHex(p.water);
    this.up.setHex(p.open?.overhead ?? p.water);
    this.down.setHex(p.open?.below ?? p.water);
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BACKDROP.radius, 24, 12),
      new THREE.ShaderMaterial({
        name,
        uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: true,
      }),
    );
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  /** Give the fog and this backdrop this world's water, as its frame begins. */
  look(): void {
    lookThroughWater(this.level, this.up, this.down);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
