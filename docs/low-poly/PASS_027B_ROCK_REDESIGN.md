# Pass 027B — Smooth low-poly rocks, stone formations and natural terrain

**Status:** implemented on `codex/pass-027b-rock-redesign`. **Human visual approval: pending** (the project owner has not yet inspected these results). All renders are SwiftShader (software WebGL) in headless Chromium; no real-GPU measurements were possible in this environment.

## 1. Confirmed causes of the harsh rocks

Audited on `main` (after Passes 024a–c, 026 and 027A):

1. **Code-built rocks were tiny convex hulls.** `createRockGeometry` profiled an icosphere, then (Pass 024c) kept only 11–26 "broad plane" points per family and drew their convex hull: 12–80 triangles, so every rock was a shard of a few long triangles meeting in sharp points. Limestone did the same with its bedding-cut points.
2. **Every rock and terrain material was flat-shaded** (`rockMaterial`, `naturalMaterial`, `facetMaterial`, `HabitatSurface.material`, the outer, crevice and sand materials), so lighting outlined each triangle.
3. **Per-face colour blocks.** Code rocks took a tone per face by facing (lit tops 0.96, undersides 0.66, strata ±0.04), so neighbouring faces jumped by up to 30% in value. Terrain (`facetTerrain`) took each triangle's mean vertex colour, which turned smooth gradients into a triangle mosaic.
4. **The authored formations were collapse-decimated.** `facet_rocks.py` (Pass 024) collapsed every GLB formation (tank rocks and habitat massifs, reef ridge and bommie, outer, kelp and cave rocks) to a fixed facet count, saved it unwelded (three vertices per triangle) with flat normals, and coloured each facet by facing. Collapse decimation on that budget produced fans of long thin triangles (clearly visible on the reef ridge and the east massif).
5. **No designed shape families.** All code families came from one icosphere with small profile tweaks, so there was no designed boulder, shelf, layered stone, pillar, mound or arch.

Lowering triangle counts or switching on smooth shading alone would not have fixed this: the hulls had too few, too sharp planes, and the GLB meshes were unwelded, so smooth shading would have had nothing to share.

## 2. Art direction

`docs/LOW_POLY_ART_DIRECTION.md` now has a **Geology: soft stylized low-poly stone** section, which supersedes the flat-facet rock treatment of Passes 024a–c. It covers shape-first designed families, smooth shading over broad planes, one dominant matte colour per world with a smooth tone field, the stone/coral/plant/animal hierarchy and provisional budgets. Ice keeps its crisp facets, and the wreck keeps its faceted steel. The creature and coral directions are unchanged.

## 3. The rock library (new)

- **Source:** `tools/art/lowpoly/rocks/rock_library.py`, run with Blender's Python (`bpy`). It writes the editable `tools/art/lowpoly/sources/rock-library.blend` and the runtime `src/environment/shared/rockMeshes.ts`.
- **Runtime:** `src/environment/shared/RockLibrary.ts` decodes each stone once, gives it smooth area-weighted normals, and colours a smooth per-vertex tone field either with a world palette (`ROCK_PALETTES`) or as a neutral light multiplier under a world's tinted material. It also caches each variant's convex hull for colliders.
- **Design method:** each family is a set of broad weathered planes in designed ranges (top, sides, shoulders, lower faces, base). A soft minimum (log-sum-exp) blends them, so the planes meet in rounded worn edges; this is the reference look of planes with soft bevels. Families then add their own structure:
  - layered stone and shelves get irregular bedding layers with soft steps and grooves;
  - mounds fuse three or four soft-planed lobes;
  - pillars taper and lean;
  - arches are a thick, rocky band over a rounded opening;
  - wall sections are a soft-planed relief with bedding.

  There is no random vertex displacement beyond a 2.5% low-frequency weathering, and no shared sphere-plus-seed shapes. Every stone sits on a flat base at y = 0.

- **Families (10) × variants (4) × tiers (2) = 80 meshes:** rounded boulder, layered stone, chiselled boulder, broad/flat boulder, shelf, pillar, pebble, low mound, arch, wall section.
- **Budgets (near / far):**

  | Family    | Near  | Far |
  | --------- | ----- | --- |
  | Rounded   | 360   | 120 |
  | Layered   | 1,100 | 360 |
  | Chiselled | 380   | 130 |
  | Boulder   | 420   | 140 |
  | Shelf     | 420   | 150 |
  | Pillar    | 460   | 160 |
  | Pebble    | 84    | 40  |
  | Mound     | 900   | 300 |
  | Arch      | 1,100 | 380 |
  | Wall      | 1,200 | 420 |

  Both tiers are decimated from one shaped source, and their dimensions agree within 6% (tested).

