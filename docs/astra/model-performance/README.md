# Model, frame rate and loading pass

Every 3D model in the game reviewed again: the weak ones rebuilt, the heavy ones trimmed, and only what the swimmer can see drawn. Compared with `main` at `aa5f341`.

Everything ran in Chromium with software rendering (SwiftShader), on four cores. It shows faults, work, loading order and memory. **It does not show frame rate on real devices, heat, Safari or Firefox.**

![Before above, after below: kelp boulders, krill, glass sponges, soft corals, cave formations](before-after.jpg)

## Loading

The first visit of a new player, from the built game:

|                          | Before  | After   |
| ------------------------ | ------- | ------- |
| Download                 | 14.8 MB | 3.4 MB  |
| Ready to dive            | 16.2 s  | 11.9 s  |
| Ready to dive at 20 Mbps | 20.9 s  | 13.4 s  |
| Whole build              | 39.6 MB | 23.5 MB |

Each place, medians of three runs, old and new by turns:

| Place       | First visit | Second visit |
| ----------- | ----------: | -----------: |
| Outer reef  | 3.8 → 1.9 s |  1.9 → 1.5 s |
| Kelp forest | 3.3 → 2.4 s |  2.6 → 2.2 s |
| Shipwreck   | 9.6 → 4.1 s |  5.7 → 3.5 s |
| Sea cave    | 8.5 → 3.6 s |  5.1 → 3.4 s |
| Ice         | 8.3 → 3.9 s |  4.8 → 3.2 s |

The longest single pause on the way in stayed about the same, up to half a second. In the playthrough, a swimmer already waiting at the passage waited at most 2.8 s for the next place; normally it loads on the way there.

## Drawing

| Place       | Triangles, average of 12 looks | Change | Software-drawn frame |
| ----------- | -----------------------------: | -----: | -------------------: |
| Office      |                              – |      – |          104 → 88 ms |
| Aquarium    |                  884 k → 390 k |   −56% |         368 → 320 ms |
| Outer reef  |                  678 k → 485 k |   −28% |         192 → 153 ms |
| Kelp forest |                1,186 k → 486 k |   −59% |         447 → 387 ms |
| Shipwreck   |                  620 k → 464 k |   −25% |         204 → 195 ms |
| Sea cave    |                  858 k → 332 k |   −61% |         245 → 218 ms |
| Ice         |                1,311 k → 423 k |   −68% |         418 → 322 ms |

The office's fixed view fell from 670 k to 458 k triangles. A software-drawn frame is mostly filling pixels, so it hardly shows the triangles saved; a phone's graphics chip should gain more, but that has not been measured. Draw calls rose a little (the kelp from 73 to 113 on average), because large pieces are split so that the unseen part can be left out. The game's own work each frame is level or slightly lower. Graphics memory is unchanged: 94–186 MB by place, back to 96–98 MB on leaving.

How it works, and what to do when adding a model, is in the [asset pipeline](../../ASSET_PIPELINE.md).

## Models

**Rebuilt**, in the same faceted style and colours: sea stars, krill, glass sponges, Antarctic soft corals, the anemones' columns, and the cave's hanging formations, stalagmites and rubble.

**Trimmed**: the scenery libraries, from 12.6 to 1.8 MB, by welding, removing faces no swimmer can ever see and packing the rest. Repeated props have a simpler shape for far away.

**Reseated**, found by measuring every repeated prop against the solid scenery it stands on:

- About 50 of the kelp forest's 1,080 sea stars, anemones and urchins hung 6–98 cm off their boulders. All now rest on the rock or the sand.
- Seven of the cave's 64 hanging formations showed a cut-off top on steep roof. None does now.
- Three of the cave's sea fans stood up to 76 cm off the wall.

Animals were reviewed too. They were rebuilt in the previous passes and are left as they were, except that fish out of view are no longer posed.

## Two older bugs fixed

- **A decoration beside the treasure chest could vanish.** Placed while the lid was open, it counted as inside the shut lid on the next visit and stayed hidden. Both now use the shut lid.
- **The wreck could stop loading** while the swimmer went down its shaft, because the distance to the passage was measured to its mouth only.

## Playthrough, on the final code

| Check                                                                                         | Result          |
| --------------------------------------------------------------------------------------------- | --------------- |
| New player: office, dive, all seven passages, home, reload                                    | 29 of 29 checks |
| Field guide                                                                                   | 130 of 130      |
| Tank, desktop (mouse and keyboard): place, pick up with G, undo with Z, remove with X, reload | 10 of 10 checks |
| Tank, emulated iPhone (touch)                                                                 | 8 of 8 checks   |
| Tank, emulated iPad (touch)                                                                   | 8 of 8 checks   |

The great white shark, a random encounter, took 15 visits to the outer reef to meet this time; an earlier run needed 5 visits for the whole page.

Placed by hand in the sweeps: all 15 decorations and all 29 fish, with 89 young and little visitors. Each run undoes a placement, waits a minute, reloads to find the same tank, and empties it again.

## Other checks

- 2,157 unit tests, build, typecheck and lint pass.
- 37 browser scripts for passages, places, controls, touch, the field guide and rare visitors. Six galleries had to be updated for a change to the asset loader. All now pass but two:
  - `compat` found that a player whose browser cannot play sound is no longer told so. The game plays on, silently, as it should. The message was disconnected on 14 December, when the old soundscapes were removed, so today's beta has the fault too. It is not part of this pass and is **not fixed**. Every other fallback passes.
  - `mobile-probe` fails as it did on `main`: the script taps start on an upright phone, where the game asks for it to be turned.
- Every animal watched in every place for two to five minutes: none jumps or goes missing, and none goes through anything it did not before. The wreck's dolphins still come and go through its far wall, over 22 m off in the murk.
- All 130 album cards show their animal, none empty or cut off.
- Readability: the candy crab scores 0.646 against a limit of 0.70 from its one fixed spot, and scored 0.705 before. The crab and its coral have not moved by more than a millimetre; the camera has, and a leaf no longer falls behind the crab. Over 33 nearby angles its median is 0.695 before and 0.706 after. Everything else passes.
- A full tank saved in the old game (20 decorations, all 29 fish, every young animal) opens unchanged in the new one, and the other way round.
- With the authored reef switched off (`?reef=original`), the aquarium looks the same and draws 45% fewer triangles.
- Editing a full tank takes as long as before: 0.3–0.4 ms for a usual edit, 105–147 ms for the slowest in either version.

## Still to do on real devices

Run the [device checklist](../phase5-performance/DEVICE_CHECKLIST.md) on at least one phone and one laptop.
