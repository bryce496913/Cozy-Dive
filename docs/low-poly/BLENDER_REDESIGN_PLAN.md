# Blender low-poly redesign — style review and pass plan

The official visual style is **faceted low-poly stylized realism**, following the reference
whale, penguin, dolphin, seal and shark: deliberately faceted geometry, clean colour regions,
recognizable anatomy, strong silhouettes and natural movement. [LOW_POLY_ART_DIRECTION.md](../LOW_POLY_ART_DIRECTION.md)
remains the art direction. This page records how it is now implemented: **every model is authored
in Blender**, one ordered pass at a time.

## Review of existing standards and pipeline: conflicts found

| Where                                            | Conflict with the official style                                                                                                                                                                                                                               | Resolution                                                                                                                                                                                                                                                                     |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Migration Passes 017–021                         | The creatures were rebuilt in the new style, but as **TypeScript geometry builders** (`src/creatures/lowPoly/`, `src/fish/lowPoly/`). The asset loader intercepts their GLB paths and generates them. The direction now is that models are created in Blender. | Each creature is re-authored in Blender to the **same runtime contract** (root and pivot names, `Body`/`Body_LOD1`, morph names, axis, target size), and the loader reads its GLB (`BLENDER_LARGE_CREATURES`). Generated builders stay as fallbacks until each one's own pass. |
| Pass 109 (`tools/art/pass109/`)                  | Imported the shipping high-detail GLBs into `.blend` sources. These are editable but are the old stylized-realism models, not the new style. Its small-resident draft failed visual review and was rolled back.                                                | Superseded. New sources live in `tools/art/lowpoly/sources/`, authored from designed sections and outlines with the toolkit below.                                                                                                                                             |
| `tools/art/v07/standards.json` and `cozy_art.py` | The V0.7 PBR templates require base, normal and ORM texture maps and "hero" texture tiers.                                                                                                                                                                     | Not used for low-poly assets: flat vertex-colour palettes, no image maps (the art direction forbids photographic or noisy maps).                                                                                                                                               |
| Runtime `AssetValidation`                        | Demanded decoded PBR textures on every GLB `Body` that was not code-generated, so a Blender low-poly GLB was rejected and silently replaced by a fallback. Found in this pass's in-game check.                                                                 | Blender low-poly creatures have their own branch: vertex colours required, no maps, `flatShading` on.                                                                                                                                                                          |
| Tests from V0.7/V0.8 (Passes 067/092)            | Assert the old dense assets: more than 5,000 triangles, KTX2 textures, a distance level under 20% of the body, a "Pass 092 build" stamp.                                                                                                                       | For the Blender low-poly creatures these are replaced by the low-poly contract in `tests/lowpoly-benchmark.test.ts`. The remaining assets keep their checks until their pass.                                                                                                  |
| Distance levels                                  | Earlier assets carry a decimated `Body_LOD1`.                                                                                                                                                                                                                  | The art direction requires the silhouette and identity at every distance: a low-poly creature keeps one designed mesh for both levels (it is already light).                                                                                                                   |

## Blender toolkit

`tools/art/lowpoly/lowpoly.py`:

- **`loft`:** one continuous body through designed cross-sections. Each ring is a station where anatomy or a colour boundary changes, with a pointed or capped nose and tail.
- **`fin`:** closed, tapered fins and flippers from designed outlines, thick at the root and thin at the edge.
- **`build_object`:** flat-shaded faces, each coloured from the species palette by anatomy, scaled to the target size.
- **`add_morph`:** shape keys built from each animal's own propulsion, with default weights at rest.
- **`export`:** the standard GLB settings, without morph normals.

`tools/art/lowpoly/qa_views.py` renders the required three-quarter, side, front and top views.

## Pass plan (the requested list)