## 4. Integration

### Code-built rocks

`createRockGeometry` is the single entry point for the kelp boulders and cobbles, cave boulders and visitors' rocks, outer reef rocks and clusters, crevice, ice dropstones, hardscape and procedural tank reef. It now draws a library stone of the matching family, with the variant chosen by the seed.

- **Fit:** the stone is fitted exactly to the box of the rock's accepted envelope, so every placement, footprint and height is unchanged.
- **Normals:** they are recomputed after fitting, so stretching never shades harshly.
- **Collider:** the stone's own convex hull, cached per variant and mapped through the same fit (about 1.1 ms per rock against about 1–2 ms before). The aquarium templates (`'full'`) keep the accepted envelope as their collider, and their stone is clipped inside it.
- **Tiers:** hero rocks (detail 3) and the templates use the near tier; everything else uses the far tier of the same stone.

### Limestone

`limestoneGeometry` cuts the library stone with the same bedding planes as before and keeps the mesh softly shaded, where it used to draw the cut points' hull.

### Authored formations

`tools/art/lowpoly/rocks/soften_rocks.py` re-authors the shipped formations in Blender from `dump_rocks.mjs` output, and `swap_rocks.mjs` writes them back. The swap script has a new indexed path that keeps the authored smooth normals and vertex colours. The editable source is saved as `tools/art/lowpoly/sources/rocks-soft.blend`. Each formation:

- **Fuse:** is voxel-remeshed to fuse the unwelded Pass 024 facets, which have T-junctions. A formation with a creature home is instead subdivided on its own topology.
- **Relax:** is relaxed with volume preserved.
- **Bound:** is pulled back to within 3 cm of the accepted surface (habitat massifs, ridge and bommie: corals, perches and anchors) or 5% of its size (free rocks).
- **Decimate:** is collapse-decimated to its budget, with each distance level decimated from the same relaxed source.
- **Colour:** gets a smooth tone field in a darker, restrained per-world stone palette. Hollows darken slightly and sunlit tops take a faint algae or silt tint; the field is averaged over neighbours, so there are no spots.

**The moray den** in `Habitat_Rock_WestMassif` is pinned: a vertex group keeps relax and decimation away from it, and a guard keeps the open tunnel span clear. Its walls measure exactly as accepted: 52% of radial rays meet stone within 0.55 m, the same as `main`.

### Terrain

`softTerrain` replaces `facetTerrain` for natural surfaces: sand, seabeds, cliffs, walls, tunnels, cave walls, ceilings and mouth arches.

- It keeps the same vertices, so colliders, anchors and passages are unchanged.
- It keeps the smooth vertex colours instead of triangle means.
- It welds smooth normals across coincident positions, then keeps a 25% hint of each face's own normal (`TERRAIN_FACET_HINT`). That leaves a broad polygonal character on large walls, which the brief asks for, without outlining triangles.

`terrainSurface(g, material)` chooses the treatment. Ice is marked `hardFacets` and keeps the Pass 024b facets; the shipwreck model keeps `facetTerrain`.

### Materials

`rockMaterial`, `naturalMaterial`, `facetMaterial` (default), `HabitatSurface.material`, the outer reef rock and sand, crevice, tank sand and tank limestone arch are all smoothly shaded now.

## 5. Showroom and evidence

`rock-showroom.html` (with `src/benchmark/rock/showroom.ts`) is a development-only page built like the coral showroom, and is included in the benchmark build. Its views:

- `library`, `far` and `family&f=…`: every family and variant, near and far, and uncoloured;
- `palettes`: one stone per family in each world palette;
- `benchmark`: the five quality-gate assets (boulder, coral-bearing foundation, layered shelf, cluster, cave wall section);
- `reef`: an integrated foundation with approved coral, supporting stones, vegetation and open sand;
- `runtime`: the game's code-built rocks.

Each view can be shown with studio or underwater light, and from the front, side, top, three-quarter or close.

Evidence renders are in `docs/low-poly/pass027b/`:

- `rocks-before-after.jpg`: the legacy code-built rocks against the new ones, the integrated reef and the benchmark;
- `tank-before-after.jpg`: east massif and reef ridge in game;
- `kelp-before-after.jpg`, `cave-before-after.jpg`, `wreck-before-after.jpg` and `ice-before-after.jpg`: the standard world views;
- `library.jpg` and `benchmark.jpg`: the library and the quality gate under underwater light.

## 6. Collision and habitats

