# Cozy Diver — permanent low-poly art direction

Low-poly migration Pass 015 supersedes the previous stylized-realism direction. Historical numbered passes remain records, not current art requirements. The migration numbering below is a new sequence and does not rename historical Passes 015–028.

## Geometry and shading

Build crafted, intentionally faceted forms with recognizable anatomy. Use deliberately positioned vertices, cross-sectional profiles, tapered continuous forms and purposeful topology. Large polygonal planes should explain anatomy and silhouette. Preserve continuous bodies wherever anatomy calls for them; attach fins, limbs and facial structures at believable roots with enough volume to read from multiple angles. Primitives are construction tools, not finished organic models: no disconnected sphere/capsule/cylinder bodies. Neither indiscriminate decimation nor random vertex displacement substitutes for design. Add geometry only when it improves silhouette, articulation or recognizable anatomy. Do not use a single generic body plan with recolored fins for species whose silhouettes differ.

Use flat shading or controlled flat/smooth normal combinations. Avoid photorealistic skin/scales/fur/rock/coral maps, noisy normal maps, excessive specularity, metallic effects and realistic imperfections. Preserve coherent silhouettes at near and far distances. LODs must preserve species identity and animation attachment points.

## Geology: soft stylized low-poly stone (Pass 027B)

Rocks, stone formations and natural terrain follow their own rule, which supersedes the flat-facet rock treatment of Passes 024a–024c. Creatures and coral keep their approved directions above.

- **Shape first.** Every stone is a designed form: broad weathered planes in designed ranges, meeting in softly rounded edges, on a flattened, slightly embedded base, with natural asymmetry. Families have their own profiles (rounded boulder, layered stone, chiselled boulder, broad/flat boulder, shelf, pillar, pebble, low mound, arch, wall section). A shelf is designed as a shelf, not a flattened boulder; a pillar is designed tall, not a stretched pebble.
- **Not** random hulls, crystals, shards, jagged origami, deformed cubes, clusters of intersecting spheres or aggressively decimated meshes. Low-poly does not mean sharp. Some angular geology is fine; it must not define the library.
- **Shading.** Smooth (or weighted) normals over broad planes: lighting reveals the geological form, not every triangle. Rock and terrain materials are not flat-shaded. Ice keeps its own crisp faceted identity, and man-made steel (the wreck) keeps its facets.
- **Colour.** One dominant matte stone colour per world, with close secondary tones in a smooth field: sunlit tops lighter, undersides and grooves darker, a few broad patches. Never per-triangle colour, harsh white or black facets, gloss or photographic maps. The palettes are in `src/environment/shared/RockLibrary.ts` (`ROCK_PALETTES`) and `tools/art/lowpoly/rocks/soften_rocks.py`.
- **Hierarchy.** Large stone masses set the landscape, coral gives colour and recognisable forms, plants give movement, animals give focus. Stone stays neutral and leaves bare surfaces and sand between colonies.
- **Structure** (Astra A10). Detail on stone comes from geology: beds, partings, joints, silt and stains, from the one description in `src/environment/shared/Strata.ts`. Give new stone materials `addStrata` with their world's geology rather than adding noise. Stone may be worn back from its built shape (`carveStrata`), never built out, and colliders are made first, so animals keep their room.
- **Budgets** (provisional): pebbles 24–100 triangles, small stones 50–200, standard rocks 120–400, large boulders 250–800, clusters 400–1,500, large reef foundations 800–3,000. Near and far tiers are decimated from one source and keep the silhouette, proportions and attachment surfaces.

## Man-made things

- **Built, not decorated** (Astra A11). Draw a made thing from the parts it is made of: a keyboard has keys, a tank has a hood with lids, an engine has cylinders, a chest has staves and nailed iron. Do not suggest them with a plain block or a texture.
- Keep facets flat, edges cut with one plane, and colours in clear blocks. Wear, rust and silt vary by area, never per triangle.
- Draw machinery inside the solid that stops the swimmer, and leave open any gap a swimmer fits through (0.56 m).
- On the wreck, new parts go in `WreckInterior.ts` or `WreckExterior.ts`. They join the scene after growth is placed, so coral keeps its homes and stays outside.

## Composition

- **One subject per place** (Astra A11B). Office: the tank and its prints. Outer reef: the sand channels between coral heads. Kelp: the lit lane between dark stems. Wreck: the hull's outline. Sea cave: the floor under the skylight. Antarctic: the ice ceiling and its bright openings. New work supports that subject or stays out of its way.
- Frame open water from its edges. Never plant in a lane, a channel or an animal's route.
- Light and water colour come first: change those before adding geometry.
- A small animal must be visible from its viewing spot in the scenery _as drawn_ (`src/discovery/DrawnScenery.ts`), not only past the collision hulls. Check all 22 with `validation/astra-composition.py --minis`.

## Creature readability

Astra A12 turned the Phase 2 seven-metre comparison into requirements. Each kind of animal is staged seven metres away in its own world, against the backdrop that suits it least, and compared with the same view without it. Differences are in OKLab; 0.035 counts as visible.

| Kind                                                                | Visible outline | Mean difference along the outline |
| ------------------------------------------------------------------- | --------------: | --------------------------------: |
| Large animals, and small ones coloured to be seen                   |    at least 45% |                    at least 0.050 |
| Small animals coloured like their water or their dark (camouflaged) |    at least 33% |                    at least 0.030 |
| Rare miniatures, from their viewing spots                           |    at least 70% |                    at least 0.070 |

