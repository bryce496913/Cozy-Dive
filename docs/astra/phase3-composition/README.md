# Astra A11B | Environmental composition

![Six places, before above and after below](before-after.jpg)

Each place was looked at as a whole and given one clear subject. All 22 miniature animals were then checked again.

## What changed

| Place               | Aim                            | Change                                                                                                                    |
| ------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Office and aquarium | A believable personal aquarium | Two framed paper-cut prints, an angelfish and a ray, above the tank. The tank's own planting was reviewed and left alone. |
| Outer reef          | Diverse coral, open channels   | Up to seven soft corals on each big rock's bare top. The sand channels are untouched.                                     |
| Kelp forest         | Height, layers, filtered light | A middle layer: beds of broad red algae along both edges of the open lane.                                                |
| Shipwreck           | Abandoned, reclaimed by life   | Nine clumps of growth on the bow, stern and port side, outside only. A little more light, so the hull's outline reads.    |
| Sea cave            | Drama, controlled darkness     | Darker water and walls, with a stronger pool of light under the skylight.                                                 |
| Antarctic           | Vastness, sculptural ice       | Light through the sea ice shows its floes and leads across the ceiling. No animals or plants added.                       |

There are no new textures, downloads or controls.

## Miniatures

Homes used to be chosen by asking whether solid collision hulls were in the way. Thin things such as plates, fans and branches have none, so scenery partly or wholly hid four animals. `src/discovery/DrawnScenery.ts` now asks the scenery as drawn, and those four moved. The banded shrimp could not be seen at all from its old viewing spot; it has moved about 12 m to another crack.

Pixels are what shows from the viewing spot in a 960 × 600 frame. Clear sides are how many of 16 directions round the animal have a line of sight.

| Place       | Animal            | Pixels before / after | Clear sides before / after |
| ----------- | ----------------- | --------------------: | -------------------------: |
| Aquarium    | pikachu           |             511 / 511 |                      9 / 9 |
| Aquarium    | leafSheep (moved) |              28 / 368 |                    11 / 13 |
| Aquarium    | candyCrab         |             355 / 355 |                    16 / 16 |
| Outer reef  | harlequin (moved) |             145 / 242 |                     4 / 11 |
| Outer reef  | pipefish (moved)  |              70 / 421 |                    16 / 16 |
| Outer reef  | frogfish          |         1,482 / 1,482 |                    14 / 14 |
| Outer reef  | mimic             |         1,501 / 1,501 |                    16 / 16 |
| Kelp forest | seadragon         |             630 / 630 |                    16 / 16 |
| Kelp forest | shawl             |         1,085 / 1,085 |                    16 / 16 |
| Kelp forest | fringehead        |         3,958 / 3,958 |                    16 / 16 |
| Kelp forest | octopus           |         2,145 / 2,145 |                    16 / 16 |
| Shipwreck   | skeleton          |             405 / 419 |                    14 / 14 |
| Shipwreck   | wolf              |         1,397 / 1,410 |                    16 / 16 |
| Shipwreck   | crab              |         1,555 / 1,555 |                    11 / 11 |
| Shipwreck   | greenling         |         3,092 / 3,119 |                    14 / 14 |
| Sea cave    | gazer             |             257 / 257 |                    15 / 15 |
| Sea cave    | frog              |         2,712 / 2,740 |                    15 / 15 |
| Sea cave    | shrimp (moved)    |             0 / 1,286 |                     6 / 14 |
| Sea cave    | wonderpus         |         3,761 / 3,765 |                    16 / 16 |
| Antarctic   | angel             |         1,473 / 1,473 |                    16 / 16 |
| Antarctic   | slug              |         2,047 / 2,047 |                    13 / 13 |
| Antarctic   | isopod            |         5,720 / 5,720 |                    15 / 15 |

All 22 can be recorded in the journal, and no position is unsafe ([habitats.json](habitats.json)).

## What stayed the same

| Requirement                      | Check                                                       | Result                                        |
| -------------------------------- | ----------------------------------------------------------- | --------------------------------------------- |
| Swimming corridors and collision | Fingerprint of every collider list in six worlds, to 0.1 mm | Identical                                     |
| Shark, ray and school clearance  | Nearest drawn stone to every route                          | Identical                                     |
| Existing wreck growth            | Fingerprint of all 102 growth meshes                        | Identical. New growth joins after the gardens |
| Coral only outside the wreck     | Every new colony is on the outer plating                    | Tested                                        |

The first version of the wreck growth failed this check. It joined before the coral gardens, which moved round it and gained five solid boulders. It now joins last.

## Performance

| Place                 | Mean triangles before / after | Mean calls | Sum of view medians, ms | Change |
| --------------------- | ----------------------------: | ---------: | ----------------------: | -----: |
| Office (3 views)      |               70,279 / 70,725 |    32 / 32 |             386.5 / 380 |  -1.7% |
| Aquarium (4 views)    |             973,186 / 973,186 |  160 / 160 |           3710 / 3755.5 |  +1.2% |
| Outer reef (5 views)  |             740,339 / 769,109 |  116 / 118 |           1583.5 / 1628 |  +2.8% |
| Kelp forest (5 views) |         1,191,085 / 1,282,085 |    55 / 56 |           3246.5 / 3385 |  +4.3% |
| Shipwreck (7 views)   |           978,016 / 1,023,874 |  116 / 124 |           3012 / 3077.5 |  +2.2% |
| Sea cave (5 views)    |             877,548 / 877,110 |    74 / 74 |           2009 / 2025.5 |  +0.8% |
| Antarctic (5 views)   |         1,325,792 / 1,364,792 |    91 / 92 |           3237 / 3193.5 |  -1.3% |

Before and after ran side by side, twice each, with five samples per view and run. Single views vary by several percent either way, so changes this small are close to the noise. Per-view numbers are in [before.json](before.json) and [after.json](after.json).

Choosing the reef's new seats takes about 0.4 s of work. It is done in 8 ms slices while the reef loads and grows, so it does not stop the picture for that long. The longest single step measured 45 ms, twice per visit.

These are Chromium with SwiftShader, which draws on the processor. They do not predict frame rates on a real GPU. Safari and real devices were not tested.

## Repeat

```bash
python validation/astra-composition.py OUTDIR           # needs the dev server running
python validation/astra-composition.py OUTDIR --minis   # the 22 sightings only
python validation/astra.py OUTDIR --habitats
python validation/astra-geology.py OUTDIR               # collider fingerprints and clearance
```
