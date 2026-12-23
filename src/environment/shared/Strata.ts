import * as THREE from 'three';
import { smoothNormals } from './TerrainFacets';
import type { RockPalette } from './RockLibrary';

/**
 * Astra A10: the one geological structure every stone surface answers to. Rock is laid down in
 * beds of uneven thickness and hardness, tilted and gently folded, then split by joints. Erosion
 * cuts the soft beds back and leaves the hard ones proud; silt settles on what faces up; run-off
 * stains what faces out. All of it is a function of world position, so it runs unbroken from one
 * rock to the next and across the pieces a formation was built from.
 *
 * It is written once for the shader (`STRATA_GLSL`) and once for the CPU (`strataRelief`), from the
 * same numbers. The relief is never positive: stone only recedes from its built surface. Nothing
 * here can narrow a swimming lane, a cave mouth or a hiding place, and no collider depends on it.
 */
export interface StrataStyle {
  /** Mean thickness of a bed (m). */
  readonly bed: number;
  /** How far the beds climb per metre along x and z (their dip). */
  readonly dip: readonly [number, number];
  /** The beds' gentle folding: height (m) and wavelength (m). */
  readonly fold: readonly [number, number];
  /** How deep the softest bed reads as cut back (m, drawn in the shading). */
  readonly relief: number;
  /** Mean distance between joints (m), and how strongly they show (0..1). */
  readonly joints: readonly [number, number];
  /** How far the beds' tones differ (0..1). */
  readonly contrast: number;
  /** Multipliers toward which soft and hard beds lean. */
  readonly soft: readonly [number, number, number];
  readonly hard: readonly [number, number, number];
  /** What settles on up-facing stone: its tint, and how much of it (0..1). */
  readonly settle: readonly [number, number, number];
  readonly silt: number;
  /** Dark run-off streaks down steep faces (0..1). */
  readonly stain: number;
}

/** Each world's own geology. */
export const STRATA = {
  /** The aquarium and outer reef: pale reef limestone in calm, nearly level beds. */
  reef: {
    bed: 0.52,
    dip: [0.1, -0.06],
    fold: [0.12, 5.5],
    relief: 0.075,
    joints: [1.9, 0.5],
    contrast: 0.17,
    soft: [1.03, 0.97, 0.87],
    hard: [0.99, 1.01, 1.0],
    settle: [0.95, 1.03, 0.9],
    silt: 0.35,
    stain: 0.1,
  },
  /** The kelp coast: dark, steeply dipping sandstone and shale, closely jointed. */
  coast: {
    bed: 0.8,
    dip: [0.32, 0.14],
    fold: [0.22, 9],
    relief: 0.14,
    joints: [1.7, 0.7],
    contrast: 0.3,
    soft: [1.08, 0.94, 0.84],
    hard: [0.95, 1.01, 1.03],
    settle: [1.0, 1.08, 0.82],
    silt: 0.45,
    stain: 0.16,
  },
  /** The sea cave: thick limestone beds with deep partings, streaked by seeping water. */
  cave: {
    bed: 1.15,
    dip: [-0.08, 0.05],
    fold: [0.2, 11],
    relief: 0.18,
    joints: [3.1, 0.6],
    contrast: 0.27,
    soft: [1.08, 0.98, 0.84],
    hard: [0.97, 1.0, 1.02],
    settle: [1.08, 1.04, 0.92],
    silt: 0.4,
    stain: 0.34,
  },
  /** Under the ice: hard, finely banded gneiss, folded, ground smooth. */
  polar: {
    bed: 0.34,
    dip: [0.42, -0.3],
    fold: [0.2, 3.2],
    relief: 0.035,
    joints: [1.6, 0.55],
    contrast: 0.32,
    soft: [0.9, 0.97, 1.08],
    hard: [1.08, 1.02, 0.95],
    settle: [1.1, 1.14, 1.18],
    silt: 0.4,
    stain: 0.05,
  },
} as const satisfies Record<string, StrataStyle>;
export type StrataName = keyof typeof STRATA;

/** The geology under each stone palette's gardens and passages. */
export const PALETTE_STRATA: Readonly<Record<RockPalette, StrataName>> = {
  tank: 'reef',
  kelp: 'coast',
  cave: 'cave',
  wreck: 'cave',
  ice: 'polar',
};

