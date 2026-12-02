# Pass 024a — Rock formations, faceted low-poly

Re-authors every shipped rock formation in Blender as faceted low-poly stone, keeping all colliders, anchors and passages.

## Scope

- Tank rocks `Rock_0..5` (+ LODs), the reef ridge and bommie, the habitat massifs, the outer reef rocks, and the kelp/cave boulders and pillars (`geology.glb`).
- Out of scope (Pass 024b): terrain, walls, ice, backdrops, passages.

## Pipeline

1. `tools/art/lowpoly/rocks/dump_rocks.mjs` dumps the visual meshes.
2. `tools/art/lowpoly/rocks/facet_rocks.py` (Blender):
   - collapse-decimates each rock to a designed facet count (tank rocks 1100 / 462 / 220);
   - projects the tank rocks inside their Pass 014 hulls with a 3 mm margin;
   - colours the facets by orientation per environment palette (sunlit top, two-tone strata, shadowed undersides, clustered coralline);
   - saves `tools/art/lowpoly/sources/rocks.blend`.
3. `tools/art/lowpoly/rocks/swap_rocks.mjs`:
   - writes flat-shaded primitives into the same nodes;
   - prunes the old accessors only;
   - re-encodes with the repo Draco settings (Pass 017), so the `COLLIDER_*` points do not move.
4. Runtime: the shared `rockMaterial()` (`src/environment/shared/RockSurface.ts`) is a vertex-coloured, flat-shaded material at roughness 0.92, tinted per world.

Facet counts are in `pass024_rock_inventory.txt`.

## Preserved

Collider nodes, node names, anchors, extras, and the hull containment checked by the manifest and the tests.

## Tests updated

These dense-era expectations were superseded by the art direction:

- the Pass 014 rule of more than 15k triangles per rock;
- "authored rock is more than 2× the code rock";
- normal maps on the kelp boulders.

They now assert the faceted contract. A new test, `tests/rocks-lowpoly.test.ts`, covers the material.

## Validation

- `npm run typecheck`, `npm run build` and `npx eslint .` pass.
- Prettier flags only the two files that already fail on main.
- Tests: 1524 passed, 4 failed. The 4 failures are the same ones already failing on main: collection-audit, kelp-forest bat-ray lane, pass019 roster and shared-models-scale.
- Browser check: SwiftShader only. Aquarium views of the habitat massif and the reef ridge render faceted rock with no errors. No real-GPU or MacBook performance has been measured.

## Known limitations

- The habitat and ridge LODs could not be decimated further, so they are about the size of their near meshes.
- A few thin decimation slivers show as small dark specks on the ridge.
- The outer-reef rock views were not captured in the harness, because its node lookup missed them.
