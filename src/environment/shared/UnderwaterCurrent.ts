import type { Vec3 } from '../../config/world';

/**
 * A09: the one current every plant answers to. It sets broadly one way (`heading`), its strength
 * swells and eases over minutes, and each surge travels downstream, so neighbours bend a moment
 * apart and a whole field never moves in step. Written once for the shaders (`CURRENT_GLSL`) and
 * once for the CPU (`currentAt`), from the same numbers.
 *
 * How a plant answers belongs to the plant: how far it bends, how long its tips lag, its own ripple.
 */
export const CURRENT = {
  /** Heading (radians about +y, as an instance's yaw: a plant at this yaw has +x downstream). */
  heading: 0.6,
  /** Strength: its mean, then two slow swells: amount, rate (rad/s), and phase per metre along/across. */
  mean: 0.66,
  swell: [0.22, 0.061, -0.05, 0.03],
  drift: [0.12, 0.037, 0, 0.07],
  /** The surge down the current: steady share, moving share, rate, and phase per metre. */
  surge: [0.42, 0.58, 0.36, -0.17, 0.1],
  /** The slower wander across it: share, rate, and phase per metre. */
  wander: [0.34, 0.23, 0.07, -0.09],
} as const;
const COS = Math.cos(CURRENT.heading),
  SIN = -Math.sin(CURRENT.heading);
/** The current never exceeds this (unit flow): along at most 1, across at most `wander`. */
export const CURRENT_PEAK = Math.hypot(1, CURRENT.wander[0]);

/** How strongly the current runs at a place (0.32 to 1), changing gradually. */
export function currentStrength(time: number, x: number, z: number): number {
  const along = x * COS + z * SIN,
    across = z * COS - x * SIN,
    [sa, sr, sx, sz] = CURRENT.swell,
    [da, dr, dx, dz] = CURRENT.drift;
  return (
    CURRENT.mean +
    sa * Math.sin(time * sr + along * sx + across * sz) +
    da * Math.sin(time * dr + along * dx + across * dz + 1.7)
  );
}
/** The current at a place, in world x/z (y is always 0). `out` is reused. */
export function currentAt(time: number, x: number, z: number, out: Vec3): Vec3 {
  const along = x * COS + z * SIN,
    across = z * COS - x * SIN,
    strength = currentStrength(time, x, z),
    [steady, moving, ur, ux, uz] = CURRENT.surge,
    [wa, wr, wx, wz] = CURRENT.wander,
    down =
      strength *
      (steady + moving * Math.sin(time * ur + along * ux + across * uz)),
    side = strength * wa * Math.sin(time * wr + along * wx + across * wz + 0.8);
  out.x = down * COS - side * SIN;
  out.y = 0;
  out.z = down * SIN + side * COS;
  return out;
}

const n = (value: number) => value.toFixed(6);
/** `vec2 cozyCurrent(float time, vec2 at)`: `currentAt` for vertex shaders. */
export const CURRENT_GLSL = /* glsl */ `
vec2 cozyCurrent(float time, vec2 at) {
  const vec2 heading = vec2(${n(COS)}, ${n(SIN)});
  float along = dot(at, heading), across = at.y * heading.x - at.x * heading.y;
  float strength = ${n(CURRENT.mean)}
    + ${n(CURRENT.swell[0])} * sin(time * ${n(CURRENT.swell[1])} + along * ${n(CURRENT.swell[2])} + across * ${n(CURRENT.swell[3])})
    + ${n(CURRENT.drift[0])} * sin(time * ${n(CURRENT.drift[1])} + along * ${n(CURRENT.drift[2])} + across * ${n(CURRENT.drift[3])} + 1.7);
  float down = strength * (${n(CURRENT.surge[0])} + ${n(CURRENT.surge[1])}
    * sin(time * ${n(CURRENT.surge[2])} + along * ${n(CURRENT.surge[3])} + across * ${n(CURRENT.surge[4])}));
  float side = strength * ${n(CURRENT.wander[0])}
    * sin(time * ${n(CURRENT.wander[1])} + along * ${n(CURRENT.wander[2])} + across * ${n(CURRENT.wander[3])} + 0.8);
  return down * heading + side * vec2(-heading.y, heading.x);
}
`;