| Pass                         | Models                                                                                                                                                       | Status              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| B1: style benchmarks         | Humpback whale, emperor penguin, harbour seal, blacktip reef shark                                                                                           | Done                |
| B2: small and rare creatures | The rare libraries, Spanish shawl (opaque, fewer cerata), crabs, spiny lobster, sea butterfly, Antarctic krill, giant isopod                                 | Done                |
| B3: polar animals and rays   | Weddell seal, Weddell seal pup, Adélie penguin, polar bear, spotted eagle ray (spots), reef manta ray, bat ray, each ray with a wing stroke                  | Done                |
| B4: sharks                   | Whitetip reef shark (white tips), leopard shark, nurse shark, great hammerhead, scalloped hammerhead, whale shark                                            | Done                |
| B5: other large animals      | Green sea turtle (solid head), ocean sunfish, California sea lion, leopard seal, killer whale                                                                | Done                |
| B6: fish and anchored life   | Firefish (thinner dorsal), seahorse (opaque, eyes), frogfish (closed mouth and body), moray eel, bumphead parrotfish (beak and nose), lionfish (opaque body) | Done (moray in B6b) |
| Later                        | Spiny lobster den and antennae, the remaining code-built small shapes, then coral, plants, rocks, props and office                                           | Planned             |

Each pass:

- authors its models in Blender;
- renders the four QA views;
- checks them in the live game at their intended scale;
- keeps every identity, sighting, save, collection and behaviour contract;
- keeps the shared download budget;
- stops for visual approval.

## B1 results

- Sources: `tools/art/lowpoly/sources/*.blend`. Script: `tools/art/lowpoly/benchmark_creatures.py`.
- Size: 268 to 340 triangles each, 11 to 24 KB per GLB after compression. The old dense files were 400 KB or more.
- QA views: [qa-four-views.png](blender-benchmark/qa-four-views.png). In the aquarium as tank miniatures: [in-aquarium.png](blender-benchmark/in-aquarium.png).
- Propulsion:
  - the whale's flukes beat up and down;
  - the penguin rows with its flippers;
  - the shark and seal sweep side to side.
- Known limits:
  - Rendering was checked on SwiftShader only.
  - The benchmark sits below the art direction's provisional large-creature triangle range (600–2,500). That range is "a starting range, not a cap", and the reference models are similarly light. Adding geometry only where it improves the silhouette is a decision for review.

## B2 results

- **Rare libraries** (`rare-minis.glb`, `reef-minis.glb`): every animal is re-authored in Blender with the same node names, sizes, morphs and axes. The wild animals, album cards and aquarium miniatures all update together. File sizes: 73 KB (was 405 KB) and 139 KB (was 299 KB).
- **Small shapes:** the cave, kelp and ice systems build these synchronously. They are now Blender meshes exported to `src/creatures/lowPoly/blender/smallMeshes.ts`, served through the existing functions (`crabBody`, `krillShape`, `seaButterflyShape`, `isopodGeometry`, `spinyLobsterBody`, `spanishShawlGeometry`):
  - each keeps its orientation, base on y = 0, largest dimension and attribute contract;
  - the earlier code shapes remain, as `…Coded`.
- **Spanish shawl:** it has fewer, stronger cerata and is opaque. Its wild nudibranchs and its `kelp-minis.glb` node (rebuilt through the Pass 102 pipeline) now share one source.
- **QA:** [rare creature views](blender-b2/qa-rare.png), [small creature views](blender-b2/qa-small.png), [as the album draws them](blender-b2/in-album.png).
- **Known limits:**
  - The spiny lobster's antennae are still the cave's separate, animated code mesh.
  - The lobster's dark den opening from the review list is not part of this pass.
  - The other code-built small shapes (urchin, brittle star, sea cucumber, sea spider and others) remain for a later pass.
  - The cave and ice scenes themselves were not walked in the browser; their geometry contracts are covered by unit tests.

## B3 results

- **Models:** Weddell seal, Weddell seal pup, Adélie penguin, polar bear, spotted eagle ray, reef manta ray and bat ray are authored in Blender by `tools/art/lowpoly/benchmark_creatures.py`, with sources in `tools/art/lowpoly/sources/`. They keep the same root names, `Body`/`Body_LOD1`, stroke morphs and target sizes.
- **Identity:**
  - **Weddell seal:** dark slate back with pale blotches and a short, rounded head.
  - **Weddell seal pup:** its own proportions (a big head on a short, plump body) and a soft grey-brown coat, rather than a scaled-down adult.
  - **Adélie penguin:** white eye-ring, short beak and pink feet.
  - **Polar bear:** ears, four legs and big paws.
  - **Spotted eagle ray:** a projecting snout and raised white spots.
  - **Reef manta ray:** cephalic lobes and pale shoulder patches.
  - **Bat ray:** a raised head with eyes on top.
