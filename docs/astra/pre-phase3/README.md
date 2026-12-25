# Before Phase 3 · Creature and habitat reference

**Open issue — 21 of 22 rare sightings registered.** Two captures of the default aquarium showed the nudibranch and leaf sheep. The candy crab had seven possible coral hosts. None returned a usable instance matrix through `PlantSystem.drawnMatrix`, so `RareMinis.perchCrab` hid it and removed its sighting. An album render bypasses that check. This establishes the issue on this build without dating its introduction. Inspect coral placement, reseating and suppression before editing the reef. Verify a visible attached host, a reachable viewing position and a working discovery before signing off all 22.

| Scene        | Registered rare sightings |
| ------------ | ------------------------: |
| Aquarium     |                         2 |
| Outer Waters |                         4 |
| Kelp Forest  |                         4 |
| Shipwreck    |                         4 |
| Sea Cave     |                         4 |
| Under Ice    |                         3 |

[World positions, route measurements and terrain samples](habitats.json) record the loaded worlds. Positions are sighting coordinates at capture time. They do not prove continuous contact with a moving plant.

## Movement in the loaded environments

| Probe                                           | Observation                                                                                                                                                 | Review after terrain edits                                                                                |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [Blacktip reef sharks](blacktip-reef-shark.jpg) | Three patrols peaked at 14.9–17.1° of bank.                                                                                                                 | Watch the entry and exit of each turn and fin clearance.                                                  |
| [Spotted eagle rays](spotted-eagle-ray.jpg)     | Four routes stayed at least 43.88 m above the sampled obstacle surface over deep water.                                                                     | Use the wreck ray for near-bottom clearance.                                                              |
| [Humpback](humpback-whale.jpg)                  | Tightest one-second turn measured about 5.34 m radius.                                                                                                      | Review this tight bend at full body scale before accepting it as natural.                                 |
| [School](school.jpg)                            | 305 fish, 189 obstacle records, 412 drawn reef placements. All 91,500 position checks passed over 10 simulated seconds.                                     | Compare collision proxies to visible coral. The safety predicate can miss a mesh absent from the habitat. |
| Wreck ray                                       | [Rest](rest.jpg) → [swimming](swim.jpg) → [settled](settled.jpg) in 377 steps (12.57 s). Floor height varied by 0.989 m. Minimum origin clearance was 1 cm. | Inspect wing edges and shadows over ridges. Origin clearance alone cannot detect wing penetration.        |

The route probe records the first controller step separately, restarts at distance zero, warms up for 10 seconds and follows one circuit at 30 Hz. Radius uses horizontal distance divided by absolute net heading change over non-overlapping seconds. First updates moved some controllers up to 8.65 m before warm-up. Check first visible frames for jumps. This measurement alone does not show an on-screen teleport.

A scripted diver held 1 m below each cruiser’s starting point for three seconds triggered avoidance on all ten controllers. After seven seconds without the diver, residual offset was under 0.004 m. The wreck ray received a one-step approach from above. Inspection cameras can leave playable space. Check the sharp edge beneath the school from a playable viewpoint. The visitor group was explicitly shown for the whale still. These scripted checks do not test encounter frequency, behavioral variety or the artistic quality of motion.

## Passage checks

[Journey data](journey.json) compares destination school objects by fish ID immediately before crossing, at activation and after three frames of swimming. The return to kelp has no follow-up swim. The smoke route uses checkpoints and forward input, skips drawing during loading and ends with a direct reset to the aquarium. It does not track all rigs or prove visual continuity across a fade.

Across six crossings all 1,112 destination fish observations retained identity and changed phase, counting kelp twice. Maximum displacement through activation was 5.62 cm. These snapshots cannot exclude a phase reset between samples.

## Interpreting schooling timing

The [earlier dense swims](../phase2/dense.json) sampled 88 and 85 schooling calls. Nearest-rank p99 selected the maximum in each case, 14.5 and 2.9 ms. [Six consecutive blocks](school.json) of 600 steps with 61 fish, a moving diver and drawing disabled measured schooling p99 of 0.9, 0.5, 0.2, 0.4, 0.4 and 0.3 ms. Ten steps exceeded 1 ms. The largest was 5.9 ms at zero-based step 25. Startup merits attention. The original spike remains unexplained. Browser timer granularity is roughly 0.1 ms.

These are CPU timings from one browser session, with 120 simulated seconds advanced in bursts. The SwiftShader journey is a functional check. For device acceptance, repeat cold and warm journeys and dense swims on physical desktop and mobile hardware with normal motion. Log machine, GPU, driver, viewport, power mode, elapsed time and frame percentiles per run. Compare early and late windows over at least 20 minutes. Use platform tools for GPU residency, clocks and thermals. Renderer resource counts cannot establish VRAM consumption. The mobile preset only changes viewport and pixel ratio.

## Repeat locally

Start Vite with `npm run dev` on port 5173. Run each command separately with Chromium and Python Playwright installed.

```sh
python validation/astra.py /tmp/habitats --habitats
python validation/compare-habitats.py /tmp/habitats/habitats.json
python validation/astra.py /tmp/school --school-profile
python validation/astra.py /tmp/trip --swim smoke --frames 3 --rounds 1
```

The comparator returns a nonzero status for differences requiring review, including newly restored sightings. Inspect the images and recheck all 22 discoveries even if the reference matches. Keep the original captures when reviewing a candidate.
