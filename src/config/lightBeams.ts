import { AQUARIUM } from './world';
import { CAVE, ICE, KELP } from './passage';
import { WRECK } from './wreck';
import type { WaterWorldId } from './waterProfiles';

/** One shaft of light: where it starts (x, z, m) and its radius there and at its foot. */
export type Beam = readonly [
  x: number,
  z: number,
  topRadius: number,
  bottomRadius: number,
];
/**
 * Astra A12: where the light falls in each world. The drawn shafts and the light animals catch as
 * they cross them read the same numbers, so a fish brightens where the beam is seen to be.
 */
export interface BeamField {
  /** The height the beams start from (m), and how far they reach down it. */
  readonly top: number;
  readonly length: number;
  /** Sideways drift (m) for each metre down. */
  readonly lean: readonly [x: number, z: number];
  readonly beams: readonly Beam[];
}
/** The tilt of the drawn tank and reef shafts (radians, about x then z). */
export const TANK_BEAM_TILT = -0.23;
export const OUTER_BEAM_TILT = { x: 0.18, z: -0.2 } as const;
/** The sun the kelp's beams lean along (towards it). */
export const KELP_SUN = { x: -15, y: 60, z: -30 } as const;
const down = (length: number, tilt: number) => length * Math.cos(tilt);

export const LIGHT_BEAMS: Readonly<Record<WaterWorldId, BeamField>> = {
  tank: {
    top: AQUARIUM.max.y - 0.2,
    length: down(AQUARIUM.max.y - 0.4, TANK_BEAM_TILT),
    lean: [Math.tan(TANK_BEAM_TILT), 0],
    beams: Array.from({ length: 7 }, (_, i): Beam => [
      -12 + i * 4,
      -6 + (i % 3) * 3,
      0.45,
      1.7,
    ]),
  },
  outer: {
    top: 42,
    length: 60 * Math.cos(OUTER_BEAM_TILT.x) * Math.cos(OUTER_BEAM_TILT.z),
    lean: [
      Math.tan(OUTER_BEAM_TILT.z) / Math.cos(OUTER_BEAM_TILT.x),
      -Math.tan(OUTER_BEAM_TILT.x),
    ],
    beams: Array.from({ length: 7 }, (_, i): Beam => [
      -27 + i * 9,
      -46 - (i % 3) * 9,
      1.6,
      6,
    ]),
  },
  kelp: {
    top: KELP.surfaceY - 0.5,
    length: 19,
    lean: [-KELP_SUN.x / KELP_SUN.y, -KELP_SUN.z / KELP_SUN.y],
    // Gaps in the canopy, over the glades and the lane.
    beams: (
      [
        [-3, -16],
        [9, -24],
        [-14, -28],
        [4, -36],
        [15, -44],
        [-8, -44],
        [10, -53],
        [-16, -52],
        [1, -56],
        [17, -30],
      ] as const
    ).map(([x, z]): Beam => [x, z, 1.2, 2.6]),
  },
  wreck: {
    top: WRECK.ceiling,
    length: 10,
    lean: [0, 0],
    beams: [[WRECK.shaft.x, WRECK.shaft.z, 1.44, 3.2]],
  },
  cave: {
    top: 13.4,
    length: 14,
    lean: [-0.12, 0],
    beams: [
      [
        CAVE.skylight.x,
        CAVE.skylight.z,
        CAVE.skylight.radius * 0.95,
        CAVE.skylight.radius * 1.6,
      ],
    ],
  },
  ice: {
    top: ICE.ceiling + 0.3,
    length: ICE.ceiling + 0.6,
    lean: [-0.04, 0.03],
    beams: ICE.holes.map((h): Beam => [h.x, h.z, h.r * 0.95, h.r * 2.3]),
  },
};

/** How much of a beam's light reaches a point (0 outside every beam, 1 at the heart of one). */
export function beamLight(
  field: BeamField,
  x: number,
  y: number,
  z: number,
): number {
  const depth = field.top - y,
    t = depth / field.length;
  if (t <= 0 || t >= 1) return 0;
  let lit = 0;
  for (const [bx, bz, top, foot] of field.beams) {
    const r = top + (foot - top) * t,
      d =
        Math.hypot(
          x - bx - field.lean[0] * depth,
          z - bz - field.lean[1] * depth,
        ) / r;
    lit += ramp(1 - d);
  }
  return Math.min(1, lit) * ramp((1 - t) * 1.6);
}
const ramp = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
