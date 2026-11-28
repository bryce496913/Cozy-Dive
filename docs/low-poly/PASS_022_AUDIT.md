# Pass 022 — complete coral migration inventory

The initial audit was completed against every playable environment. Runtime coral geometry now
comes from `environment/shared/CoralLibrary.ts`; the machine-readable family map is
[`coral-inventory.json`](coral-inventory.json).

| Source                                                              | Known growth forms                            | Integration to inspect                                                                                                                                                                                                                    |
| ------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AuthoredReef.ts`, reef GLB and `ReefLayout.ts`                     | branching, massive/brain, plate, soft and fan | canonical geometry replaces visible GLB coral; accepted placements, collision hulls, discovery anchors and LOD distance remain                                                                                                            |
| `HardscapeSystem.ts`, `config/coralColonies.ts`, `AssetRegistry.ts` | branching, massive/brain and plate            | canonical fallback geometry; established structural collision and shelter contracts remain                                                                                                                                                |
| `PlantGeometry.ts`, `PlantSpecies.ts`                               | finger leather and gorgonian fan              | canonical rooted forms retain the shared height-weighted water-motion attribute                                                                                                                                                           |
| `outer/`, outer reef GLB                                            | massive/brain, branching, plate, soft and fan | canonical visible forms at every quality tier; terrain seating, batching, worms and collision anchors remain                                                                                                                              |
| `wreck/WreckGrowth.ts`, `shared/GrowthForms.ts`                     | sea fan, soft, black, wire and plate          | shared family forms for fan/black/plate; wire coral and the existing continuous wreck soft coral retain their distinct growth and geometry envelopes because rare-miniature seats depend on them; surface attachments and batching remain |
| `ice/IceGarden.ts`, `TankCollectionShapes.ts`                       | Antarctic soft coral                          | one canonical source feeds seabed garden and collection preview; existing instancing and placement remain                                                                                                                                 |

The shared restrained palettes use vertex colour blocks multiplied by the established environment
materials. Hard coral is static. Flexible families retain anchored, height-weighted deformation.
Generators are deterministic per seed and expose a cheaper distance tier with the same growth form.

## Blender rebuild (this revision)

The first migration left the families as code-built primitives (icosahedron bases, cylinder
branches, sphere lobes, stacked flat discs) drawn with photographic maps, and several sources
still drew legacy coral. This revision re-authors every family in Blender and routes every
visible coral through the library.

### Audit: every coral source and its disposition

| Source                                                                                    | Family                                      | Before                                                | Now                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AuthoredReef` tank colonies                                                              | branching, massive, brain, plate            | library primitives on GLB and triplanar texture maps  | Blender library, shared flat coral surface                                                                                                                            |
| `AuthoredReef` habitat (Pass 083) and benchmark (Pass 082) sections, the default aquarium | branching, massive and plate, soft          | textured GLB coral fields (stylized-realism)          | each field split into its colonies (`CoralColonies.ts`); every colony redrawn by the library over its own footprint, height and base. Structural colliders untouched. |
| `AuthoredReef` vegetation                                                                 | soft, fan                                   | library primitives on a textured plant material       | Blender library on the plants' sway program, no maps                                                                                                                  |
| `PlantGeometry` (procedural aquarium plants)                                              | finger leather, sea fan                     | library primitives, flat species tint                 | Blender library keeping its colour blocks                                                                                                                             |
| `OuterReef` (every quality tier)                                                          | branching, massive, brain, plate, soft, fan | library primitives on composed and textured materials | Blender library, shared coral surface and mapless sway                                                                                                                |
| `WreckGrowth`                                                                             | fan, black coral (branching), plate         | library primitives plus dead historical code          | Blender library fitted to the previous exact bounds (rare-miniature perches); dead code removed                                                                       |
| `CaveEnvironment` sea fans                                                                | fan                                         | library primitive                                     | Blender library (bounds kept)                                                                                                                                         |
| `IceGarden`, collection preview                                                           | soft                                        | library primitive, glossy                             | Blender library, matte faceted, per-instance Antarctic tones                                                                                                          |
| `CaveDressing` sun coral                                                                  | cup coral (other type)                      | open code-built cylinders and cones                   | Blender: closed flared cups with dark mouths, animated tentacle crowns                                                                                                |
| `TankDecoration` (catalog corals)                                                         | boulder, branching, plate, soft, sea fan    | textured reef-library nodes                           | Blender library                                                                                                                                                       |
| `AlbumPreviews` (coral cards)                                                             | same                                        | textured reef-library nodes                           | Blender library                                                                                                                                                       |
| `HardscapeSystem`                                                                         | branching, rounded, plate                   | code-built                                            | unchanged: only drawn if the reef library fails to load, and its rendered surface defines its colliders and shelters (known limit)                                    |

### The library

- **Families:** six, each with four deterministic variants and a near and a far tier that share one growth form.
  - **branching:** an encrusting base, tapered primaries dividing into tapered twigs, rounded pale tips.
  - **massive:** a broad mound with three or four fused lobes (a knobbly boulder).
  - **brain:** a dome with winding ridge and groove bands.
  - **plate:** three tilted, overlapping shelves with organic outlines, thick at the root and thin at the edge, whorling out of a broad encrusting core.
  - **fan:** a gorgonian fan in one plane: four or five main branches dividing twice, with fused cross-links.
  - **soft:** a leather coral: a short broad stalk crowned with clustered, tapering fingers.
- **Seeds:** a seed picks the variant and makes it a few percent smaller, with a restrained tone shift.
- **Envelopes:** every colony fits inside the previous family and tier envelope, so placements, colliders, shelters and perches stay valid.
- **Size:**
  - 92 to 1,002 triangles near;
  - fewer far;
  - the generated data for all 48 meshes and the sun coral is 492 KB of source (108 KB gzipped). It uses a compact encoding (unique positions in millimetres, indexed triangles, one palette colour per triangle) that the runtime expands; triangles the millimetre quantisation collapses are dropped.
- **Palette:** warm coral pink and rust (branching), sand and cream (massive, brain), muted mauve (plate), muted magenta (fan), olive-cream (soft), orange (sun coral). Clean colour blocks, no maps, no gloss; the sun coral keeps its existing low emissive.
- **Animation:**
  - Hard coral is static.
  - Soft coral and fans keep the shared anchored-base sway: zero at the base, increasing towards the tips.
  - A composed section's soft field is drawn as one instance of the sway program.
- **Evidence:** [families and variants (four near variants and the far tier per family)](pass022-blender/families.png) and [in the aquarium and the outer reef](pass022-blender/in-game.png).
  - Checked on SwiftShader only, with no console errors.
  - The wreck, sea cave and Antarctic garden were checked by their unit tests (including the wreck rare-miniature placement suite), not visited in the browser this revision.
- **Known limits:**
  - In the benchmark section, a few wide, low "massive" clusters become large pale plates that read as papery sheets close up.
  - The fallback hardscape keeps its code-built colonies (see the table).
