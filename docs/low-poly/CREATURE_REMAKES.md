# Creature remakes (after the owner's references)

**Human visual approval: pending.** Renders are SwiftShader (software WebGL) through the field guide's own renderer: `docs/low-poly/creature-remakes/remakes.jpg`.

| Creature                    | Reference                                                                                               | Source                                             | Shipped as                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Frogfish (tank)             | White body with orange saddles, spiky crest, paddle feet, fanned tail, black eye in a pale ring         | `tools/art/lowpoly/fish_anchored.py` (`frog_*`)    | `src/fish/lowPoly/blender/fishMeshes.ts`; same pivots and frames as before                                                   |
| Hairy frogfish (reef)       | Built from the new tank frogfish: tan with dark tiger stripes and a coat of spinules                    | `frogfish_variants.py` ← `small_rare_creatures.py` | `reef-minis.glb` `Hairy_Frogfish`                                                                                            |
| Psychedelic frogfish (cave) | Built from the new tank frogfish: peach with white-edged swirling bands                                 | `frogfish_variants.py` ← `remake_minis.py`         | `cave-minis.glb` `Psychedelic_Frogfish` (`Stroke_*`, `Step`, `Hop`)                                                          |
| Moray                       | Charcoal and slate bands, pale throat, faceted planes, golden eye, white teeth                          | `fish_anchored.py` (`moray_*`; tube now 10-sided)  | `fishMeshes.ts`; same tube, head and hinge frames                                                                            |
| Sea angel                   | Upright pale body, two horn tentacles, wing-like parapodia, orange gut and buccal cones showing through | `remake_minis.py` (`sea_angel`)                    | `ice-minis.glb` `Clione_Antarctica` (`Stroke_*` wing sweep)                                                                  |
| Western gull                | Slim white gull, long straight wings with black primaries, yellow bill                                  | `benchmark_creatures.py` (`western_gull`)          | `western-gull.glb` (`Gull_Root`, `Body`, `Body_LOD1`, `Stroke_*` wingbeat); now Blender-authored (`BLENDER_AUTHORED_ASSETS`) |
| Polar bear                  | Heavy faceted bear: deep chest, shoulder hump, wedge head, black nose, thick legs mid-stride            | `benchmark_creatures.py` (`polar_bear`)            | `polar-bear.glb` (paddle morphs within the 3.6 m envelope)                                                                   |

## Tools

- **`tools/art/lowpoly/swap_node.mjs`:** replaces single nodes of a shipped library (geometry, colours, morphs and default weights) and gives each an untextured `<Node>_LowPoly` material. Every other animal in the library is unchanged.
- **`tools/art/lowpoly/draco_glb.mjs`:** Draco-compresses Blender exports with the repository settings. Run it after `benchmark_creatures.py` and `small_rare_creatures.py rare`.
- **Manifest:** regenerated with `tools/art/inspect_assets.py`.

## Tests

- **Updated for the remakes:**
  - the moray palette (banded instead of plain olive);
  - the Pass 104/105 detail floor (more than 150 triangles for `_LowPoly` remakes, more than 1,000 for the textured skins);
  - the gull counted as Blender low-poly in the large-creature, asset and compression checks.
- **Suite:** typecheck, ESLint and build pass; all 1,632 tests pass.

## Known limitations

- **Sea angel:** it is opaque. Its translucency is suggested with pale colours rather than a transparent material, which avoids the back-face see-through issue fixed earlier.
- **Psychedelic frogfish bands:** they are coloured per facet, so they read as a patchwork more than a smooth swirl.
