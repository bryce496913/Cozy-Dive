import type { VisitLuck } from '../../src/config/encounters';
import { VisitRoll } from '../../src/creatures/visitRoll';

/** Repeatable randomness (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A repeatable visit. */
export const rollOf = (seed: number, luck?: VisitLuck): VisitRoll =>
  new VisitRoll(seeded(seed), luck);

/** A visit on which every animal comes once, at its own moment, and none comes back. */
export function everyone(seed = 1): VisitRoll {
  const roll = rollOf(seed),
    random = seeded(seed + 1);
  roll.first = (o) => o.first[0] + random() ** 2 * (o.first[1] - o.first[0]);
  roll.again = () => Infinity;
  return roll;
}
/** A visit on which nobody comes. */
export function nobody(): VisitRoll {
  const roll = rollOf(1);
  roll.first = roll.again = () => Infinity;
  return roll;
}
