# Astra Phase 1B

## Results on local main

Measured against Phase 1 at `1b91ccf` with Chromium and SwiftShader. The [spatial results](measurements.json) count submitted triangles. Wreck and ice compare the full and compacted populations in the same scene. Office compares the [original](../before/Office.png) and [updated](Office.png) views, including both passes.

| Fixed view       |      Full | Optimized | Reduction |
| ---------------- | --------: | --------: | --------: |
| Wreck deck       | 2,423,332 | 1,884,493 |     22.2% |
| Wreck hold       | 2,280,246 | 1,250,918 |     45.1% |
| Antarctic garden | 1,939,822 | 1,446,362 |     25.4% |
| Office           | 1,133,082 |   690,852 |     39.0% |

The [animated smoke run](journey.json) covered two rounds and 12 crossings. At the office the median miniature submitted 633,898 triangles out of 691,952. Looking away eliminated the miniature draw and left 51,402 triangles. The journey preceded two final changes. The office now preserves packed vertex attribute encoding and the ice scene retains its original translucent sponge batch. Use the fixed views for final geometry counts.

| First swim | Frame p50 (ms) | Frame p95 and p99 (ms) | Main thread p50 (ms) | WebGL timer p50 (ms) |
| ---------- | -------------: | ---------------------: | -------------------: | -------------------: |
| Aquarium   |          995.6 |                 1282.4 |                 12.3 |                997.3 |
| Outer reef |          418.1 |                  462.2 |                 23.8 |                409.0 |
| Kelp       |         1455.1 |                 1473.2 |                  8.6 |               1465.8 |
| Deck       |         1676.1 |                 1762.7 |                 16.1 |               1701.3 |
| Hold       |         1294.5 |                 2064.5 |                 17.3 |               1286.4 |
| Cave       |          644.1 |                  699.5 |                  7.9 |                669.2 |
| Ice        |          939.5 |                 1020.2 |                 12.0 |                980.7 |

With six frames per segment both upper percentiles equal the maximum. The 320 × 300 software renderer dominates these timings. Desktop and mobile hardware performance remains unmeasured. The triangle reductions alone cannot predict frame-rate gains.

Preparation waits in seconds for rounds one and two were 2.33 / 2.30 for outer reef, 3.73 / 3.35 for kelp, 9.22 / 11.64 for wreck, 0 / 0 for resident kelp, 9.24 / 10.37 for cave and 10.59 / 12.79 for ice. Repeat visits did not consistently load faster.

Renderer counts rose from 382 geometries and 34 textures to 403 and 49 after release. Both rounds ended at those same counts with 89 programs, four reef leases and 45 fish leases. The first trip added 17 zero-reference cache entries across reef, geology and fish. The second added none. Reported JavaScript heap usage fell from 648 MB to 514 MB between releases. These two observations are consistent with cache retention. Longer runs are needed to rule out slow growth.

## A03B · Repeating a journey

Use Node 22.12+ with the lockfile installed, Python Playwright and Chromium. From the repository root run `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`. In another terminal choose a profile.

```sh
python validation/astra.py /tmp/desktop --swim desktop --hardware --frames 300 --rounds 3
python validation/astra.py /tmp/mobile --swim mobile --hardware --frames 300 --rounds 3
python validation/astra.py /tmp/smoke --swim smoke --frames 6 --rounds 2
python validation/astra.py /tmp/spatial --spatial
```

Set `COZY_CHROMIUM` to override the executable and `COZY_URL` to change the local Vite address. Run one profile at a time on an idle system. Record the commit, browser, GPU, driver, power mode and device temperature alongside each run. Keep the camera, frame count and settings fixed across revisions. Repeat a run if the tab loses focus, a shader fails, or a world fails to prepare.

| Profile | CSS viewport | Requested DPR | Use                                                                                                                    |
| ------- | ------------ | ------------: | ---------------------------------------------------------------------------------------------------------------------- |
| Desktop | 1280 × 720   |             1 | Native loading frames and keyboard swimming                                                                            |
| Mobile  | 844 × 390    |             2 | Landscape viewport and pixel load with the same input trace                                                            |
| Smoke   | 640 × 400    |           0.5 | Short software-rendered journeys. Run streaming managers without drawing the source world while waiting for readiness. |

