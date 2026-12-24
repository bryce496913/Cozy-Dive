import type { BigCreatureId } from './creatures';

/**
 * v0.6 Pass 033: visitors along the outer reef's wall. Big animals of the open blue pass back and
 * forth beyond the lip. Which of them come, and when, is drawn on each entry to the outer reef (the
 * odds are in `ENCOUNTERS`). Nothing is counted or scored: they just arrive.
 */
export type WallVisitorId =
  | 'manta-ray'
  | 'whale-shark'
  | 'great-hammerhead'
  | 'scalloped-hammerhead'
  | 'humpback-whale';

export const WALL_VISITOR_IDS: readonly WallVisitorId[] = [
  'manta-ray',
  'whale-shark',
  'scalloped-hammerhead',
  'great-hammerhead',
  'humpback-whale',
] satisfies readonly BigCreatureId[];

export const VISITING = {
  /**
   * Where the edge is: within `near` m of the lip (on the reef top, over it or past it), and
   * within the reef's swimmable width. Time there counts only while playing.
   */
  near: 5,
  /**
   * A visitor appears only where it is at least `hidden` m from the eye (lost in the haze: the
   * outer waters' fog leaves about 1% of anything this far away), and it starts `lead` m along
   * its route before the point where it passes closest, so it swims into view soon afterwards.
   */
  hidden: 16,
  lead: 26,
  /** Where visits used to be numbered. No longer read; a new game still clears it. */
  storageKey: 'cozy-diver.visits.v1',
} as const;