- **Propulsion:**
  - **Seals:** the hind flippers scull side to side.
  - **Adélie penguin:** rows with its flippers.
  - **Polar bear:** the front paws paddle fore and aft, and the hind legs trail.
  - **Rays:** beat their wings up and down, the tips moving most.
- **Size:**
  - 138 to 374 triangles per mesh (the bat ray and manta are the lightest), 7 to 26 KB per GLB.
  - The Weddell seal pup and the bat ray previously had no file of their own; they now load their own GLBs.
- **QA:** [four views](blender-b3/qa-four-views.png) and [as tank miniatures in the aquarium](blender-b3/in-aquarium.png).
  - All seven load as their Blender meshes, with no fallback and no console errors.
  - Checked on SwiftShader only.
- **Superseded checks:** the Pass 092 build stamp for the polar bear and both rays, the eagle ray's baked marking texture and the manta marking-density check. These are replaced by the contract in `tests/lowpoly-benchmark.test.ts`.
- **Known limits:**
  - Each spot and patch is a flat facet colour, so its edges follow the facets.
  - Triangle counts sit below the art direction's provisional large-creature range, as in B1.

## B4 results

- **Models:** the whitetip reef shark, leopard shark, nurse shark, great hammerhead, scalloped hammerhead and whale shark are authored in Blender, through one shark builder in `benchmark_creatures.py` that is reshaped per species. They keep the same roots, `Body`/`Body_LOD1`, side-to-side tail stroke and target sizes.
- **Identity:**
  - **Whitetip reef shark:** white tips on the dorsal fin and the upper tail lobe, and a slimmer body.
  - **Leopard shark:** tan, with dark saddles and spotted fins; a long tail with a small lower lobe.
  - **Nurse shark:** broad, flattened head with barbels; two rounded dorsal fins set well back; a long tail with no lower lobe.
  - **Great hammerhead:** a tall sickle-shaped first dorsal fin, and a wide cephalofoil (the hammer-shaped head) with a nearly straight front edge and eyes at its tips.
  - **Scalloped hammerhead:** a notched (scalloped) cephalofoil, a lower dorsal fin, and dark pectoral-fin and lower-tail tips.
  - **Whale shark:** broad, flat head with a wide mouth, and pale spots modelled across the back.
- **Size:** 160 to 310 triangles per mesh, 22 to 41 KB per GLB. The scalloped hammerhead previously had no file of its own; it now loads its own GLB.
- **QA:** [four views](blender-b4/qa-four-views.png) and [as tank miniatures](blender-b4/in-aquarium.png).
  - All six load as their Blender meshes, with no console errors.
  - Checked on SwiftShader only.
- **Superseded checks:**
  - the Pass 092 stamps for the whale shark and leopard shark;
  - the whale shark's baked marking texture.

  The Pass 084 test that every shark has its own body plan is kept. It now treats a station without vertices as zero depth.

- **Known limits:**
  - The leopard shark's saddles follow the facets.
  - The great white shark and the blacktip are not part of this pass; the blacktip was already done in B1.

## B5 results

- **Models:** the green sea turtle, ocean sunfish, California sea lion, leopard seal and killer whale are authored in Blender. They keep the same roots, `Body`/`Body_LOD1`, stroke morphs and target sizes.
- **Identity:**
  - **Green sea turtle:** a solid, rounded olive head on a short neck (no gaps or see-through parts); a domed carapace in two scute tones over a pale plastron; four flippers.
  - **Ocean sunfish:** a tall, flattened disc ending in the clavus (its stub tail fin), with long dorsal and anal fins, a round eye and a small mouth.
  - **California sea lion:** a sleek brown body with a distinct neck, a pointed muzzle, external ears and long foreflippers.
  - **Leopard seal:** a long body and a big head, silver-grey above and pale below, with dark spots.
  - **Killer whale:** a tall dorsal fin, white eye patch, chin, belly and flank sweep, a grey saddle and pale fluke undersides.