- **Code-built rocks:** colliders are the drawn stone's hull, so there are no invisible walls (every hull plane touches the stone, tested) and every drawn vertex is inside (0.5 mm float tolerance).
- **Aquarium templates:** they keep their accepted envelope colliders, with the drawn stone clipped inside.
- **GLB formations:** their `COLLIDER_*` hulls are untouched, and the visual surface stays within 3 cm (habitat) or 5% (free rocks) of the accepted one.
- **Tests:** the moray den, the host anemone's seat, the reef school containment, the generated aquarium colliders, the hardscape's convex support and every habitat test pass.
- **Measurement change:** two tests counted vertices near a feature, which penalises any lighter or smoother mesh of the same surface. They now measure the surface itself with raycasts. The anemone seat uses the rock height under it; the den walls use radial rays, at the accepted den's measured 0.52.

## 7. Performance (SwiftShader, same harness views as before)

| View            | Triangles before → after                                                       | Draw calls before → after |
| --------------- | ------------------------------------------------------------------------------ | ------------------------- |
| Kelp 0 / 1 / 2  | 2,327,237 / 2,415,957 / 2,388,501 → 2,468,431 / 2,557,151 / 2,529,695 (+6%)    | 28 / 34 / 28 → unchanged  |
| Cave 0 / 1 / 2  | 973,588 / 1,035,252 / 1,000,052 → 1,033,526 / 1,095,190 / 1,059,990 (+6%)      | 36 / 50 / 36 → unchanged  |
| Ice 0 / 1 / 2   | 1,712,845 / 1,870,909 / 1,768,564 → 1,713,559 / 1,871,623 / 1,769,278 (+0.04%) | 45 / 61 / 37 → unchanged  |
| Wreck 0 / 1 / 2 | 1,468,764 / 1,575,344 / 1,598,265 → 1,473,176 / 1,579,756 / 1,602,677 (+0.3%)  | 27 / 50 / 43 → unchanged  |

The outer reef harness views depend on which visitors are passing at capture time (the before run's second view also caught the world before it was ready), so they are not compared here.

The kelp and cave increase (about 6%) comes from the hero boulders, which now use the near tier of the library stone instead of 12–80-triangle hulls. Draw calls, materials and geometry counts are unchanged: the rocks still merge into the same meshes.

Asset sizes went down by 0.66 MB in total:

| Asset                  | Before  | After   |
| ---------------------- | ------- | ------- |
| `reef-habitat.glb`     | 4.00 MB | 3.43 MB |
| `reef-benchmark.glb`   | 1.15 MB | 1.04 MB |
| `reef-environment.glb` | 5.39 MB | 5.36 MB |
| `reef-outer.glb`       | 0.39 MB | 0.37 MB |
| `geology.glb`          | 172 KB  | 162 KB  |

Visual triangles in the reef GLBs went down too (habitat 536,771 → 502,408).

## 8. Tests

- **New:** `tests/rock-library-027b.test.ts`. For every family and variant it checks determinism, index and attribute validity, finite positions, unit normals, welding, budgets, seating and centring, and that the far tier keeps the same dimensions. It also checks the smooth tone field (no per-triangle noise), restrained palettes, distinct variants, family proportions (shelf, mound, pillar, open arch), the cached hulls, code rocks using the library with smooth shared normals, near and far tier selection, limestone bedding faces, and that every shipped formation is welded and smoothly shaded.
- **Updated:** the Pass 024 flat-facet requirements (rock material and natural families flat-shaded; terrain and kelp, cave and wreck surfaces flat; 12–80-triangle hulls with vertices on the collider) now encode the new direction. They still check determinism, map-free materials, budgets, and collider containment and contact. Soft terrain tests cover shape preservation, smooth colours, welded normals, the facet hint and ice staying faceted.
- **Manifest:** `public/assets/manifest.json` was regenerated with `tools/art/inspect_assets.py`. It still checks that the six tank rock levels stay inside the Pass 014 hulls.

## 9. Known limitations

- **Formations re-authored, not redesigned:** the authored habitat massifs, ridge and outer, kelp and cave rocks keep their accepted silhouettes because they carry colliders, dens, perches and coral anchors. They were softened rather than redesigned into new library families; a deeper redesign would need new anchors and colliders.
- **Library arch and wall not placed:** they are in the library and showroom only. The game's arches (the tank limestone arch decoration, the cave and ice mouth arches) keep their geometry and only gain smooth shading.
- **Ridge crumples:** the reef ridge's voxel remesh of the old unwelded facets leaves a few small crumpled patches where the old fan of thin triangles was.
- **West massif distance levels:** they stay near their old size (about 6,245 triangles each, as before), because the pinned den region covers much of the massif.
- **Cost:** about 6% more triangles in the kelp and cave views (section 7).
- **Measurements:** browser checks are SwiftShader-only. No real-GPU frame times were measured.
