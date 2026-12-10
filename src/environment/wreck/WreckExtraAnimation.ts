import type * as THREE from 'three';

/** How each wreck extra moves: stroke rate (rad/s) and stroke depth. */
const RATES: Readonly<Record<string, readonly [number, number]>> = {
  Plumose_Anemone: [0.5, 0.6],
  Sunflower_Sea_Star: [0.35, 0.5],
  Scorpionfish: [0.6, 0.35],
  Tiger_Shark: [1.6, 0.7],
  Batfish: [1.1, 0.6],
  Broadclub_Cuttlefish: [2.2, 0.7],
  Conger_Eel: [1.4, 0.6],
  Peacock_Mantis_Shrimp: [1.8, 0.5],
  Bluespotted_Ribbontail_Ray: [0.7, 0.4],
  Remora: [1.9, 0.45],
};
/** Live overrides from the habitat; the tank and the field guide leave them at their defaults. */
export interface WreckExtraState {
  /** 0..1: the conger or mantis shrimp pulled back into its hole. */
  retreat: number;
  /** 0..1: the ray resting flat on the sand (1) or swimming (0); undefined lets it cycle. */
  settle?: number;
  /** Stroke multiplier (a fleeing ray beats harder). */
  effort: number;
}
const REST: WreckExtraState = { retreat: 0, effort: 1 };
const pulse = (time: number, period: number, start: number, length: number) => {
  const p = (time % period) - start;
  return p < 0 || p > length ? 0 : Math.sin((p / length) * Math.PI) ** 2;
};
/** Shared pose rig for the wreck, the aquarium and the field guide. No per-frame allocations. */
export function animateWreckExtra(
  mesh: THREE.Mesh,
  time: number,
  state: Readonly<WreckExtraState> = REST,
): void {
  const keys = mesh.morphTargetDictionary,
    w = mesh.morphTargetInfluences;
  if (!keys || !w) return;
  const [rate, depth] = RATES[mesh.name] ?? [1, 0.5];
  const stroke = Math.sin(time * rate) * depth * state.effort;
  if (keys.Stroke_Left !== undefined)
    w[keys.Stroke_Left] = Math.min(1, Math.max(0, stroke));
  if (keys.Stroke_Right !== undefined)
    w[keys.Stroke_Right] = Math.min(1, Math.max(0, -stroke));
  // The anemone folds its crown now and then; the scorpionfish flares its fins; the mantis strikes.
  if (keys.Retract !== undefined) w[keys.Retract] = pulse(time, 45, 30, 8);
  if (keys.Flare !== undefined) w[keys.Flare] = pulse(time, 28, 20, 3);
  if (keys.Strike !== undefined) w[keys.Strike] = pulse(time, 17, 12, 0.6);
  if (keys.Retreat !== undefined) w[keys.Retreat] = state.retreat;
  if (keys.Settle !== undefined)
    w[keys.Settle] = state.settle ?? 1 - pulse(time, 40, 25, 10);
}