- **Propulsion:**
  - **Turtle:** beats its flippers up and down.
  - **Sunfish:** sculls its dorsal and anal fins together, side to side.
  - **Sea lion:** "flies" with its foreflippers, sweeping them down and back. This sets it apart from the true seals.
  - **Leopard seal:** sculls side to side with its hind flippers.
  - **Killer whale:** beats its flukes up and down.
- **Size:** 111 to 144 triangles per mesh, 9 to 17 KB per GLB.
- **Tank:** the turtle is now built to its full 2.15 m design length, which is larger than the old model. Its hatchling's tank scale goes from 0.25 to 0.19, so it stays inside its swimming envelope at the size it was before.
- **QA:** [four views](blender-b5/qa-four-views.png) and [as tank miniatures](blender-b5/in-aquarium.png).
  - All five load as their Blender meshes, with no console errors.
  - Checked on SwiftShader only.
- **Known limits:**
  - Patches such as the killer whale's saddle follow the facets.

## B6 results

- **Script:** `tools/art/lowpoly/fish_anchored.py`. Source: `sources/fish-anchored.blend`. Generated mesh data: `src/fish/lowPoly/blender/fishMeshes.ts`, with the same unindexed, flat-shaded contract as the B2 small creatures. These animals are built synchronously in code, so their Blender meshes ship as data rather than GLBs.
- **Core fish** (`coreFishGeometry`):
  - **Firefish:** a tall, thin first dorsal fin (the "thinner dorsal"), a yellow face, a white body flushing to flame red, and a swept tail.
  - **Bumphead parrotfish:** a heavy body, a pale forehead hump, a closed beak of fused pale plates (the "beak and nose"), and a pale face.
  - Both rest meshes are scaled by the design length and take the same stroke and fin poses as every other core fish.
- **Seahorse and frogfish** (`anchoredFishGeometry`): every part is authored in its pivot's coordinates, so the controllers pose them unchanged.
  - **Seahorse:** solid, closed volumes with no paper-thin sheets, ringed trunk bands, a coronet, and large dark eyes in pale rings.
  - **Frogfish:** a round, closed body with the mouth shut by a lip line, mottled skin, big eyes, webbed "hand" fins and a lure bulb.
  - The earlier code parts remain as `anchoredFishGeometryCoded`.
- **Lionfish** (`lionBody`):
  - **Body:** a closed, faceted body lofted through the same `LION_PROFILE`, so the instanced spines and pectoral fans stay seated.
  - **Markings and fins:** forward-slanting maroon and cream bars, solid spotted soft fins, eyes in red rings, banded brow tentacles and jaw tabs.
  - **Size:** it replaces a 10,000-vertex loft with 384 triangles.
  - The earlier body remains as `lionBodyCoded`.
- **QA:** [four views](blender-b6/qa-four-views.png) and [in the aquarium](blender-b6/in-aquarium.png), showing the seahorse on its fan and the frogfish on its rock, with the new firefish swimming past.
  - No console errors.
  - Checked on SwiftShader only.
  - The parrotfish and the cave lionfish were checked by unit tests and the QA views, not walked to in the browser.
- **Not in this pass: the moray eel (B6b).** Its body is a tube deformed along its path in the vertex shader, and its head and jaw carry the authored body skin. Re-authoring it needs that shader contract kept, so it gets its own pass.

## B6b results: moray eel

- **Source:** `tools/art/lowpoly/fish_anchored.py`; the moray meshes are in `fishMeshes.ts` as `BLENDER_MORAY_MESHES`.
- **Body:** a faceted 8-sided olive tube and darker olive dorsal fin, authored in the tube's own space (the cross-section in x/y, z the position along the body). The vertex shader still bends it along the moray's path through `morayT`, so the den, emergence and retreat behaviour and its safety checks are unchanged.
- **Head and jaw:** authored in the same head and hinge frames, with:
  - faceted skin in one olive colour, like a giant moray: a darker back, a slightly paler throat and belly, and no pattern (changed after review; the blotched snowflake skin read as a checkerboard);
  - ringed eyes, nostril tubes, gill openings, a dark palate and teeth.
