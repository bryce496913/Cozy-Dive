import type { LargeCreatureId } from './designs';

/**
 * Large creatures now authored in Blender (tools/art/lowpoly/) in the official faceted low-poly
 * style. Their GLBs keep the generated models' contract exactly (root, `Body`/`Body_LOD1`,
 * `Stroke_Left`/`Stroke_Right`, head +X, target size), so the asset loader reads the file instead
 * of generating them. The rest keep their generated builders until their own Blender pass.
 */
export const BLENDER_LARGE_CREATURES: ReadonlySet<LargeCreatureId> =
  new Set<LargeCreatureId>([
    'humpbackWhale',
    'emperorPenguin',
    'harbourSeal',
    'reefShark',
  ]);
