# Astra phase 1

[Model, frame rate and loading pass](model-performance/README.md): every place loads faster and draws less, with weak props rebuilt

[Miniature creatures touch-up](miniatures/README.md): eight rebuilt, three repaired, four lightened

[Common fish polish](common-fish/README.md): markings redrawn on all 29

[Large creatures, pass 1: sharks and rays](large-creatures/README.md), [pass 2: whales](large-creatures/whales.md), [pass 3: seals and the sea lion](large-creatures/seals.md), [pass 4: penguins, turtle and sunfish](large-creatures/divers.md), [pass 5: sea otter and polar bear](large-creatures/otter-bear.md), [pass 6: dolphin and gull](large-creatures/dolphin-gull.md), [pass 7: tiger shark and batfish](large-creatures/tiger-shark.md)

[Final review, field album and regression](final-review/README.md): the closing pass

[Creatures in the finished environments](creature-baseline/README.md): the pre-Phase 3 pass redone, and the baseline to compare against

[Phase 5 performance, memory and loading](phase5-performance/README.md) · [Device checklist](phase5-performance/DEVICE_CHECKLIST.md)

[Phase 4 water, fog and depth](phase4-water/README.md)

[Phase 4 lighting and materials](phase3-lighting/README.md)

[Phase 3 environmental composition](phase3-composition/README.md)

[Phase 3 office, aquarium and shipwreck craftsmanship](phase3-craft/README.md)

[Phase 3 geological formations](phase3-geology/README.md)

[Phase 3 coral and sponge review](phase3/README.md) · [Illustrated PDF](phase3/reef-review.pdf)

[Phase 2B](phase2b/README.md) records the restored candy crab and revised swimming baseline.

See the [pre-Phase 3 habitat reference](pre-phase3/README.md) or [illustrated PDF](pre-phase3/Habitat-reference.pdf).
The final presentation pass included a [field album framing review](final-review/README.md#field-album).

See [Phase 2](phase2/README.md) for creature geometry, comparison sheets and the dense swim.

See [Phase 1B](phase1b/README.md) for the animated journeys, retained resources and targeted rendering results.

## A01 · Fixed views and asset audit

Baseline revision `a3789d0`. Each scene name opens its original capture. Counts include every pass in the sampled frame, including the office aquarium. Geometry and texture counts are renderer-wide live resources, so they include the resident tank and office. They do not measure bytes.

| View                                 | Calls | Triangles before | Triangles after | Geometries / textures | Visual finding                                                                                                                     |
| ------------------------------------ | ----: | ---------------: | --------------: | --------------------: | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Office](before/Office.png)          |   226 |        1,133,082 |       1,133,082 |              367 / 34 | The bright miniature reads against dark wood. The tank accounts for much of the work even at office scale.                         |
| [Aquarium](before/Underwater.png)    |   121 |        1,119,298 |       1,119,298 |              367 / 34 | The sand lane stays clear. Light shafts and pale haze reduce contrast around the distant school.                                   |
| [Outer reef](before/OuterWaters.png) |    81 |          496,564 |         496,564 |              462 / 90 | The entrance fade is still dark at zero simulation delta. See the [fully revealed reef](reef/OuterWaters.png) for normal lighting. |
| [Kelp forest](before/KelpForest.png) |    40 |        3,037,991 |       2,161,511 |              440 / 75 | Dense blades frame a clear lane. Whole-forest batches submitted distant and rear stalks even when invisible.                       |
| [Shipwreck](before/Shipwreck.png)    |   116 |        2,423,332 |       2,423,332 |              567 / 89 | Strong shaft silhouette. Rail and deck growth merge in shadow. Highest remaining triangle and geometry counts.                     |
| [Sea cave](before/SeaCave.png)       |    68 |        1,039,227 |       1,039,227 |              529 / 68 | The arch stands out against the light pool. Side walls and distant life are difficult to separate.                                 |
| [Under ice](before/UnderIce.png)     |    91 |        1,939,822 |       1,939,822 |              534 / 76 | Animals read clearly in the beams. The seabed fades almost completely into blue.                                                   |

### Asset families

The repository census (`tools/audit/low-poly-inventory.mjs`, output redirected outside the checkout) found 1,093 mesh entries across 63 GLBs. Totals include helpers, alternatives and collision meshes. They describe the library, not a frame. The inventory script has a historical revision label. The table uses current files.

| GLB family | Files | Mesh entries | File bytes | Triangle sum | Review                                                                                                                                        |
| ---------- | ----: | -----------: | ---------: | -----------: | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Fish       |    18 |          144 | 12,248,600 |      237,314 | Largest download family. Keep dynamic articulated parts and morph data independent of static visibility caching.                              |
| Creatures  |    38 |          109 |  7,515,920 |      281,451 | Anchored animals and visitors depend on rig, node and discovery contracts. Preserve the shared loader and animation owners.                   |
| Coral      |     1 |          102 |    833,748 |       88,082 | Acropora includes collision helpers. Keep collision detail separate from render budgets.                                                      |
| Ornaments  |     1 |          236 |    476,668 |       41,640 | Many nodes in one library. Preserve placement anchors, animated chest parts and shelter volumes.                                              |
| Reef       |     5 |          502 | 10,358,924 |    1,242,124 | Largest topology family. Environment and habitat libraries dominate bytes. Avoid keeping intermediate fitted geometry beside finished meshes. |

The census also found 478 direct construction sites, 428 in environment code. Indirect factories and generated meshes can serve multiple families. This audit covers families, not individual sign-off on every model or animation.

