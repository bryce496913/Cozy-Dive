/**
 * Playtest: one ground system for every area. Each area's seabed gets the same two layers:
 *
 * - relief: broad mounds and smaller bumps added to the area's own floor height (pure, so collision,
 *   placement and drawing all agree), and
 * - surface: a tileable sand texture (grain, pebbles, stones, sea glass) sampled in world space.
 *
 * Water movement from the surface is the existing caustics, switched on per area.
 */
export type GroundArea = 'tank' | 'outer' | 'kelp' | 'wreck' | 'cave' | 'ice';

export type Rgb = readonly [number, number, number];

export interface GroundRelief {
  /** Broad mounds: height scale (m; the rounded peaks reach about twice it) and spacing (m). */
  readonly mound: { readonly height: number; readonly spacing: number };
  /** Smaller bumps over the mounds: height (m) and spacing (m). */
  readonly bump: { readonly height: number; readonly spacing: number };
  /** Noise seed, so each area's ground differs. */
  readonly seed: number;
}

export interface Scatter {
  /** Pieces per square metre of ground. */
  readonly perSquareMetre: number;
  /** Radius range (m). */
  readonly radius: readonly [number, number];
  readonly colours: readonly Rgb[];
  /** How domed each piece is (normal strength). */
  readonly relief: number;
  /** Roughness of the piece (sand is 1). */
  readonly roughness: number;
}

export interface GroundSurfaceSpec {
  /** The sand's base colour (linear 0..1, multiplied by the mesh's vertex colours). */
  readonly sand: Rgb;
  /** Grain size (m): fine sand about 0.004, coarse 0.012. */
  readonly grain: number;
  /** How much each grain's tone varies (0..1). */
  readonly grainContrast: number;
  /** Ripple strength in the sand's relief (0 none). */
  readonly ripple: number;
  readonly pebbles?: Scatter;
  readonly stones?: Scatter;
  readonly seaGlass?: Scatter;
  /** How many metres one tile of the texture covers. */
  readonly tile: number;
}

export interface GroundProfile {
  readonly area: GroundArea;
  readonly relief: GroundRelief;
  readonly surface: GroundSurfaceSpec;
}

const PEBBLE_TONES: readonly Rgb[] = [
  [0.55, 0.52, 0.48],
  [0.42, 0.4, 0.38],
  [0.68, 0.63, 0.56],
  [0.33, 0.31, 0.3],
  [0.75, 0.72, 0.68],
];

export const GROUND_PROFILES: Readonly<Record<GroundArea, GroundProfile>> = {
  // Smooth-ish fine white sand, tiny pebbles here and there (caustics drawn over it).
  tank: {
    area: 'tank',
    relief: {
      mound: { height: 0.05, spacing: 3.5 },
      bump: { height: 0.015, spacing: 0.9 },
      seed: 11,
    },
    surface: {
      sand: [0.86, 0.84, 0.79],
      grain: 0.004,
      grainContrast: 0.32,
      ripple: 0.25,
      pebbles: {
        perSquareMetre: 45,
        radius: [0.008, 0.026],
        colours: PEBBLE_TONES,
        relief: 1,
        roughness: 0.7,
      },
      tile: 2,
    },
  },
  outer: {
    area: 'outer',
    relief: {
      mound: { height: 0.6, spacing: 7 },
      bump: { height: 0.22, spacing: 2.4 },
      seed: 23,
    },
    surface: {
      sand: [0.93, 0.92, 0.87],
      grain: 0.011,
      grainContrast: 0.32,
      ripple: 0.5,
      pebbles: {
        perSquareMetre: 14,
        radius: [0.005, 0.012],
        colours: [
          [0.98, 0.96, 0.9],
          [0.82, 0.78, 0.7],
          [0.9, 0.84, 0.8],
        ],
        relief: 0.7,
        roughness: 0.9,
      },
      tile: 2.5,
    },
  },
  kelp: {
    area: 'kelp',
    relief: {
      mound: { height: 0.12, spacing: 4 },
      bump: { height: 0.03, spacing: 1 },
      seed: 37,
    },
    surface: {
      sand: [0.92, 0.78, 0.5],
      grain: 0.004,
      grainContrast: 0.2,
      ripple: 0.3,
      pebbles: {
        perSquareMetre: 10,
        radius: [0.007, 0.02],
        colours: PEBBLE_TONES,
        relief: 1,
        roughness: 0.7,
      },
      tile: 2,
    },
  },
  wreck: {
    area: 'wreck',
    relief: {
      mound: { height: 0.55, spacing: 5 },
      bump: { height: 0.14, spacing: 1.4 },
      seed: 41,
    },
    surface: {
      sand: [0.66, 0.62, 0.55],
      grain: 0.012,
      grainContrast: 0.4,
      ripple: 0.1,
      pebbles: {
        perSquareMetre: 40,
        radius: [0.01, 0.03],
        colours: PEBBLE_TONES,
        relief: 1,
        roughness: 0.75,
      },
      stones: {
        perSquareMetre: 3,
        radius: [0.05, 0.11],
        colours: [
          [0.4, 0.39, 0.37],
          [0.32, 0.31, 0.3],
          [0.5, 0.47, 0.43],
        ],
        relief: 1.4,
        roughness: 0.85,
      },
      tile: 3,
    },
  },
  cave: {
    area: 'cave',
    relief: {
      mound: { height: 0.45, spacing: 4.5 },
      bump: { height: 0.12, spacing: 1.3 },
      seed: 53,
    },
    surface: {
      sand: [0.6, 0.57, 0.51],
      grain: 0.012,
      grainContrast: 0.4,
      ripple: 0.08,
      pebbles: {
        perSquareMetre: 45,
        radius: [0.01, 0.03],
        colours: PEBBLE_TONES,
        relief: 1,
        roughness: 0.75,
      },
      stones: {
        perSquareMetre: 3.5,
        radius: [0.05, 0.12],
        colours: [
          [0.36, 0.35, 0.34],
          [0.28, 0.27, 0.27],
          [0.46, 0.43, 0.4],
        ],
        relief: 1.4,
        roughness: 0.85,
      },
      tile: 3,
    },
  },
  ice: {
    area: 'ice',
    relief: {
      mound: { height: 0.1, spacing: 4 },
      bump: { height: 0.025, spacing: 1 },
      seed: 67,
    },
    surface: {
      sand: [0.92, 0.93, 0.93],
      grain: 0.004,
      grainContrast: 0.18,
      ripple: 0.2,
      pebbles: {
        perSquareMetre: 10,
        radius: [0.007, 0.018],
        colours: PEBBLE_TONES,
        relief: 1,
        roughness: 0.7,
      },
      seaGlass: {
        perSquareMetre: 2.5,
        radius: [0.008, 0.018],
        colours: [
          [0.35, 0.7, 0.55],
          [0.3, 0.55, 0.75],
          [0.75, 0.55, 0.3],
          [0.85, 0.9, 0.88],
        ],
        relief: 0.6,
        roughness: 0.25,
      },
      tile: 2,
    },
  },
};