The application can cap DPR or enforce a minimum canvas size. Check `size` in the report. Mobile simulates display load only. Validate touch input, thermal behaviour and GPU time on devices separately. Without `--hardware` the runner selects SwiftShader. With it Chromium chooses the renderer and may still fall back to software.

### Route and sampling

A fresh browser opens the office and engages pointer lock. The harness measures the live tank, turns the camera away, then enters the aquarium directly. Each round visits the aquarium, outer reef, kelp, wreck deck, hold, kelp again, cave and ice. It places the swimmer at repeatable viewpoints and gate approaches between segments. Within segments it sends forward input through the game's keyboard listener and runs the application frame loop, including normal animation, collision, discovery and passage mapping. The run requires movement, the expected world and active controls. The wreck first preloads near the sinkhole mouth. A separate office check uses E to dive and surface.

The first journey starts with the office and aquarium prepared. A cold transition is the first request for a streamed destination. Later rounds reuse the browser, modules, shared assets and shader caches. Each round ends with a controlled return to the tank and a release-manager step beyond the idle delay. The return up the shaft can reuse a resident kelp world. Compare that separately from reloads. A round covers every world, with shortcuts between checkpoints. It does not time a continuous end-to-end playthrough.

- `frameMs` measures wall time between animation callbacks, including presentation delays. `mainThreadMs` measures synchronous game work and draw submission, including any driver waits. `gpuMs` uses asynchronous WebGL2 timer queries when available. Disjoint or unavailable results are excluded. The three measurements overlap.
- `waitMs` covers streamed preparation. `totalMs` also includes the crossing and timer collection. Desktop and mobile record source-world frames under `loading`. Smoke omits those frames. Compare like profiles.
- `miniTriangles` and `miniSubmitMs` isolate the offscreen aquarium draw. Draw calls and triangles in the main frame include both passes. Each summary includes the number of observations and nearest-rank p50, p95 and p99. For short runs both upper percentiles can simply be the maximum.
- Compare `released` across rounds and `assetsBefore` with `assetsAfter`. Renderer counters are live objects, not bytes. Entries with zero references can be cached by a shared loader. Investigate any repeated rise with heap snapshots and allocation tracing. A retained cache after the first visit alone cannot establish a leak.

## A03C · Spatial rendering

The largest static wreck batches were encrusting sponges (622,440 triangles), soft corals (448,500) and barrel sponges (243,320) in the deck view. Under ice, anemone crowns and soft corals contributed 678,300 triangles. Grouping these by template keeps draw counts low, but one aggregate sphere admits the whole population.

The full and compacted renders matched pixel for pixel at the deck, hold and ice checkpoints. An earlier version also compacted translucent Antarctic glass sponges. It changed the blended colour of 317 pixels at the lower edge, so that batch keeps its full draw. These checks cover fixed poses only.

After surface attachment each eligible immutable instance gets a padded local box. The camera frustum is transformed into each batch's space. Only intersecting instances are packed, in original order with matching colours. This avoids splitting templates into many cell draws. Fully collapsed attachment failures remain withheld. Feather stars, scallops, fish and other moving entities keep their existing animation paths. No collision data, placement seed, creature or surface is changed.

The hold has open hatches and breaches. Rejecting all exterior growth from an interior camera would remove visible colonies through openings. The implementation keeps in-frustum geometry behind the hull and lets depth testing handle it. It avoids arbitrary distance thresholds. Future occlusion work should measure whether the extra CPU or depth pass pays for itself at the openings.

## A03D · Office aquarium

At the original office camera the miniature accounted for 1,075,110 of 1,133,082 triangles. Habitat grass and short grass alone submitted 242,352. The authored fish already used their far rigs at this distance. The new pass explicitly selects those rigs where available, retaining morph strokes and transforms and skipping unused tier uploads.

The distant view clusters vertices on built-in habitat plants and the lowest garden tier. It keeps per-vertex motion and colour data, the source bounds and all placements. A draw-scoped swap restores original geometry even on errors. Custom decorations and fish stay live. The target changes from 60% to 45% linear resolution at more than 0.55 m from the glass, reducing target pixels by 43.75%. It returns to 60% inside 0.42 m. This gap prevents frequent reallocations. The simulation continues when the padded glass box leaves the frustum, while the offscreen draw stops.
