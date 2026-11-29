import type { SpeciesId } from './FishSpecies';

/**
 * Pass 027: species locomotion families. Fish do not all swim alike: wrasses, damsels, tangs and
 * butterflyfish row with their pectoral fins and keep the tail for bursts; jacks and barracuda
 * hold a stiff body and drive with the tail; gobies, grammas and cardinalfish hover, sculling with
 * their pectorals. The family shapes the body wave, the tail's share of the stroke and how the
 * pectorals work at rest versus cruising.
 */
export type SwimStyle =
  'subcarangiform' | 'carangiform' | 'labriform' | 'hoverer';

export interface StyleTuning {
  /** Rear-body sway (rad) at full stroke, and how far it lags the tail (rad of phase). */
  readonly rearAmplitude: number;
  readonly rearLag: number;
  /** The tail's share of the stroke (1 = the species' full tail angle). */
  readonly tail: number;
  /** Pectoral stroke amplitude when hovering and when cruising (0..1.5). */
  readonly pectoralHover: number;
  readonly pectoralCruise: number;
}

export const STYLE_TUNING: Readonly<Record<SwimStyle, StyleTuning>> = {
  subcarangiform: {
    rearAmplitude: 0.045,
    rearLag: 0.45,
    tail: 1,
    pectoralHover: 1,
    pectoralCruise: 0.4,
  },
  carangiform: {
    rearAmplitude: 0.02,
    rearLag: 0.3,
    tail: 1.1,
    pectoralHover: 0.6,
    pectoralCruise: 0.12,
  },
  labriform: {
    rearAmplitude: 0.028,
    rearLag: 0.5,
    tail: 0.7,
    pectoralHover: 1.2,
    pectoralCruise: 0.85,
  },
  hoverer: {
    rearAmplitude: 0.035,
    rearLag: 0.55,
    tail: 0.85,
    pectoralHover: 1.35,
    pectoralCruise: 0.6,
  },
};

const STYLES: Partial<Record<SpeciesId, SwimStyle>> = {
  'blue-green-chromis': 'labriform',
  'ocellaris-clownfish': 'labriform',
  garibaldi: 'labriform',
  blacksmith: 'labriform',
  senorita: 'labriform',
  'blue-tang': 'labriform',
  'threadfin-butterflyfish': 'labriform',
  'moorish-idol': 'labriform',
  'longfin-bannerfish': 'labriform',
  parrotfish: 'labriform',
  'humphead-wrasse': 'labriform',
  'california-sheephead': 'labriform',
  'cleaner-wrasse': 'labriform',
  'bigeye-trevally': 'carangiform',
  'great-barracuda': 'carangiform',
  'antarctic-silverfish': 'carangiform',
  'antarctic-toothfish': 'carangiform',
  'pajama-cardinalfish': 'hoverer',
  'royal-gramma': 'hoverer',
  'yellow-assessor': 'hoverer',
  'firefish-goby': 'hoverer',
  soldierfish: 'hoverer',
  'flashlight-fish': 'hoverer',
  'glassy-sweeper': 'hoverer',
};

export function swimStyle(id: SpeciesId): SwimStyle {
  return STYLES[id] ?? 'subcarangiform';
}

export interface StrokePose {
  /** Rear-body yaw (rad). */
  rear: number;
  /** Tail stroke as a fraction of the species' tail angle (before multiplying by it). */
  tail: number;
  /** Pectoral stroke, -1..1 scaled by the style's effort at this speed. */
  pectoral: number;
  /** Extra pectoral spread (rad): fins flare when hovering or braking, fold back at speed. */
  pectoralSpread: number;
}

/**
 * The stroke at a moment: `ratio` is speed / cruise speed (0 hovering .. 1.4 bursting), `thrust`
 * the smoothed acceleration (-1 braking/gliding .. 1 accelerating), `turn` the yaw change this
 * step (rad, for tail curvature into the turn). Amplitude follows speed and effort: accelerating
 * strokes harder, gliding and braking ease off; hovering hands the work to the pectorals.
 */
export function strokePose(
  phase: number,
  ratio: number,
  thrust: number,
  turn: number,
  style: SwimStyle,
  reducedMotion: boolean,
): StrokePose {
  const t = STYLE_TUNING[style],
    calm = reducedMotion ? 0.5 : 1,
    // Effort: speed sets the base; accelerating adds up to 35 %, gliding or braking eases it.
    effort = clamp(
      (0.25 + 0.75 * ratio) * (1 + 0.35 * clamp(thrust, -1, 1)),
      0.12,
      1.45,
    ),
    cruise = clamp(ratio, 0, 1),
    pectoralEffort =
      t.pectoralHover + (t.pectoralCruise - t.pectoralHover) * cruise,
    curve = clamp(turn * 4, -0.18, 0.18);
  return {
    rear:
      Math.sin(phase - t.rearLag) *
      t.rearAmplitude *
      (0.3 + 0.7 * Math.min(1.4, ratio)) *
      calm,
    tail: (Math.sin(phase) * t.tail + curve) * effort * calm,
    pectoral: Math.sin(phase + 0.6) * pectoralEffort * calm,
    // Braking flares the fins as brakes; speed folds them against the body.
    pectoralSpread: clamp(
      0.12 * Math.max(0, -thrust) - 0.1 * cruise,
      -0.1,
      0.12,
    ),
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
