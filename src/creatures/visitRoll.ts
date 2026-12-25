import {
  RETURN_SHARE,
  VISIT_LUCK,
  type EncounterOdds,
  type PassingOdds,
  type VisitLuck,
} from '../config/encounters';

/** The chance an animal of `chance` comes on a visit of this luck. */
export const chanceOn = (chance: number, luck: VisitLuck): number =>
  1 - (1 - Math.min(1, Math.max(0, chance))) ** VISIT_LUCK[luck].tries;

/**
 * One visit to an area: its luck, drawn as the swimmer enters, and the chances taken with it. Every
 * encounter in the area shares the same roll, so a visit is quiet or lively as a whole. Pure (no
 * rendering); `random` is replaceable for tests.
 */
export class VisitRoll {
  readonly luck: VisitLuck;
  constructor(
    private readonly random: () => number = Math.random,
    luck?: VisitLuck,
  ) {
    this.luck = luck ?? this.drawLuck();
  }
  private drawLuck(): VisitLuck {
    const r = this.random(),
      { quiet, usual } = VISIT_LUCK;
    if (r < quiet.share) return 'quiet';
    return r < quiet.share + usual.share ? 'usual' : 'lively';
  }
  between(range: readonly [number, number]): number {
    return range[0] + this.random() * (range[1] - range[0]);
  }
  /** Seconds into the visit it comes, or Infinity: not this time. */
  first(odds: EncounterOdds): number {
    if (this.random() >= chanceOn(odds.chance, this.luck)) return Infinity;
    // Squared: as likely in the first quarter of the range as in the rest of it.
    return odds.first[0] + this.random() ** 2 * (odds.first[1] - odds.first[0]);
  }
  /** Having left: seconds until it comes back, or Infinity: it was this visit's only time. */
  again(odds: PassingOdds): number {
    return this.random() < RETURN_SHARE * chanceOn(odds.chance, this.luck)
      ? this.between(odds.again)
      : Infinity;
  }
  /** A seed for an animal's own movements, so no two visits play out alike. */
  seed(): number {
    return Math.floor(this.random() * 4294967296);
  }
}
