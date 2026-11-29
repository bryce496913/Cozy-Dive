# Pass 027B — geological asset migration inventory

Every rock, stone formation and natural geological surface in the game, and how this pass treats it. "Library" means the soft rock library (`src/environment/shared/RockLibrary.ts`, authored by `tools/art/lowpoly/rocks/rock_library.py`). "Softened" means the authored formation was re-authored by `tools/art/lowpoly/rocks/soften_rocks.py`, keeping its accepted silhouette, colliders, dens and anchors. "Soft terrain" means `softTerrain` (smooth welded normals, smooth vertex colours). Triangle counts are near / distance levels.

## Authored GLB formations (softened in Blender)

| Asset                                                                  | World                    | Before (tris)          | After (tris)           | Notes                                                                          |
| ---------------------------------------------------------------------- | ------------------------ | ---------------------- | ---------------------- | ------------------------------------------------------------------------------ |
| `Rock_0`–`Rock_5` (`reef-environment.glb`)                             | Aquarium, outer backdrop | 1,100 / 462 / 220      | 700 / 350 / 196        | Kept inside the Pass 014 accepted hulls; moray den carved at runtime as before |
| `Reef_Ridge`, `Reef_Bommie` (`reef-benchmark.glb`)                     | Aquarium                 | 4,512 / 4,508; 950/558 | 4,500 / 2,250; 898/448 | Within 3 cm of the accepted surface (anemone seat, coral anchors)              |
| `Habitat_Rock_*` ×7 (`reef-habitat.glb`)                               | Aquarium                 | 1,166–9,624 per massif | 1,200–9,000 per massif | Within 3 cm; the west massif's moray den is pinned (kept exactly)              |
| `OuterRock_0`–`5` (`reef-outer.glb`)                                   | Outer reef               | 756–760                | 700                    |                                                                                |
| `KelpRock_0`–`5`, `CaveRock_0`–`5`, `CavePillar_0`–`1` (`geology.glb`) | Kelp forest, sea cave    | 520; 900 (pillars)     | 520; 800 (pillars)     | Within 5% of size; colliders untouched                                         |

## Code-built rocks (now library stones)

| Builder                                              | Used by                                                                                                                            | Treatment                                                                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `createRockGeometry` (families 0–6)                  | Kelp boulders and cobbles, cave boulders and visitors' rocks, outer reef, crevice, ice dropstones, hardscape, procedural tank reef | Library stone fitted to the accepted envelope box; near tier at detail 3, far tier below; collider = stone's hull |
| `rockShape` (cached copies)                          | Kelp, cave, ice                                                                                                                    | As above                                                                                                          |
| `createRockTemplates` (aquarium templates, `'full'`) | Procedural tank reef (fallback), hardscape                                                                                         | Library stone clipped inside the accepted envelope (still the collider)                                           |
| `limestoneGeometry`                                  | Cave boulders, wreck fallen rocks, rock tubes                                                                                      | Library stone cut by bedding planes, softly shaded (was the cut points' hull)                                     |
| `rockCluster`                                        | Outer reef, kelp                                                                                                                   | Clusters of library stones                                                                                        |

## Natural surfaces (soft terrain)

| Surface                                                             | World       | Treatment                                                     |
| ------------------------------------------------------------------- | ----------- | ------------------------------------------------------------- |
| Aquarium sand                                                       | Aquarium    | Soft terrain (was per-facet colour blocks, flat shaded)       |
| Seabed, cliff, outer wall, passage tunnel                           | Outer reef  | Soft terrain; materials smoothly shaded                       |
| Seabed, walls, tunnel, holdfast rock                                | Kelp forest | Soft terrain                                                  |
| Cave walls, ceiling, tunnels, ledges, mouth arches, pillars, seabed | Sea cave    | Soft terrain                                                  |
| Cavern sand, walls, roof                                            | Shipwreck   | Soft terrain (the ship itself keeps its faceted steel)        |
| Seabed, rock walls, tunnel, collar, mouth arch                      | Antarctic   | Soft terrain                                                  |
| Icebergs, sea ice, icicles                                          | Antarctic   | **Unchanged**: crisp facets (`hardFacets`), ice identity kept |
| Hidden crevice rock                                                 | Passage     | Library stones, smooth material                               |
| Tank limestone arch (decoration)                                    | Aquarium    | Smooth shading only (decoration geometry unchanged)           |

## Not changed in this pass

The shipwreck model (faceted steel, Pass 025), the approved coral library (Pass 027A), plants, creatures, decorations other than the limestone arch's shading, and every collider, habitat anchor, perch, den and route position.