- **Rock, terrain, sand and ice** share shaped surfaces with collision and attachment queries. Keep their existing normals, silhouettes and ground heights. Wreck and ice merit the next spatial visibility measurements.
- **Coral, seagrass and kelp** reuse generated templates. Growth placement depends on support geometry, priority and occupancy. Only immutable input order can safely carry across visits.
- **Fish, large animals, small life and miniatures** use independent animation, tint, scale and interaction state. Static compaction would invalidate dynamic instance identities.
- **Office, furniture, tank equipment, ornaments and player decorations** combine a portal pass, authored props and editable instances. The placement preview needs one validity colour at a time.
- **Water, glass, snow, light shafts and passage effects** depend on transparency, fog and camera state. Preserve ordering and check these on hardware before reducing fill cost. Audio and UI are outside the 3D draw totals.

## A02 · Geometry, materials and visibility

- The seven kelp templates keep their shared geometry and shader. After holdfast attachment, each stalk gets a conservative box expanded for local sway and flutter, then swimmer push. A camera change only rewrites matrices when the visible set changes. Surviving instances stay in order. This trades extra CPU-side transforms and bounds for fewer vertex shader invocations.
- Static reef and tank detail bands snapshot transforms at GPU precision. Only bands gaining or losing a member are repacked, including equal-count swaps. Priming invalidates all bands. The preview shares one material per editor.
- Removed unused triplanar coral materials from reef construction. Fitted plant geometry is disposed as soon as the independent animated copy is ready.

## A03 · Preparation and retirement

- Start loading the reef library and precompute the default seeded placement order. Reuse only the integer order on re-entry. Surface queries still validate actual geometry. Yield between placements after an 8 ms slice and recheck demand. A single expensive placement can exceed the target.
- Warm-up visits each shared material once per texture scan and skips already retired scenes. Existing shader compilation, staged uploads and representative instance draws remain in place.
- Cancellation frees the placement query and temporary material before ownership transfers to deferred gardens. Retirement clears growth caches and disposes kelp instance buffers along with geometry and materials.

## Reproduction and limits

Start Vite with `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`. With Python Playwright and Chromium installed, run `python validation/astra.py /tmp/astra-run` from the repository root. Override `COZY_CHROMIUM` or `COZY_URL` if necessary. Use a fresh browser and avoid concurrent builds. The runner injects a handle into the local development entry point in memory. No production debug API is added.

Chromium 156 used SwiftShader with a 480 × 300 CSS viewport and a 480 × 600 drawing buffer. The harness pauses the application loop, builds the production scene classes directly in a fixed sequence and renders four reduced-motion frames at fixed time per view. Each sample includes a synchronous pixel readback. The first draw can include shader and upload costs. The table below uses the median of the remaining three samples.

Preparation includes dynamic module loading, construction and warm-up from the start of each probe. Office waits for both resident scenes, so aquarium readiness is already resolved. It excludes initial navigation, real swimming between entrances and any late asynchronous growth. These short software-rendered samples cannot establish hardware frame rates, tail latencies, cross-browser visual parity or a memory leak trend.

| Scene       | Wait before / after (ms) | Draw before / after (ms) | Geometry / textures after disposal |
| ----------- | -----------------------: | -----------------------: | ---------------------------------: |
| Office      |              7248 / 7499 |              1143 / 1143 |                           Resident |
| Underwater  |                    0 / 0 |              1006 / 1000 |                           Resident |
| OuterWaters |              3031 / 3323 |                482 / 476 |                           381 / 42 |
| KelpForest  |              3638 / 3524 |              1943 / 1717 |                           385 / 46 |
| Shipwreck   |              9289 / 9321 |              2106 / 2158 |                           385 / 46 |
| SeaCave     |              9401 / 9266 |                685 / 711 |                           387 / 48 |
| UnderIce    |              9698 / 9777 |              1233 / 1239 |                           388 / 49 |

[Baseline samples](before/measurements.json) · [Isolated follow-up](after.json)

The seven follow-up PNGs were byte-identical to their corresponding baseline captures on this machine. Only one copy of each is stored. The kelp view submitted 876,480 fewer triangles (28.9%) at the same draw count. Median synchronized draw time fell 11.6% there. Other draw times varied in both directions. Shipwreck remains the slowest view.

There is no consistent load-time improvement in these samples. The outer reef took 292 ms longer to become ready. Yielding trades elapsed time for opportunities to process input between placements. Measure passage frame times on a hardware device before tuning the slice duration. Live resource counts rose from 367 geometries and 34 textures to 388 and 49 after visiting and disposing all five streamed worlds. This includes shared caches. Repeated visits and allocation tracing are needed to attribute the retained resources.

### Reef cancellation and re-entry

Run `python validation/astra.py /tmp/astra-reef --reef-only` for the separate [lifecycle probe](reef/cycles.json). It cancels after attachment while garden construction is pending, then builds two complete reefs using the same loader. Each disposal returned to the initial four reef library leases. The cancelled build released the pending garden query and cleared occupancy. Both complete visits reported 412 placements. This probe ran alongside other checks, so use it for ownership and count comparisons only.

The [additional capture](reef/OuterWaters.png) waits for growth and sets the entrance fade to fully open. The near branching forms partially obscure the rocks. The fish are clearer in the light shafts, though distant silhouettes still blend into the blue. The [settled frame](reef/measurements.json) submitted 102 draws and 763,989 triangles. Keep this case separate from the early view when budgeting a full dive.

### Validation

Node 24.22.3 passed the production build, strict typecheck and 1,841 Vitest tests across 175 files. The build still warns about chunks over 500 kB. A separate local Chromium run verified the reduced-motion preference was saved, acquired pointer lock on entry and resume, sent walking input and released pointer lock on Escape. It did not measure movement distance or traverse all passages interactively.
