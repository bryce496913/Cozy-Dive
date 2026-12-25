import type { GardenFamily, GardenSpec, GardenTone } from './CoralGardens';

/**
 * Pass 027D.2: per-world coral-garden configuration. Tune abundance here, not in the placement
 * code. Every number is composition guidance: the gardens stop earlier wherever the shared
 * attachment system finds no valid room (no clearance rule is relaxed to reach them).
 *
 *   - `density`: colonies wanted per square metre of a formation's footprint (capped per garden);
 *   - `reach`: how far past the formation's footprint a garden extends onto the sand (m);
 *   - `foundations`: small half-buried stones laid on the sand of each garden;
 *   - `span`: a medium colony's span (m); large colonies are 1.45x, small 0.62x;
 *   - `lodDistance`: how far from a garden's edge the distant colonies take over (m);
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
  lodDistance: 8,
  ornamentClearance: 1.1,
  passageClearance: 0.9,
  formations: {
    prefix: 'aquarium',
    seed: 27402,
    density: 1.6,
    reach: 1.1,
    foundations: 22,
    maxColonies: 95,
    mixes: REEF_MIXES,
    tones: TONES,
  },
} as const;

export const OUTER_GARDENS = {
  span: 0.85,
  lodDistance: 10,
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
    // Playtest cleanup: enough clustered colour to feel alive without a second, dramatic fill-in
    // after the rocks appear. This is deliberately lighter than the compact home aquarium.
    density: 1.15,
    reach: 2.6,
    foundations: 16,
    maxColonies: 58,
    mixes: REEF_MIXES,
    tones: TONES,
  },
} as const;

export const WRECK_GARDENS = {
  span: 0.6,
  lodDistance: 8,
  cell: 10,
  /** Kept clear beside the hull (m past its sides): its openings and the swim around it. */
  hullClearance: 3,
  formations: {
    prefix: 'wreck',
    seed: 27423,
    density: 0.9,
    reach: 1.4,
    foundations: 10,
    maxColonies: 50,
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
  lodDistance: 8,
  cell: 6,
  formations: {
    prefix: 'cave',
    seed: 27437,
    density: 4,
    reach: 3,
    foundations: 32,
    maxColonies: 130,
    // Playtest: richer cave gardens (sponges first, with natural-toned hard coral).
    mixes: [
      { sponge: 3, massive: 1 },
      { sponge: 2, brain: 1, cauliflower: 1 },
      { sponge: 2, massive: 1, brain: 1 },
    ] as readonly Mix[],
    tones: ['warm', 'natural'] as readonly GardenTone[],
  },
} as const;

/**
 * The Antarctic garden's own cold-water organisms, multiplied (the garden lays out more of its
 * sponges, soft corals, anemones and feather stars, every one still attached and validated).
 */
export const ICE_GROWTH_MULTIPLIER = 2.5;

/**
 * Playtest: share of each world's garden foundations laid as tall boulders (rock formations at
 * different heights), and the swim-through arches in the cave and under the ice.
 */
export const GARDEN_BOULDERS = {
  aquarium: 0.3,
  outer: 0.4,
  wreck: 0.35,
  cave: 0.45,
  ice: 0.45,
};
export const CAVE_ARCHES = [{ x: 4, z: -26, width: 5, yaw: 0.4 }];
export const ICE_ARCHES = [{ x: 0.5, z: -36, width: 5.5, yaw: 0 }];

/** Playtest: cold-water gardens under the ice (sponges and pale boulder corals, cool tones). */
export const ICE_GARDENS = {
  span: 0.45,
  lodDistance: 8,
  cell: 7,
  formations: {
    prefix: 'ice',
    seed: 27449,
    density: 1.2,
    reach: 2.5,
    foundations: 12,
    maxColonies: 36,
    mixes: [
      { sponge: 3, massive: 1 },
      { sponge: 2, brain: 2 },
    ] as readonly Mix[],
    tones: ['cool', 'natural'] as readonly GardenTone[],
  },
} as const;

/**
 * Playtest: gardens laid on the open floor in the middle of a room (each brings its own stones and
 * boulders for coral and sponges to grow on). A ring round `x, z` plus one at its middle, kept
 * clear of the arches and routes by the shared occupancy and keep-out rules.
 */
function centreGardens(
  prefix: string,
  x: number,
  z: number,
  ring: number,
  seed: number,
  mixes: readonly Mix[],
  tones: readonly GardenTone[],
): GardenSpec[] {
  const at = [
    [0, 0],
    ...Array.from({ length: 5 }, (_, k) => {
      const a = (k / 5) * Math.PI * 2 + 0.4;
      return [Math.cos(a) * ring, Math.sin(a) * ring];
    }),
  ];
  return at.map(([dx, dz], k) => ({
    id: `${prefix}-centre-${k}`,
    x: x + dx,
    z: z + dz,
    radius: 3.6,
    families: mixes[k % mixes.length],
    tone: tones[k % tones.length],
    colonies: 34,
    foundations: 9,
    seed: seed + k * 97,
  }));
}
export const CAVE_CENTRE_GARDENS = centreGardens(
  'cave',
  0,
  -23,
  7.5,
  27461,
  CAVE_GARDENS.formations.mixes,
  CAVE_GARDENS.formations.tones,
).concat(
  // Playtest: a welcome of coral and plants either side of the kelp tunnel's mouth (x 0, z -9.5).
  [
    [-5, -12.5],
    [5, -12.5],
    [-8.5, -15.5],
    [8.5, -15.5],
  ].map(([x, z], k) => ({
    id: `cave-welcome-${k}`,
    x,
    z,
    radius: 2.8,
    families:
      CAVE_GARDENS.formations.mixes[k % CAVE_GARDENS.formations.mixes.length],
    tone: CAVE_GARDENS.formations.tones[
      k % CAVE_GARDENS.formations.tones.length
    ],
    colonies: 30,
    foundations: 7,
    seed: 27811 + k * 89,
  })),
);
export const ICE_CENTRE_GARDENS = centreGardens(
  'ice',
  0,
  -32,
  8,
  27473,
  ICE_GARDENS.formations.mixes,
  ICE_GARDENS.formations.tones,
);

/**
 * Pass 029C review: hard-coral gardens on the ship itself (its decks, forecastle, boat deck and
 * roofs), through the shared attachment system, so the vessel reads as a living reef: branching,
 * plate, brain, massive and cauliflower colonies with sponges, never inside its rooms.
 */
export const WRECK_DECK_GARDENS = {
  cell: 4,
  formations: {
    prefix: 'wreck-deck',
    seed: 29031,
    density: 2.2,
    reach: 0,
    foundations: 0,
    maxColonies: 60,
    mixes: [
      { branching: 3, plate: 2, cauliflower: 1 },
      { brain: 2, massive: 2, sponge: 1 },
      { plate: 3, cauliflower: 2, sponge: 1 },
      { sponge: 2, massive: 1, branching: 1 },
    ] as readonly Mix[],
    tones: ['warm', 'cool', 'natural', 'warm'] as readonly GardenTone[],
  },
} as const;
