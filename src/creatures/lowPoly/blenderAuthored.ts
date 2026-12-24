import type { LargeCreatureId } from './designs';

/**
 * Large creatures now authored in Blender (tools/art/lowpoly/) in the official faceted low-poly
 * style. Their GLBs keep the generated models' contract exactly (root, `Body`/`Body_LOD1`,
 * `Stroke_Left`/`Stroke_Right`, head +X, target size), so the asset loader reads the file instead
 * of generating them. The rest keep their generated builders until their own Blender pass.
 */
/** Libraries whose every animal is Blender-authored in the faceted low-poly style (pass B2). */
export const BLENDER_LOW_POLY_LIBRARIES: ReadonlySet<string> = new Set([
  'rareMinis',
  'reefMinis',
  // Pass 028: the tank nudibranchs, faceted from their own colour regions.
  'nudibranchs',
]);
export const BLENDER_LARGE_CREATURES: ReadonlySet<LargeCreatureId> =
  new Set<LargeCreatureId>([
    'humpbackWhale',
    'emperorPenguin',
    'harbourSeal',
    'reefShark',
    'greatWhite',
    'weddellSeal',
    'weddellSealPup',
    'adeliePenguin',
    'polarBear',
    'eagleRay',
    'mantaRay',
    'batRay',
    'whitetipShark',
    'leopardShark',
    'nurseShark',
    'hammerhead',
    'scallopedHammerhead',
    'whaleShark',
    'seaTurtle',
    'sunfish',
    'seaLion',
    'leopardSeal',
    'killerWhale',
    // Creature remake
    'seaOtter',
  ]);

/**
 * Other GLB assets now authored in Blender in the faceted low-poly style (creature remake): their
 * palette is their vertex colours, with no image maps, like the large creatures above.
 */
export const BLENDER_AUTHORED_ASSETS: ReadonlySet<string> = new Set([
  'westernGull',
  // The outer reef's pufferfish.
  'pufferfish',
  // The wreck's passing dolphin pod.
  'bottlenoseDolphin',
]);