/** Shared shape constants of a bed and a joint. */
const SHAPE = {
  /** Uneven bed thickness: how far, and how fast, the count of beds is warped (keeps climbing). */
  warp: 0.34,
  warpRate: 1.7,
  /** A bed steps out sharply above its lower parting and wears back slowly to its upper one. */
  foot: 0.1,
  shoulder: 0.66,
  /** How far a bed's face stands clear, for the softest bed (the hardest stands at 1). */
  face: 0.5,
  /** How deep the tightest parting is cut (the most open is cut to 1). */
  parting: 0.35,
  /** Half width of a joint (m). */
  joint: 0.035,
} as const;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const fract = (v: number): number => v - Math.floor(v);
/** A bed's own number in [0, 1): 0 the softest, 1 the hardest. */
export function bedHardness(bed: number): number {
  let p = fract(bed * 0.1031 + 0.13);
  p *= p + 33.33;
  return fract(p * (p + p));
}

/** The count of beds below a point (its whole part names the bed). */
export function bedAt(s: StrataStyle, x: number, y: number, z: number): number {
  const k = (Math.PI * 2) / s.fold[1],
    fold =
      s.fold[0] *
      (Math.sin(x * k + 0.6 * Math.sin(z * k * 0.7)) +
        0.6 * Math.sin(z * k * 1.3 + x * k * 0.4)),
    b = (y - x * s.dip[0] - z * s.dip[1] + fold) / s.bed;
  return b + SHAPE.warp * Math.sin(b * SHAPE.warpRate);
}

/** How far erosion has cut the stone back at a count of beds: 0 (untouched) to -1. */
export function bedRelief(beds: number): number {
  const row = Math.floor(beds),
    f = beds - row,
    cut = (k: number): number =>
      -(SHAPE.parting + (1 - SHAPE.parting) * bedHardness(k + 41)),
    face = -(1 - SHAPE.face) * (1 - bedHardness(row)),
    below = cut(row) + (face - cut(row)) * smooth(0, SHAPE.foot, f);
  return below + (cut(row + 1) - below) * smooth(SHAPE.shoulder, 1, f);
}

/** The CPU half: relief (-1..0) of the stone at a world position. */
export function strataRelief(
  s: StrataStyle,
  x: number,
  y: number,
  z: number,
): number {
  return bedRelief(bedAt(s, x, y, z));
}

const n = (v: number) => v.toFixed(5);
/** The shader half, from the same numbers. */
export const STRATA_GLSL = /* glsl */ `
uniform vec4 strataBeds;   // 1/bed, dip x, dip z, relief
uniform vec4 strataFold;   // height, wave number, joint spacing, joint strength
uniform vec3 strataTone;   // contrast, silt, stain
uniform vec3 strataSoft;
uniform vec3 strataHard;
uniform vec3 strataSettle;
varying vec3 vStrataPosition;
float strataHard01(float bed) {
  float p = fract(bed * 0.1031 + 0.13);
  p *= p + 33.33;
  return fract(p * (p + p));
}
float strataBed(vec3 p) {
  float k = strataFold.y;
  float fold = strataFold.x * (sin(p.x * k + 0.6 * sin(p.z * k * 0.7)) + 0.6 * sin(p.z * k * 1.3 + p.x * k * 0.4));
  float b = (p.y - p.x * strataBeds.y - p.z * strataBeds.z + fold) * strataBeds.x;
  return b + ${n(SHAPE.warp)} * sin(b * ${n(SHAPE.warpRate)});
}
float strataCut(float row) { return -mix(${n(SHAPE.parting)}, 1.0, strataHard01(row + 41.0)); }
/** The relief (-1..0) and how it changes per bed climbed, worked out together. */
vec2 strataRelief(float row, float f, float hardness) {
  float low = strataCut(row), high = strataCut(row + 1.0);
  float face = -${n(1 - SHAPE.face)} * (1.0 - hardness);
  float a = clamp(f * ${n(1 / SHAPE.foot)}, 0.0, 1.0);
  float b = clamp((f - ${n(SHAPE.shoulder)}) * ${n(1 / (1 - SHAPE.shoulder))}, 0.0, 1.0);
  float below = mix(low, face, a * a * (3.0 - 2.0 * a));
  float turn = b * b * (3.0 - 2.0 * b);
  return vec2(
    mix(below, high, turn),
    (face - low) * 6.0 * a * (1.0 - a) * ${n(1 / SHAPE.foot)} * (1.0 - turn)
      + (high - below) * 6.0 * b * (1.0 - b) * ${n(1 / (1 - SHAPE.shoulder))});
}
/** Signed distance (m) to the nearest joint of a set, irregularly spaced, and shifted by bed. */
float strataJoint(float along, float wander, float bed) {
  float u = along / strataFold.z + 0.31 * sin(along * 0.9 + wander * 0.35) + 0.37 * strataHard01(bed + 17.0);
  return (fract(u) - 0.5) * strataFold.z;
}
`;

