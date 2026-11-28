# Pass 023: aquatic plants, kelp and anemones

All aquatic plants and anemones now come from one shared faceted low-poly library, authored in
Blender: `tools/art/lowpoly/vegetation_library.py`, with its source in
`sources/vegetation-library.blend` and its data in `src/environment/shared/vegetationMeshes.ts`.
The data is 360 KB of source (88 KB gzipped) in the coral library's compact encoding.

The runtime module is `src/environment/shared/VegetationLibrary.ts`. Every library plant is
authored at unit height and fitted exactly to the bounds of the template it replaces. Distribution,
footprints, fish interests and placements are therefore unchanged. The machine-readable map is
[`vegetation-inventory.json`](vegetation-inventory.json).

## Audit: every plant and anemone source and its disposition

| Source                                                                                   | Families                                                                          | Before                                                                                                       | Now                                                                                                                                                    |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AuthoredReef` vegetation: species batches, meadow blades and understory                 | turtle grass, feather caulerpa, halimeda, red branching macroalgae, meadow blades | textured reef-library nodes on a textured plant material                                                     | library plants, each fitted to its template, on the mapless sway surface                                                                               |
| `AuthoredReef` habitat (Pass 083) and benchmark (Pass 082) plant beds                    | grass, short grass, caulerpa, halimeda, red alga                                  | textured GLB plant templates                                                                                 | library plants fitted to each template                                                                                                                 |
| `PlantGeometry` (procedural aquarium plants, the fallback)                               | the same species                                                                  | code-built stems and leaves tinted per species                                                               | library plants fitted to the grown plant's bounds, keeping their colour blocks                                                                         |
| `OuterReef` (every tier)                                                                 | seagrass tufts, meadow blades                                                     | textured outer and library templates                                                                         | library plants on the mapless sway surface                                                                                                             |
| `TankDecoration`, `AlbumPreviews`                                                        | seagrass, caulerpa, halimeda, red algae                                           | textured reef-library nodes                                                                                  | library plants                                                                                                                                         |
| `TankDecoration` (audit find, coral from Pass 022)                                       | `branching-tall`, `plate-tiered`                                                  | textured reef-library coral nodes                                                                            | coral library                                                                                                                                          |
| `Anemone` (procedural host) and `AnemoneTissue` (anchored library, the default aquarium) | the clownfish's host anemone                                                      | sphere foot and crown with 72 tube tentacles and identical ball tips; a textured 58,000-triangle tissue mesh | library host anemone: pedestal, oral disc and 96 tapered, curved tentacles of varied length with swollen magenta tips, open in the middle for the fish |
| `KelpDressing` (kelp forest), `IceGarden` (Antarctic), tank collection                   | anemone column and crown                                                          | a cylinder and disc; straight cones                                                                          | library: an organic column with an oral disc, and a crown of curving, tapered tentacles, in the same frames                                            |
| `LargeLife`: sea cave and Antarctic                                                      | strap alga (Laminaria-like), bushy alga (Desmarestia-like)                        | code-built                                                                                                   | library algae fitted to the code shapes, coloured per facet from each environment's base and tip colours                                               |
| `KelpStalks` (kelp forest giant kelp, tank kelp patch)                                   | giant kelp                                                                        | code-built templates                                                                                         | **reviewed and kept** ([render](pass023/kelp-reviewed.png)): see below                                                                                 |
| Pass 022 coral (soft coral, sea fans)                                                    | —                                                                                 | —                                                                                                            | already the coral library; it shares the vegetation surface                                                                                            |

### Why the giant kelp keeps its generator

The giant kelp already has every feature the brief asks for:

- an anchored, rooted holdfast;
- long, gently wandering stipes;
- broad, tapered blades on short stalks;
- gas bladders;
- a canopy at the surface;
- a coherent vertical silhouette.

Its seven templates are parametric in height and stipe count, matched to the forest's depth. They
are tied to the forest's travelling-wave sway shader (`kelpFlex`, `kelpHeight`) and its swimmer
push. Re-authoring them as fixed Blender meshes would lose that, so they stay. Recoloring or
re-authoring the kelp is a candidate for a follow-up.

## The library

- **seagrass:** a clustered tuft of narrow, tapered blades with a V-folded cross-section (a raised mid-rib), arching outward and varied in height. **seagrassShort:** lower and more arching. **meadowBlade:** a few long ribbon blades.
- **caulerpa:** a creeping stolon with upright fronds carrying paired, upturned pinnae: a green feather.
- **redAlga:** a dichotomously branching flat ribbon thallus from a holdfast, with pale tips.
- **halimeda:** branching chains of flat, faceted kidney-shaped segments.
- **strapAlga:** a branching holdfast, a short stipe and one broad, ruffled, arching blade. **bushyAlga:** a stipe forking into fine tapering fronds.
- **Anemones:**
  - **hostAnemone:** a pedestal, an oral disc and a crown of tapered tentacles.
  - **anemoneColumn and anemoneCrown:** the kelp-forest and Antarctic anemone.
- **Size:** three variants per plant kind; 130 to 1,900 triangles per plant, and 2,800 for the host anemone (it was 58,000).
- **Colour:** olive, sea and emerald greens; golden-brown strap algae; muted reds; cream-green tentacles with magenta tips. Clean colour blocks on the mapless surface, matte.

## Motion

The existing shared systems are kept:

- **Plants:** `plantMotion`, with an anchored base and tips that move most. Each plant has its own phase from its placement, and its own frequency and amplitude by species. The motion is slow and gentle.
- **Host anemone:** `anemoneMotion`, with zero flex at and below the oral disc, growing towards the tips. The phase follows each tentacle's bearing and reach, so neighbouring tentacles move together with a slight offset.
- **Large algae:** `sway`, zero at the holdfast.
- **Clownfish:** the host's anchor, escape directions and the fish's behaviour are unchanged.

## Evidence

- [Plant library](pass023/plants.png), [anemones](pass023/anemones.png), [large algae](pass023/large-algae.png).
- [In the aquarium and the outer reef](pass023/in-game.png): the clownfish in the new host anemone, seagrass, caulerpa and red algae beds, and outer reef seagrass.
- Checked on SwiftShader only, with no console errors.
- The kelp forest, sea cave and Antarctic garden were checked by unit tests, not walked in the browser.

## Known limits

- The kelp-forest and Antarctic anemone crowns still turn as a whole (their existing instanced animation), rather than bending tentacle by tentacle like the host anemone.
- The host anemone's orange column reads a little like a pot when seen from the side.
