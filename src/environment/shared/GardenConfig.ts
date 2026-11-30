import type { GardenFamily, GardenTone } from './CoralGardens';

/**
 * Pass 027D.2: per-world coral-garden configuration. Tune abundance here, not in the placement
 * code. Every number is composition guidance: the gardens stop earlier wherever the shared
 * attachment system finds no valid room (no clearance rule is relaxed to reach them).
 *
 *   - `density`: colonies wanted per square metre of a formation's footprint (capped per garden);
 *   - `reach`: how far past the formation's footprint a garden extends onto the sand (m);
 *   - `foundations`: small half-buried stones laid on the sand of each garden;
 *   - `span`: a medium colony's span (m); large colonies are 1.45x, small 0.62x;
 *   - `mixes` / `tones`: rotated across gardens so neighbouring gardens differ.
 */
type Mix = Partial<Record<GardenFamily, number>>;

/** Tropical community mixes: branching thickets, plate terraces, boulder fields, sponge beds. */
const REEF_MIXES: readonly Mix[] = [
  { branching: 4, cauliflower: 1, plate: 1 },
  { massive: 2, brain: 3, sponge: 1 },
  { plate: 4, branching: 1, cauliflower: 1 },
  { cauliflower: 3, brain: 1, sponge: 1 },
  { branching: 2, plate: 2, massive: 1 },
  { sponge: 2, massive: 2, cauliflower: 1 },
];
const TONES: readonly GardenTone[] = [
  'warm',
  'cool',
  'natural',
  'warm',
  'cool',
];

export const AQUARIUM_GARDENS = {
  span: 0.42,
  lodDistance: 14,
  ornamentClearance: 1.1,
  passageClearance: 0.9,
  formations: {
    prefix: 'aquarium',
    seed: 27402,
    density: 0.55,
    reach: 1.1,
    foundations: 7,
    maxColonies: 34,
    mixes: REEF_MIXES,
    tones: TONES,
  },
} as const;

export const OUTER_GARDENS = {
  span: 0.85,
  lodDistance: 26,
  /** Rocks are gathered into gardens by square cells of this size (m). */
  cell: 9,
  /** The octopus's den and creeping ground, and the kelp cleft's mouth. */
  keepOut: [
    { x: -4, z: -44, r: 5 },
    { x: -17.6, z: -32, r: 3.5 },
  ],
  formations: {
    prefix: 'outer',
    seed: 27411,
    density: 0.42,
    reach: 1.8,
    foundations: 5,
    maxColonies: 16,
    mixes: REEF_MIXES,
    tones: TONES,
  },
} as const;

export const WRECK_GARDENS = {
  span: 0.6,
  lodDistance: 22,
  cell: 10,
  /** Kept clear beside the hull (m past its sides): its openings and the swim around it. */
  hullClearance: 3,
  formations: {
    prefix: 'wreck',
    seed: 27423,
    density: 0.35,
    reach: 1.4,
    foundations: 4,
    maxColonies: 22,
    mixes: [
      { plate: 3, sponge: 2, branching: 1 },
      { sponge: 3, cauliflower: 1, massive: 1 },
      { branching: 2, plate: 2, brain: 1 },
    ] as readonly Mix[],
    tones: ['warm', 'natural', 'cool', 'warm'] as readonly GardenTone[],
  },
} as const;

/** The cave: localised sponge gardens only (no tropical hard coral in the cave). */
export const CAVE_GARDENS = {
  span: 0.32,
  lodDistance: 16,
  cell: 6,
  formations: {
    prefix: 'cave',
    seed: 27437,
    density: 0.5,
    reach: 0.8,
    foundations: 2,
    maxColonies: 12,
    mixes: [{ sponge: 1 }] as readonly Mix[],
    tones: ['warm', 'natural'] as readonly GardenTone[],
  },
} as const;

/**
 * The Antarctic garden's own cold-water organisms, multiplied (the garden lays out more of its
 * sponges, soft corals, anemones and feather stars, every one still attached and validated).
 */
export const ICE_GROWTH_MULTIPLIER = 1.6;