const VERTEX_MAIN = /* glsl */ `
{
  vec4 strataAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    strataAt = instanceMatrix * strataAt;
  #endif
  vStrataPosition = (modelMatrix * strataAt).xyz;
}
`;

/**
 * Colour. Every feature fades out before it would be finer than a pixel (`fwidth`), so distant
 * stone keeps its broad tones without shimmering.
 */
const COLOUR = /* glsl */ `
#ifdef FLAT_SHADED
  vec3 strataN = normalize(cross(dFdx(vStrataPosition), dFdy(vStrataPosition)));
#else
  vec3 strataN = inverseTransformDirection(normalize(vNormal), viewMatrix);
  #ifdef DOUBLE_SIDED
    strataN *= gl_FrontFacing ? 1.0 : -1.0;
  #endif
#endif
float strataBeds01 = strataBed(vStrataPosition);
float strataFine = fwidth(strataBeds01);
float strataSeen = 1.0 - smoothstep(0.18, 0.6, strataFine);
float strataSide = 1.0 - smoothstep(0.55, 0.96, abs(strataN.y));
float strataRow = floor(strataBeds01);
float strataHardness = strataHard01(strataRow);
vec2 strataProfile = strataRelief(strataRow, strataBeds01 - strataRow, strataHardness);
float strataDepth = -strataProfile.x;
// Partings open and pinch out along the rock instead of running on like drawn lines.
float strataWear = 0.5 + 0.5 * sin(dot(vStrataPosition.xz, vec2(0.71, 0.93)) + 2.6 * strataHard01(floor(strataBeds01 + 0.5) + 9.0) * 6.2832 + 1.3 * sin(vStrataPosition.x * 0.37 - vStrataPosition.z * 0.53));
strataWear = mix(0.45, 1.0, smoothstep(0.1, 0.7, strataWear));
// Two sets of upright joints, each only through the beds hard enough to hold a crack. A crack is
// a few centimetres wide, so beyond a dozen metres or so the whole step is skipped.
vec2 strataAlong = vec2(vStrataPosition.x * 0.83 + vStrataPosition.z * 0.56, vStrataPosition.z * 0.83 - vStrataPosition.x * 0.56);
float strataPixel = max(length(dFdx(vStrataPosition)), length(dFdy(vStrataPosition)));
vec2 strataGap = vec2(1.0), strataCrack = vec2(0.0);
if (strataPixel < 0.12 && strataHardness > 0.42) {
  strataGap = vec2(
    strataJoint(strataAlong.x, strataAlong.y + vStrataPosition.y, strataRow),
    strataJoint(strataAlong.y + 5.3, strataAlong.x - vStrataPosition.y, strataRow + 5.0));
  strataCrack = (1.0 - smoothstep(vec2(0.0), vec2(${n(SHAPE.joint)} + strataPixel), abs(strataGap)))
    * strataFold.w * strataSide
    // A joint cannot show on a face it runs along.
    * vec2(1.0 - abs(strataN.x * 0.83 + strataN.z * 0.56), 1.0 - abs(strataN.z * 0.83 - strataN.x * 0.56))
    * (1.0 - smoothstep(0.03, 0.12, strataPixel));
}
float strataJoints = max(strataCrack.x, strataCrack.y);
// Thin laminae inside each bed: tone only, gone within a few metres.
float strataLamina = sin(strataBeds01 * 31.0 + 4.0 * strataHardness) * (1.0 - smoothstep(0.02, 0.07, strataFine));
// Beds: soft ones warm and pale-worn or dark, hard ones clean.
vec3 strataLean = mix(strataSoft, strataHard, strataHardness);
float strataValue = 1.0 + strataTone.x * ((strataHardness - 0.5) * 1.9 + 0.16 * strataLamina * strataSide);
diffuseColor.rgb *= mix(vec3(1.0), strataLean * strataValue, 0.35 + 0.65 * strataSide * strataSeen);
// Shade gathers in partings and joints.
diffuseColor.rgb *= 1.0 - strataTone.x * 2.0 * smoothstep(0.3, 0.9, strataDepth) * strataWear * strataSide * strataSeen;
diffuseColor.rgb *= 1.0 - 0.5 * strataJoints;
// Run-off: long, soft, uneven streaks down steep faces, fading below each parting they start from.
float strataRun = sin(strataAlong.x * 2.3 + sin(strataAlong.y * 1.1) * 1.4) * sin(strataAlong.y * 1.9 - sin(strataAlong.x * 0.8 + vStrataPosition.y * 0.25));
diffuseColor.rgb *= 1.0 - strataTone.z * smoothstep(0.15, 0.8, strataRun) * strataSide;
// Silt and film on what faces up, thinner over hard, proud stone.
float strataLedge = smoothstep(0.55, 0.92, strataN.y) * strataTone.y;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * strataSettle * 1.06, strataLedge);
`;

