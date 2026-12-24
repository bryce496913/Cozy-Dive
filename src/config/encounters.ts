/**
 * How likely each occasional visitor is, area by area: the one place to tune them.
 *
 * Every entry to an area is a new visit (see `VisitRoll`). Its luck is drawn once, on the way in,
 * and with it which of these animals come at all. One that was not drawn does not come however long
 * the swimmer waits; one that was drawn comes at a random moment, often soon.
 */
export interface EncounterOdds {
  /** The chance it comes on a usual visit (a quiet one is far less likely, a lively one more). */
  readonly chance: number;
  /** Seconds into the visit it may first come (earlier is likelier than later). */
  readonly first: readonly [number, number];
}
/** One that goes away again, rather than staying for the rest of the visit. */
export interface PassingOdds extends EncounterOdds {
  /** Seconds after it leaves before it may come back, if it does. */
  readonly again: readonly [number, number];
}

export type VisitLuck = 'quiet' | 'usual' | 'lively';
/**
 * How often each kind of visit comes, and what it does to the odds: as if an animal had been given
 * `tries` chances to come instead of one (so a 40% chance is 10%, 40% and 78%).
 */
export const VISIT_LUCK: Readonly<
  Record<VisitLuck, { readonly share: number; readonly tries: number }>
> = {
  quiet: { share: 0.35, tries: 0.2 },
  usual: { share: 0.4, tries: 1 },
  lively: { share: 0.25, tries: 3 },
};
/** The chance an animal that has come and gone comes back the same visit, against its first. */
export const RETURN_SHARE = 0.5;

const often = [90, 260] as const,
  /** Seconds at the wall's edge (not the whole reef): these are out in the blue beyond it. */
  edge = [2, 90] as const;

export const ENCOUNTERS = {
  outerReef: {
    // The five of the wall: once here they stay, passing back and forth, and circle the side glass.
    'manta-ray': { chance: 0.5, first: edge },
    'scalloped-hammerhead': { chance: 0.4, first: edge },
    'whale-shark': { chance: 0.35, first: edge },
    'great-hammerhead': { chance: 0.35, first: edge },
    'humpback-whale': { chance: 0.3, first: edge },
    'great-barracuda': { chance: 0.4, first: [5, 140], again: often },
    'bigeye-trevally': { chance: 0.4, first: [5, 140], again: often },
    'great-white-shark': { chance: 0.2, first: [15, 180], again: often },
    'ocean-sunfish': { chance: 0.15, first: [5, 120], again: often },
  },
  kelpForest: {
    'giant-sea-bass': { chance: 0.4, first: [8, 150], again: often },
    'western-gull': { chance: 0.5, first: [8, 120], again: often },
  },
  shipwreck: {
    'tiger-shark': { chance: 0.3, first: [5, 150], again: often },
    'bottlenose-dolphin': { chance: 0.5, first: [8, 120], again: [70, 160] },
  },
  underIce: {
    'leopard-seal': { chance: 0.4, first: [8, 150], again: often },
    toothfish: { chance: 0.4, first: [8, 150], again: often },
    'minke-whale': { chance: 0.35, first: [8, 150], again: often },
    'killer-whales': { chance: 0.3, first: [8, 150], again: often },
    'colossal-squid': { chance: 0.25, first: [8, 150], again: often },
  },
} as const satisfies Record<
  string,
  Record<string, EncounterOdds | PassingOdds>
>;
