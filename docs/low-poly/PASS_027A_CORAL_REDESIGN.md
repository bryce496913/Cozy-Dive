# Pass 027A — Coral anatomy, sculptural modelling and reef redesign

**Human visual approval: AWAITING THE PROJECT OWNER.** Nothing here claims visual acceptance.

## Problems identified (in the previous library)

- Branching coral was repeated capped tubes with small end forks; its junctions were separate pieces pushed together.
- Massive and soft coral were both clusters of hollow tubes.
- Brain coral was mostly sine-wave colour bands over shallow displacement.
- Plates were three stacked discs.
- Placement stretched new models to old bounding boxes; that was fixed in 026b, while keeping the stretched-footprint fit as a cap.

## Modelling decisions (Blender, `tools/art/lowpoly/coral_library.py`)

Each family uses the Blender tool that suits its growth form, followed by collapse decimation into deliberate facets:

| Family (`CoralFamily`)             | Look                | Blender method                                                                                                                                                                                                                                                            | Shapes                                                                                            |
| ---------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `branching`                        | Staghorn (Acropora) | Designed growth skeleton → **Skin modifier**: one continuous mesh, branches grow out of their parents → one Subdivision level for rounded tips → decimate. Sympodial growth: a leading branch throws side branches along its length, with irregular azimuths and lengths. | Tall open; broad spreading; compact irregular                                                     |
| `cauliflower` (**new**)            | Pocillopora         | Skin over short, thick, densely forking skeletons                                                                                                                                                                                                                         | 3 compact outlines                                                                                |
| `massive`                          | Boulder             | Knolled dome (rounded corallite knolls); **Metaball** lobed colonies with a surface relief pass                                                                                                                                                                           | Mound; multi-lobed; broad encrusting                                                              |
| `brain`                            | Brain               | Dome displaced along **designed meandering ridge paths** (smoothly turning walks), so ridges and channels are geometry                                                                                                                                                    | 3 ridge layouts                                                                                   |
| `plate`                            | Montipora           | Thin solid surfaces with irregular lobed outlines, cupping, curled and tapered rims                                                                                                                                                                                       | Table (broad plate on a short stout stalk); layered shelves from a broad core; folded lettuce cup |
| `sponge` (**new**, its own family) | Tube sponge         | Tubes with real recessed openings, readable rims, slight lean and bulge, on a shared base                                                                                                                                                                                 | Barrel; short fingers; tall irregular cluster                                                     |
| `soft`                             | Leather coral       | Thick fleshy cap with a wavy rim (mushroom); Skin trunk with closed rounded lobes (finger); Metaball lobed column                                                                                                                                                         | Mushroom; finger leather; lobed                                                                   |
| `fan`                              | Gorgonian           | Planar skeleton: irregular primaries, alternating secondary branches, **fused cross-links** (a net, not a binary tree)                                                                                                                                                    | Broad; tall; asymmetric                                                                           |

- **Geometry variants:** 24 designed shapes (8 families × 3), each at near and far detail. The far level decimates the near model, so both share one silhouette.
- **Shading:** facets with normals softened per family (crease angle). Boulders 22°, brain 30°, plates 34°, cauliflower 38°, sponge 40°, staghorn 42°, soft 48°; fans stay flat. Matte, with no textures or normal maps.
- **Source:** `tools/art/lowpoly/sources/coral-library.blend` holds one editable object per family, shape and detail level. `sources/coral-library-report.txt` records the facet counts.

## Palette system

- Every triangle carries a **tone**: 0 for deep grooves and openings, rising to 1 for growth tips. Palettes (`CORAL_PALETTES`, four per family) map tones through deep, base, body and tip stops.
- **Shape and palette are chosen independently** (`coralGeometry({ shape, variant })`).
- Neighbouring colonies share a palette by area (the 026b patch rule) while keeping different silhouettes.
- The palettes follow the brief's warm, cool and natural families. Tips are restrained.

## Environment integration

- **Habitat fields:** chosen by area, with no stretching.
  - Branching areas: staghorn, about one in four patches cauliflower.
  - Massive areas: brain, boulder, cauliflower or tube-sponge patches.
  - Flat footprints: plates.
- Proportions are kept, and the 0.95 m world-size cap from 026b is retained for tank scale.
- **Dedicated variants where a habitat depends on exact form:**
  - the wreck's plate perch uses the broad-core shelf (not the stalked table);
  - the finger-leather plant species uses the finger-leather shape.
- **Motion:** hard coral is static. Soft coral and fans use the shared anchored-base motion; the anchor now also holds the bottom 6 cm still.

## Collision and habitat

- No collider was moved or removed.
- Every route, passage, habitat, perch and fish-simulation suite passes, including:
  - the ten-minute habitat run (which first caught a shifted soft-coral height, then fixed);
  - the wreck plate's broad-base perch contract.

## Evidence (`pass027a/`, SwiftShader)

- `view_library`, `view_far`, `view_library_mono_1`: all families and shapes; far level; **no colour** (silhouettes read without colour).
- `view_palettes`, `view_garden`, `view_garden_light_aquarium`: palette variants; mixed gardens in studio and aquarium lighting.
- `family-*.png`: each family close up (near, far, no colour).
- `game-before-*.png` / `game-after-*.png`: the tank before (022c/026b) and after.
- Showroom (development only): `npm run dev`, then `/coral-showroom.html`. Built by `npm run build:benchmark`, never part of the game build.

## Tests

- Updated and new: every family, shape and palette resolves; determinism; budgets (staghorn up to 1,500, justified); seating; independent shape and palette; per-shape growth form; **brain ridges measured in the geometry** (relative-radius variance with colour ignored); **real sponge openings**; anchored soft motion.
- Typecheck, ESLint, `npm run build` and `npm run build:benchmark` pass.
- Tests: 1549 of 1553 pass. **The 4 failures are the known pre-existing stale tests**, fixed separately in PR #196. **No regression from this pass.**

## Performance

- Coral mesh table: 613 KB → 654 KB (+6.7%).
- Near facets per colony: 360–1,500 (previously 484–1,062). The staghorn increase is for continuous branching; the far levels are 45%.
- No runtime frame timing was measured (SwiftShader only). **Pending on target hardware.**

## Remaining limitations (for owner review)

- The multi-lobed and encrusting boulders still read somewhat rock-like. The knolled mound is stronger.
- The lobed soft coral reads like stacked pebbles.
- Shelf coral tiers can look stacked from some angles.
- The asset migration inventory JSON is not regenerated.
- Outer-reef and wreck coral were checked only in tests, not with new captures.