/** Relief: bend the normal down the slope of the eroded profile (analytic, so it never swims). */
const NORMAL = /* glsl */ `
{
  vec3 rise = vec3(-strataBeds.y, 1.0, -strataBeds.z) * strataBeds.x * strataProfile.y * strataBeds.w * strataWear * strataSeen * strataSide;
  vec2 lip = strataCrack * sign(strataGap) * 0.55;
  rise += vec3(0.83, 0.0, 0.56) * lip.x + vec3(-0.56, 0.0, 0.83) * lip.y;
  vec3 worldN = inverseTransformDirection(normal, viewMatrix);
  rise -= worldN * dot(rise, worldN);
  // Never past about 50 degrees: planes stay planes.
  rise *= min(1.0, 1.2 / max(length(rise), 1e-4));
  normal = normalize((viewMatrix * vec4(worldN - rise, 0.0)).xyz);
}
`;

/**
 * Give a stone material its world's geology (in place), composing with any `onBeforeCompile` it
 * has (caustics). Every strata material shares one program; the style is in its uniforms.
 */
export function addStrata<T extends THREE.MeshStandardMaterial>(
  material: T,
  name: StrataName,
): T {
  // Asked of the program, not `userData`: a clone copies the data but not the shader.
  if (material.customProgramCacheKey().includes('strata')) return material;
  const s: StrataStyle = STRATA[name],
    uniforms = {
      strataBeds: {
        value: new THREE.Vector4(1 / s.bed, s.dip[0], s.dip[1], s.relief),
      },
      strataFold: {
        value: new THREE.Vector4(
          s.fold[0],
          (Math.PI * 2) / s.fold[1],
          s.joints[0],
          s.joints[1],
        ),
      },
      strataTone: {
        value: new THREE.Vector3(s.contrast, s.silt, s.stain),
      },
      strataSoft: { value: new THREE.Vector3(...s.soft) },
      strataHard: { value: new THREE.Vector3(...s.hard) },
      strataSettle: { value: new THREE.Vector3(...s.settle) },
    },
    previous = material.onBeforeCompile.bind(material),
    key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vStrataPosition;',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\n${VERTEX_MAIN}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${STRATA_GLSL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n${COLOUR}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${NORMAL}`,
      );
  };
  material.customProgramCacheKey = () => `${key()}|strata-v1`;
  material.needsUpdate = true;
  return material;
}

/**
 * Cut a placed formation back into its soft beds (world space, in place): each vertex on a steep
 * face moves inward along its normal by up to `depth` metres and never outward. Colliders are made
 * from the uncut stone, so what is solid does not change. Leaves welded normals from before the
 * cut (so shared corners move together); refresh them after.
 */
export function carveStrata(
  g: THREE.BufferGeometry,
  name: StrataName,
  depth: number,
): THREE.BufferGeometry {
  smoothNormals(g);
  const s = STRATA[name],
    p = g.getAttribute('position'),
    normal = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      ny = normal.getY(i),
      side = 1 - smooth(0.55, 0.96, Math.abs(ny)),
      d = depth * side * strataRelief(s, x, y, z);
    if (d === 0) continue;
    p.setXYZ(i, x + normal.getX(i) * d, y + ny * d, z + normal.getZ(i) * d);
  }
  p.needsUpdate = true;
  return g;
}
