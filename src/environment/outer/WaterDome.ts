import * as THREE from 'three';
import { WATER_PROFILES } from '../../config/waterProfiles';
import { WaterBackdrop } from '../../rendering/atmosphere/WaterBackdrop';
import { lookThroughWater } from '../../rendering/deepFog';

const OPEN = WATER_PROFILES.outer.open!;
/**
 * v0.4 Pass 026: the blue. Open water fades with distance, and darker with depth: lighter towards
 * the surface far above, deep blue at the horizon, near-black below. Astra A12B: the shared
 * backdrop paints that gradient behind everything and the fog fades to the same colour every way, so reef, wall and creatures sink seamlessly into the same blue. Both
 * darken as the swimmer goes deeper. Owns its backdrop.
 */
export const WATER_LIGHT = {
  /** Horizon (and fog) colour at the reef top, and at the bottom of the reach down the wall. */
  shallow: 0x12445f,
  deep: 0x041624,
  /** Depths (m) over which the horizon darkens from shallow to deep. */
  from: 4,
  to: -14,
  /** Towards the surface; straight down over the reef; and straight down at the deepest. */
  surface: OPEN.overhead,
  below: OPEN.below,
  abyss: 0x01070d,
  /** At the deepest, light is this much dimmer and fog this much denser (fractions). */
  dimming: 0.7,
  thickening: 0.8,
  /** The blue's brightness while the reef beyond the tunnel is still loading. */
  unlit: 0.12,
} as const;

const smooth = (t: number): number => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** How deep the eye is, 0 at the reef top to 1 at the bottom of the reach down the wall. */
export function depthShade(y: number): number {
  return smooth((WATER_LIGHT.from - y) / (WATER_LIGHT.from - WATER_LIGHT.to));
}
/** The horizon colour at height `y` (pure; written into `out`). */
export function horizonColour(y: number, out: THREE.Color): THREE.Color {
  const t = depthShade(y);
  return out
    .setHex(WATER_LIGHT.shallow)
    .lerp(new THREE.Color(WATER_LIGHT.deep), t);
}

export class WaterDome {
  private readonly backdrop = new WaterBackdrop('outer', 'Outer water dome');
  readonly mesh = this.backdrop.mesh;
  /** The current horizon colour; the scene's fog and background follow it. */
  readonly horizon = new THREE.Color(WATER_LIGHT.shallow);
  /** How deep the eye is (see `depthShade`); light dims and fog thickens with it. */
  shade = 0;
  private readonly deepColour = new THREE.Color(WATER_LIGHT.deep);
  private readonly abyss = new THREE.Color(WATER_LIGHT.abyss);
  private readonly surface = new THREE.Color();
  private readonly below = new THREE.Color();
  /**
   * Set the water for the eye's depth. `light` (0..1) scales the whole blue: Pass 026 keeps it
   * nearly dark beyond the tunnel until the reef is ready.
   */
  update(eye: THREE.Vector3, light = 1): void {
    this.shade = depthShade(eye.y);
    const k = WATER_LIGHT.unlit + (1 - WATER_LIGHT.unlit) * light;
    this.horizon
      .setHex(WATER_LIGHT.shallow)
      .lerp(this.deepColour, this.shade)
      .multiplyScalar(k);
    this.surface.setHex(WATER_LIGHT.surface).multiplyScalar(k);
    this.below
      .setHex(WATER_LIGHT.below)
      .lerp(this.abyss, this.shade)
      .multiplyScalar(k);
    lookThroughWater(this.horizon, this.surface, this.below);
  }
  dispose(): void {
    this.backdrop.dispose();
  }
}