- **Shading:** the procedural shader mottle, which drew noise over the colours, is removed. Both moray materials are flat-shaded.
- **One moray everywhere:** the moray nodes of `anchored-life.glb` (`MorayBody`, `MorayDorsal`, `MorayHead`, `MorayJaw`) are replaced at load time with the same Blender meshes, the way the seahorse and frogfish parts are. So these all match:
  - the aquarium's deforming body;
  - the tank-baby moray;
  - the album card.

  The head and jaw keep each node's place and extent, and the old texture is no longer applied to the head.

- **Size:** about 1,070 triangles in all. The old library body alone was 15,500.
- **QA:** [part views](blender-b6b/qa-four-views.png) and [in its den in the aquarium](blender-b6b/in-aquarium.png).
  - No console errors.
  - Checked on SwiftShader only.
  - The tank-baby moray and the album card were not opened in the browser.

## B7 results: remaining small creatures, the lobster's antennae and den

- **Script:** `tools/art/lowpoly/small_b7.py`. Source: `sources/small-b7.blend`. Generated data: `src/creatures/lowPoly/blender/smallMeshesB7.ts`, with the same contract as the B2 small creatures.
- **Creatures:** each keeps its code shape's bounds (largest dimension, footprint centre and resting height), so instancing, tank sizes and resting heights do not change. Every earlier function remains as `…Coded`.
  - Antarctic sea urchin: a purple test bristling with faceted spines.
  - Brittle star: a disc with five banded arms.
  - Sea cucumber: a lumpy body with paler papillae.
  - Antarctic scallop: a fan-shaped, ribbed upper valve with a scalloped rim over a pale lower valve, hinge "ears" and a row of small blue eyes in the gap ([views](blender-b7/scallop.png), redone after review).
  - Sea pen: a stalk with paired orange leaves.
  - Salp: a banded, pale barrel with its orange gut.
  - Bat star (the kelp sea star): a five-armed star.
  - Cleaner shrimp: red with a white back stripe, white whips and legs.
  - Comb jelly: a pale oval with eight comb rows.
- **The lobster's antennae:** spiny, dark basal segments and long banded whips, in the same pivot frame. The cave's sweep animation is unchanged.
- **The lobster's den** (from the review list, "a dark den opening"): a faceted rock hood over a black hole running back into the rock, with stones round the mouth. It keeps the same frame (mouth at z 0, floor at y 0) and size (`DEN`).
- **Superseded check:** the V0.7 Pass 068 "smooth-shaded, not faceted" test now lists these shapes as faceted on purpose, like the B2 ones.
- **QA:** [part views](blender-b7/qa-views.png) and [as the album draws them](blender-b7/in-album.png).
  - The album showed all 115 sightings with no console errors.
  - Checked on SwiftShader only.
  - The cave and ice scenes were not walked in the browser.
- **Still code-built:**
  - the animated octopus, sea spider, ribbon worm, colossal squid and jellyfish;
  - the coral-like glass sponge, soft coral and feather star;
  - smaller shapes such as the purple urchin, Christmas tree worms, sea angel, krill swarm instances and encrusting life.

## Later: large creatures with their own body plans

The sharks and rays from B1, B3 and B4 have been redesigned, and the great white joined them. See [the pass report](../astra/large-creatures/README.md). The humpback and killer whale followed, with the minke, in [the whale pass](../astra/large-creatures/whales.md), and the four seals and the sea lion in [the seal pass](../astra/large-creatures/seals.md), and the two penguins, the turtle and the sunfish in [the fourth pass](../astra/large-creatures/divers.md), and the sea otter and polar bear in [the fifth](../astra/large-creatures/otter-bear.md). The bottlenose dolphin and western gull, kept outside the large-creature list, followed in [the sixth](../astra/large-creatures/dolphin-gull.md).
