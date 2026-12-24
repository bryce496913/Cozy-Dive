# Astra Phase 2 · Creatures

The game now ships without the 18 historical textured fish files. They used 12,248,600 bytes in the build output. All 29 species already used local geometry, so removing those Draco and KTX2 files changes package size without changing the number of fish requests on a normal dive. Development and benchmark builds retain the old comparisons. The game build keeps the other models and filters its distribution manifest.

## A04 · Fish

The aquarium, outer schools, fallback swimmers, album and scripted encounters keep their simulation and species IDs. The existing Blender firefish and parrotfish remain the basis of those two silhouettes. The other 27 fish use revised section profiles, cheek-mounted irises and pupils, flank markings aligned to the topology and distinct tail and dorsal treatments. The Moorish idol now has a trailing streamer, yellow flank and dark tail. The bannerfish has a forked yellow tail. The soldierfish stripe follows the lateral line around both flanks.

The two pectoral poses sweep back and lift each side by different amounts. Their influence eases out from 72% to 100% of the switching distance. The tail keeps its phase across both levels. The office uses the distant rigs and retains its live simulation, glass visibility check and adaptive target.

## Geometry measurements

One of each model in the [geometry inventory](geometry.json), counted once per level. A level that would save less than 5% on an existing animated mesh keeps its full shape. Counts describe submitted triangles for the named assets, independent of population, camera coverage and other draws.

| Library           | Models |  Close | Distant | Reduction |
| ----------------- | -----: | -----: | ------: | --------: |
| Core fish         |     29 | 15,366 |   8,306 |     45.9% |
| Large creatures   |     25 |  7,824 |   6,372 |     18.6% |
| Small discoveries |     22 | 70,749 |  35,916 |     49.2% |

The cached fish poses occupy 1,106,352 bytes close up and 299,016 bytes at distance. Combined they use 36.5% less CPU storage than the 2,212,704 bytes for the rebuilt near level alone at full precision. This comparison excludes fallback templates, rest attributes and GPU textures. Three.js expands the half floats when it builds morph textures. The tests compare every close-up pose component with its full-precision source and check cache sharing, identity, bounds and disposal.

## A05 · Large animals

The great white and minke whale have new longitudinal sections, dorsal outlines and tail plans. The shark uses a lateral stroke and the minke uses vertical fluke motion. The other species retain their authored topology with family-specific refinements to proportions, colour and roughness. Body and relative stroke coordinates receive the same taper. The distant representation reuses the rig and keeps the face colours, UVs, morph names and stroke order. The same levels are available to the miniature collection.

## A06 · Small discoveries

The six miniature libraries cover 22 animals. The broader rare catalog has 40 identities, including visitors and wreck encounters. Existing journal keys, visibility rules and attachment controllers remain intact. Upper-body shaping distinguishes shells, mantles and nudibranchs. The base remains seated. The distant meshes retain the lowest contact strip and follow the same animation weights, including secondary poses. The owner restores the original geometry before disposing of the distance copy. The camera switches detail based on apparent size with separate approach and retreat thresholds.

## A07 · Motion and profiling

A spatial hash groups separation candidates into 32-bit masks. Same-species candidates remain eligible at the longer reconnection radius. The least significant bit is processed first so accumulation order and nearest-neighbour ties remain stable. Smaller groups skip the hash. Simulation continues offscreen. A comparison against the previous algorithm on 50 synthetic layouts per population returned identical forces. The synthetic dense timing showed little change. The active swimming measurements below are separate.

### Dense swim results

The [animated benchmark](dense.json) ran in Chromium 156 with SwiftShader at 320 × 300. The dense scenario adds 20 chromis for 61 live fish. Both runs used normal motion and forward input. Simulation time includes schooling and can span multiple fixed steps per frame.

| Run | Travel | Frame p50 / p95 / p99 (ms) | Simulation p50 / p95 / p99 (ms) | Schooling p50 / p95 / p99 per step (ms) |
| --- | -----: | -------------------------: | ------------------------------: | --------------------------------------: |
| 1   | 4.08 m |   1039.6 / 1708.0 / 1774.8 |               7.4 / 32.2 / 74.5 |                        0.2 / 1.8 / 14.5 |
| 2   | 3.93 m |    963.8 / 1082.7 / 1095.0 |                7.0 / 9.3 / 22.4 |                         0.2 / 0.4 / 2.9 |

The miniature submitted 627,624 triangles at the office camera and skipped the draw when facing away. These are smoke measurements. With only 30 frames per swim, frame p99 equals the maximum. Software rendering dominates the timing and other checks overlapped the session. Hardware frame rates and thermal behaviour remain unmeasured.

## Visual checks

The inspection harness stages the production models in the player's aquarium view at comparable screen sizes. It uses the game's HUD and P shortcut, opposing stroke poses and the open-water fog density at seven metres. The sheets show controlled poses. They cannot establish visibility from every route in each native habitat.

- Compare the [29 fish in the swimming view](swim-fish.jpg) and [photo mode](photo-fish.jpg).
- Compare [large animals up close](photo-large.jpg) and [their distant silhouettes in fog](fog-large.jpg). The rays have less contrast against the seabed than against open water.
- Inspect the [22 small discoveries](photo-small.jpg) and [field album](album.jpg). All 130 [album entries](album.json) loaded without clipping or blank cards. Twelve slender or sparse silhouettes cover under 4% of the card.
- The great white, minke whale and psychedelic frogfish retain the same geometry at both distances. The reduction threshold avoids creating an extra buffer for marginal savings.

## Final presentation pass · Field album framing

**Done in the [final review](../final-review/README.md#field-album).** The plan as scheduled: review these [portrait cards](album.jpg) at actual display size. Coverage is the share of the 200 × 140 card occupied by the silhouette in the first sampled pose. Use 4% as a review flag. A naturally thin animal can fill the frame well and still fall below it.

| Entry               | Coverage |
| ------------------- | -------: |
| Mimic octopus       |     0.8% |
| Ribbon worm         |     2.3% |
| Wonderpus octopus   |     2.6% |
| Sea pen             |     2.9% |
| Banded coral shrimp |     3.0% |
| Skeleton shrimp     |     3.1% |
| Western gull        |     3.3% |
| Spiny lobster       |     3.3% |
| Weedy seadragon     |     3.5% |
| Cleaner wrasse      |     3.7% |
| Conger eel          |     3.9% |
| Cleaner shrimp      |     3.9% |

Also inspect the ornate ghost pipefish (6.0%), juvenile wolf eel (5.2%) and moray eel (5.6%). Compare shrimp with extended antennae, slender fish and animals with long arms or wings. Check whether the head and identifying markings are easy to see.

- Adjust camera distance, aim or viewing angle per entry only where readability improves. Preserve model proportions, animation and the default framing for other entries.
- Check the full turn and animation cycle for clipped tails, antennae, arms and wing tips. Compare desktop and mobile card sizes.
- Rerun the field album check below and compare against [the Phase 2 baseline](album.json). Keep all 130 cards visible and unclipped. Record any intentionally unchanged low-coverage portraits.

## Repeat the checks

Use the local Vite server and Playwright setup in the Phase 1B instructions. The field album runner uses Node Playwright. Set COZY_PLAYWRIGHT to its module path if it is outside the checkout. Run the browser checks separately from CPU-intensive tasks for comparable timings.

```sh
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

In another terminal run the following commands individually.

```sh
python validation/astra-portraits.py /tmp/portraits
COZY_CHROMIUM=/usr/bin/chromium node validation/field-guide-sheet.mjs
python validation/astra.py /tmp/dense --swim smoke --dense --frames 30 --rounds 2
```
