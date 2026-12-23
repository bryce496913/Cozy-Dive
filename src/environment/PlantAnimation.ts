import type { Vec3 } from '../config/world';
import { CURRENT_GLSL, currentAt } from './shared/UnderwaterCurrent';
/**
 * A09: each plant's own ripple on top of the shared current: its reach along x and z, and how far
 * from the eye it eases away (m). Beyond that only the current moves a plant, and the shader skips
 * the ripple's work; it is under a pixel there.
 */
export const PLANT_RIPPLE = { x: 0.22, z: 0.18, fade: [14, 22] } as const;
/** Reference current/bending functions match the material's small vertex hook. Outputs are reused. */
export const sampleCurrent = currentAt;
function ripple(
  time: number,
  x: number,
  z: number,
  phase: number,
  frequency: number,
  out: Vec3,
): Vec3 {
  const at = phase + x * 1.7 + z * 2.1;
  out.x += Math.sin(time * frequency + at) * PLANT_RIPPLE.x;
  out.z += Math.cos(time * frequency * 0.83 + at) * PLANT_RIPPLE.z;
  return out;
}
export function samplePlantBend(
  time: number,
  x: number,
  z: number,
  phase: number,
  frequency: number,
  flex: number,
  out: Vec3,
): Vec3 {
  ripple(time, x, z, phase, frequency, currentAt(time, x, z, out));
  out.x = flex ? out.x * flex : 0;
  out.z = flex ? out.z * flex : 0;
  return out;
}
export class PlantClock {
  time = 0;
  rate = 1;
  update(dt: number, active: boolean, reducedMotion: boolean): void {
    if (!active || !Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, 0.1);
    const target = reducedMotion ? 0 : 1,
      decay = Math.exp(-3 * dt);
    // Integrate the rate ramp analytically: toggles stop/start motion without resetting its pose.
    this.time += target * dt + ((this.rate - target) * (1 - decay)) / 3;
    this.rate = target + (this.rate - target) * decay;
    if (reducedMotion && this.rate < 1e-6) this.rate = 0;
  }
}
/**
 * Pass 027D: a faithful CPU reference of `plantFlow()` below (same terms, same lag, seen close), for
 * validating that attachment motion envelopes cover the deformation the shader really draws. A
 * vertex moves `plantFlow() × plantMotion.x` (flex = h² × sway) in the instance's local x/z.
 */
export function plantFlowAt(
  time: number,
  h: number,
  phase: number,
  frequency: number,
  originX: number,
  originZ: number,
  vector?: Vec3,
): number {
  const flow = ripple(
    time - h * 1.4,
    originX,
    originZ,
    phase,
    frequency,
    currentAt(time - h * 1.4, originX, originZ, vector ?? scratch),
  );
  return Math.hypot(flow.x, flow.z);
}
const scratch: Vec3 = { x: 0, y: 0, z: 0 };

export const PLANT_VERTEX_GLSL = `
${CURRENT_GLSL}
uniform float plantTime;
attribute vec4 plantMotion;
vec2 plantFlow() {
 vec3 origin=instanceMatrix[3].xyz;
 // V0.7 Pass 071: normalised height along the plant, recovered from the motion contract
 // (flex = h^2 sway, tilt = 2 h sway). Higher parts follow the current a moment later, so stems
 // and blades bend through the water with continuous curvature instead of tipping as one piece.
 float h=plantMotion.z>1e-5?2.*plantMotion.x/plantMotion.z:0.;
 float t=plantTime-h*1.4;
 // A09: the shared current, whose slow swells replace each plant's own gust.
 vec2 flow=cozyCurrent(t,origin.xz);
 float away=distance(cameraPosition,(modelMatrix*vec4(origin,1.)).xyz);
 if(away<${PLANT_RIPPLE.fade[1].toFixed(1)}){
  float at=plantMotion.y+origin.x*1.7+origin.z*2.1;
  flow+=(1.-smoothstep(${PLANT_RIPPLE.fade[0].toFixed(1)},${PLANT_RIPPLE.fade[1].toFixed(1)},away))
   *vec2(sin(t*plantMotion.w+at)*${PLANT_RIPPLE.x},cos(t*plantMotion.w*.83+at)*${PLANT_RIPPLE.z});
 }
 vec3 ax=normalize(instanceMatrix[0].xyz),az=normalize(instanceMatrix[2].xyz);
 return vec2(dot(vec3(flow.x,0.,flow.y),ax),dot(vec3(flow.x,0.,flow.y),az));
}
`;
