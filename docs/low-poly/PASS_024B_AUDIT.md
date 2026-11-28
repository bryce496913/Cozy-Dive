# Pass 024b — Faceted terrain, walls, ice, backdrops and passages

All code-generated terrain is now drawn as faceted low-poly: flat facets in clean colour blocks. The shapes are unchanged, so every collider, anchor and passage stays exactly where it was.

## What changed

- `src/environment/shared/TerrainFacets.ts`:
  - `facetTerrain()` un-indexes a terrain geometry, gives each triangle the mean of its vertex colours stepped to 14 levels, and computes flat normals.
  - `facetMaterial()` removes the photographic maps and turns on flat shading.
- `HabitatSurface.material()` now returns a flat-shaded, map-free material. This is the shared limestone, sediment and ice surface used by kelp, cave, ice and wreck. The old mapped surface is kept as `mappedMaterial()` for fallback.
- Every terrain mesh is faceted on creation in the `add()` helpers of the kelp, cave, ice, outer and wreck environments. That covers:
  - seabeds, walls and cliffs;
  - tunnels and passage tubes;
  - icebergs and sea ice;
  - shafts and backdrop walls.
- Tank and outer reef sand: faceted and map-free, tinted `SAND_TONE`, which stands in for the colour the sand map used to multiply in. Caustics are kept.
- Aquarium fallback sand, outer tunnel, cliff and wall, and the crevice rock: flat-shaded.

## Tests

- The Pass 080/081 tests that required normal and roughness maps now require faceted, map-free surfaces.
- New tests cover `facetTerrain`: bounds are preserved, normals are flat per facet, and colours are blocked.

## Validation

- Typecheck, ESLint and the build pass.
- Tests: 1525 passed, 4 failed. The 4 failures are the same ones already failing on main.
- Browser check (SwiftShader only): aquarium views render the faceted sand and rocks with no console errors.
- No browser captures were made of the kelp, cave, ice or wreck terrain, because the capture harness is out of date. Those worlds are covered by unit tests only.
- No real-GPU or MacBook performance has been measured.

## Known limitations

- The terrain is still the original dense grids (for example 120×140 cells), so the facets are small. Coarser, designed grids would be a follow-up, and would have to keep the colliders and seabed functions in step.
- Un-indexing roughly triples the vertex count of the terrain meshes.