- **Nothing glows.** No staged animal is more than 0.15 lighter than what is around it.
- **Light tells.** The same animal is measurably lighter inside a shaft of light than beside it, and passes in both.
- **Camouflage stays.** Never recolour a species, thin the fog or add a lamp to pass. Over pale sand and under bright ice an animal reads by being dark: leave it dark.
- The six cases to protect: rays on sand, sharks by cave walls, pale animals beneath ice, dark fish in the wreck, miniatures among coral, and fish crossing between shade and light.
- Animals take the water's light from `src/rendering/atmosphere/AnimalLight.ts`, set per world by `animals` in `src/config/waterProfiles.ts`. Copy an animal's material with `cloneAnimalMaterial`; a plain `clone()` loses it.
- Shafts are placed in `src/config/lightBeams.ts`, for the drawn beam and the animals crossing it alike.

Check with `python validation/astra-readability.py OUT`, which fails if any case misses. New species join its list with their hardest backdrop.

## Water

- **Water has a direction** (Astra A12B): brighter overhead, darker below. A roofed place darkens both ways.
- Fog and the open water behind it share one colour, `waterToward` in `src/rendering/deepFog.ts`. Anything meant to fade into the distance must use the scene's fog or take its light from the water behind it. Never paint a fixed blue.
- Set a place's water with `water`, `open` and `fogDensity` in `src/config/waterProfiles.ts`. Rerun the readability check after any change to them.

## Color

Use clear base, secondary and restrained accent regions following anatomical or structural boundaries. Markings must wrap the body volume and remain stable through movement; add geometry stations at hard marking boundaries when needed. Preserve species coloration through material groups, vertex colors or simple palette textures. Avoid random triangle colors. Each habitat may retain its atmosphere and palette while using the same modeling language. Materials should be matte or lightly satin with visible facet lighting, never wireframe outlines or noisy photographic texture.

## Motion

Biological movement remains realistic: fish propel through coordinated body/tail motion; rays use coordinated pectoral fins; whales and dolphins use dorsoventral tail strokes; sharks and eels use lateral waves; seals and sea lions use species-appropriate fore/hind flippers; penguins use flipper strokes; octopus arms flow independently; seahorses hover upright with small fins. Keep joints and deformations inside the authored mesh envelope, and do not stretch or detach markings. Preserve existing behavior, pause/reduced-motion support and stable observation positions. Low geometry counts do not justify rigid or robotic motion. Every revised model must keep its existing controller, morph targets, pivot names, LOD and contact bounds unless a geometry fit requires a matching controller correction.

## Provisional per-model triangle targets

| Class                     | Initial target                           |
| ------------------------- | ---------------------------------------- |
| Background schooling fish | 80–250                                   |
| Common close-view fish    | 150–600                                  |
| Special fish              | 250–900                                  |
| Small creatures           | 100–500                                  |
| Rare creatures            | 250–1,200                                |
| Large creatures           | 600–2,500                                |
| Major hero creatures      | Approximately 4,000 when justified       |
| Individual coral          | 100–1,000                                |
| Plant clusters            | 50–500                                   |
| Individual rocks          | 24–800 (see Geology)                     |
| Environmental props       | Based on size, visibility and repetition |

These are starting ranges, not caps. Measure visible instances, draw calls, transparent overdraw, materials, textures and animation CPU cost in the existing renderer before final budgets. Recognizable silhouettes take priority. Do not change card resolution, renderer, fog or gameplay to hide poor assets.

## Migration ownership

017: canonical common/schooling/individual fish foundation. 018: special, habitat-linked and showcase fish refinement (the user’s new Pass 018 brief supersedes the provisional invertebrate assignment). 019: large marine creatures. 020: small marine creatures and invertebrates. 021: rare, hidden and secret creatures (the user's Pass 021 brief supersedes the provisional coral assignment). 022: coral, anemone and sponge library. 023: rocks/terrain/ice/background and passages. 024: wreck, natural/artificial underwater props and aquarium decorations. 025: office/exterior and interactive objects. A shared asset has one owner; references in other habitats are integration tasks, not duplicate replacements. Pass 026 integrates all habitats, Pass 027 completes anatomical animation, Pass 028 verifies the full result. Assignments in the generated census are provisional until semantic review resolves mixed libraries/helpers.

Every replacement must preserve species/sighting/save IDs, wild/card/tank canonical identity, 2× large miniature scaling, collision clearance, den/perch/surface anchors, passage geometry and interaction contracts. Keep supported fallback geometry until its replacement and rollback are validated. Existing gameplay and assets remain unchanged in this documentation pass.

The official visual references establish deliberate facets, clean color blocking and recognizable anatomy. Species-specific anatomy takes precedence over matching one generic template.

See [inventory and baseline status](low-poly/BASELINE.md).

Pass 019's current roster, canonical ownership decisions and validation are recorded in
[the large-creature migration report](low-poly/PASS_019_VALIDATION.md).

Pass 020's semantic roster, contact contracts and validation are recorded in
[the small-creature migration report](low-poly/PASS_020_VALIDATION.md).

Pass 021's complete 31-identity roster, canonical reuse decisions and validation are recorded in
[the rare-creature migration report](low-poly/PASS_021_VALIDATION.md).

## Blender authoring (official)

Models in this style are authored in Blender (`tools/art/lowpoly/`), keeping each model's runtime
contract, and replace the generated TypeScript builders one reviewed pass at a time. Conflicting
earlier standards (V0.7 PBR texture templates, dense-asset tests, the texture-only runtime
validation) and the ordered pass plan are recorded in
[the Blender redesign plan](low-poly/BLENDER_REDESIGN_PLAN.md).
