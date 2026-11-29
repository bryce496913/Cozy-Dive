# Pass 024 — Rocks, terrain and natural geometry: validation report

This completes Pass 024 across three PRs:

- 024a: Blender-authored formations;
- 024b: faceted terrain surfaces;
- 024c: this PR. It adds the shared rock language for every code-built rock, terrain density, material families, collision reconciliation and screenshots.

## Audit: natural geometry inventory

| Geometry                                                                                                                                                       | Source      | Status                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------- |
| Tank rocks `Rock_0..5` (+LODs), reef ridge, bommie, habitat massifs                                                                                            | Blender GLB | 024a: faceted, inside the Pass 014 hulls                                                 |
| Outer reef rocks, kelp/cave boulders and pillars (`geology.glb`)                                                                                               | Blender GLB | 024a                                                                                     |
| Tank arch, statue, log (decorations)                                                                                                                           | Blender GLB | Pass 025: faceted                                                                        |
| Code-built rocks (`createRockGeometry`): crevice boulders, outer reef rubble, kelp cobbles, cave rubble and visitors' rocks, tank hardscape, aquarium fallback | Code        | **024c: shared rock language**                                                           |
| Limestone rubble (`limestoneGeometry`): cave and wreck boulders, tunnel-mouth rubble                                                                           | Code        | **024c: broad hull planes, no carving**                                                  |
| Seabeds: kelp, cave, ice, outer, wreck, tank                                                                                                                   | Code        | 024b faceted; **024c: half the grid density** (except the tank and ice sheet, see below) |
| Walls, cliffs, tunnels, passages, chimneys, shafts                                                                                                             | Code        | 024b: faceted                                                                            |
| Icebergs, sea ice, breathing holes                                                                                                                             | Code        | 024b: faceted; ice keeps its graded pale blue to teal colour                             |
| Light shafts, pools, skylights, daylight discs                                                                                                                 | Code        | **024c: excluded from faceting** (smooth glows)                                          |
| Distant backdrop reef                                                                                                                                          | GLB         | 024a material, family `reefFoundation`                                                   |

## Shared rock language (`src/environment/RockGeometry.ts`)

`ROCK_FAMILIES` defines seven deterministic families:

- rounded weathered stone;
- broad layered rock;
- angular fractured rock;
- weathered boulder;
- flat shelf rock;
- tall irregular formation;
- pebble.

How each rock is built:

- **Profile:** each family has an explicit shape profile applied to a unit sphere. Its convex envelope is taken, and then only the family's facet budget of envelope points is kept (11 to 26), chosen by farthest-point sampling seeded by the six axis extremes.
- **Facets:** the result is the hull of those points: broad flat planes, 12 to 80 triangles, with exactly the envelope's bounds. It is not a randomized sphere.
- **Colour:** tonal blocks by orientation (lit tops, two side tones banded into strata on the layered and shelf families, shadowed undersides). Each world's material carries the hue.
- **Collision:** the drawn rock is its own collider, so visual and collision agree exactly. It is never larger than the old envelope, so no route narrows.
- **Unchanged envelopes:** families 0 to 3 keep their historical envelopes, so every existing placement, fit and shelter is unchanged.
- **Tank exception:** the tank's rock templates and hardscape use `envelope: 'full'`. Their collision is the accepted envelope that the authored tank rocks must stay inside, and the fish simulation depends on it. They are drawn as that full faceted envelope, and their colliders are bit-identical to main.

`rockCluster(seed, size)` in `src/environment/shared/NaturalMaterials.ts` builds a grouping: a main mass plus two or three seated supporting stones (shelf, pebble, boulder) with gaps between them. It is deterministic and never floating. Existing layouts already group their rocks and were deliberately left in place to preserve topology and shelters. The cluster builder is available for any new scatter.

## Material families (`NaturalMaterials.ts`)

The families are:

- `sandstone` (tank and reef top);
- `greyStone` (outer reef);
- `volcanic` (kelp and cave boulders);
- `reefFoundation` (backdrops);
- `glacialStone` (dropstones);
- `sand`, `sediment` and `ice`.

All are flat-shaded vertex colour with no maps. The worlds now use the named families instead of raw tints.

## Terrain

- **Grid density halved:** kelp seabed, cave floor, ice seabed and wall, outer seabed, and the wreck floor and roof are drawn at half density, giving broader planes. Heights still come from the same terrain functions, which collision and placement use.
- **Tank sand kept at full density:** its grid draws from the layout random sequence, and its detail sand is read as a regular grid by the tank-baby navigation.
- **Ice sheet kept at full density:** its breathing-hole outlines need the resolution.
- **Facet colour:** terrain facets now keep their own mean colour. Stepping the colours drew sawtooth bands on smooth gradients, such as the wreck's scour and the cave's light pool. The broad planes and the lighting carry the style.

## Collision reconciliation

- Code-built rocks: visual equals collider (tested for every family).
- Limestone rubble: visual equals collider.
- Tank: colliders identical to main.
- All route, passage, shelter and simulation suites pass. These include the full-wreck circuit, the log opening, the crevice channel, the moray den, the frogfish perch, the ten-minute fish habitat, and 30 minutes of tank-baby navigation at 30, 60 and 120 FPS.

## Screenshots (`pass024c/`)

Captures were taken with SwiftShader in headless Chromium:

- kelp forest: 3;
- sea cave: 2;
- under the ice: 2;
- wreck cavern: 2;
- aquarium reef and arch: 2.

The worlds are built directly with the app's renderer by a dev harness kept outside the repo. Two planned views, the first in the ice and wreck worlds, landed inside walls and are omitted.

## Validation

- Typecheck, ESLint and the build pass.
- Tests: 1530 passed, 4 failed. The 4 failures are the same ones already failing on main.
- No real-GPU or laptop performance has been measured.
- Triangle counts drop: terrain grids are halved, and code rocks fall from carved surfaces (hundreds to thousands of triangles) to 12 to 80 each.

## Known limitations

- Ice is faceted and opaque. No translucency was added.
- The tank's fallback rock templates draw their full envelope (about 320 facets), because their collision cannot change.
- `rockCluster` is not yet used by an existing layout.
