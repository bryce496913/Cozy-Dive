# Pre-Phase 3 pass, redone · Creatures in the finished environments

The first [creature and habitat reference](../pre-phase3/README.md) was taken before the environment work. The coral, rocks, wreck, plants, water and lighting have all been rebuilt since. This pass repeats it on that build, corrects the animals that no longer fitted their surroundings, and leaves a baseline that later passes can compare against with one command. The original captures are kept as they were.

No coral, vegetation, rock, lighting or architecture was changed. The art direction is the current low-poly standard, which replaced the stylized realism named in the original brief.

## How it is measured

[`validation/astra-creatures.py`](../../../validation/astra-creatures.py) builds each place with the game's own scene classes, runs 300 seconds of its own time and looks at every animal twice a second: 112 kinds, 1,294 animals. Rare visitors are called in. For each kind it records:

- how much of the body is inside something solid, and whether its middle passed through a surface;
- jumps between steps, and whether it faces the way it moves;
- whether its body is animated, and any visible swap of detail level;
- the time each step takes, and what the animals cost to draw.

It also photographs one of each kind: [aquarium](Underwater.jpg) · [outer reef](OuterWaters.jpg) · [kelp forest](KelpForest.jpg) · [shipwreck](Shipwreck.jpg) · [sea cave](SeaCave.jpg) · [under the ice](UnderIce.jpg). The full record is [creatures.json](creatures.json).

## What was wrong

Most of it had one cause. Several animals steered by rough stand-ins for the scenery, written before the geology passes, and the new rock no longer matched them. The sheephead, icefish and emperor penguins now read the same shapes the swimmer collides with ([`solidGround.ts`](../../../src/creatures/solidGround.ts)); the schools were given the rock they were missing.

| Animal                           | Before                                                        | After                                             |
| -------------------------------- | ------------------------------------------------------------- | ------------------------------------------------- |
| California sheephead             | In rock in half of all looks; passed through it 101 times     | 9 of 1,794 looks, at most 5% of its length; never |
| Icefish                          | In stones, ice or sand in 722 looks; 18 jumps of up to 1.62 m | 43 of 7,176 looks, at most 10%; none              |
| Emperor penguins                 | Crossed ice or rock 117 times                                 | Never; they use their holes                       |
| Garibaldi and señorita           | Swam through the stone hut 58 times                           | Never                                             |
| Flashlight fish and soldierfish  | Swam through the cave's boulders and arch 36 times            | Never                                             |
| Soldierfish at the cave cleaners | Its place was inside the great pillar                         | The station is on open wall and the fish is clear |
| Whitetips at the wreck           | One swam through a rock, one slept in it                      | Clear; the sleeper lies on sand                   |
| Wreck manta                      | Brushed the wreck itself in 12 of 598 looks                   | Clear                                             |
| Hairy frogfish                   | A quarter of its length in the sand                           | Sits on it                                        |
| Weddell seal and pup             | Snapped down 1.26 m and 0.76 m after breathing                | Sink back                                         |
| Pufferfish                       | Popped up to 0.9 m over ledges                                | Climbs, no faster than 0.45 m/s                   |
| Bigeye trevally                  | Spun and bobbed as the ball turned, and arrived sideways      | Turn at most 0.9 rad/s and face the way they go   |

Of these, [new tests](../../../tests/creature-baseline.test.ts) cover the sheephead, icefish, penguins, seals, pufferfish, trevally and the fish at the cave cleaners.

## Cost

Geometry is untouched. Median time of a whole simulation step, before and after, with three browsers running at once:

| Place       | Step before / after (ms) | Slowest 1% before / after (ms) | Animal draws | Animal triangles |
| ----------- | -----------------------: | -----------------------------: | -----------: | ---------------: |
| Aquarium    |                1.2 / 1.2 |                      3.2 / 3.8 |           10 |           15,236 |
| Outer reef  |                4.7 / 4.7 |                      9.1 / 7.5 |           32 |           93,024 |
| Kelp forest |                1.2 / 1.2 |                      2.5 / 3.1 |           12 |           41,408 |
| Shipwreck   |                2.8 / 2.7 |                      5.8 / 4.7 |           40 |           85,718 |
| Sea cave    |                1.3 / 1.3 |                      2.3 / 2.5 |           10 |           34,692 |
| Under ice   |                1.8 / 1.9 |                      4.3 / 3.4 |           15 |           64,164 |

An earlier version gave the schools every rock and cost up to 1.9 ms more a step in the cave. They now get only what stands in their water: the arch and the large rocks in the cave, and one box round the hut in the kelp.

## Left as it is

- Wonderpus, mimic octopus and stargazer bury themselves. The colossal squid lies on the slope. Resting sharks and the sleeping turtle settle a little into the sand.
- The sea otter drifts on its back, cuttlefish and sunfish hover, and grazing parrotfish and sheephead turn on the spot. These read as moving sideways.
- Dolphins come and go through the wreck's far wall. It is over 22 m off, in the murk.
- Glassy sweepers touch the wreck's hold in 20 of 45,448 looks, and chromis its superstructure in 3 of 81,328. The toothfish brushes the seabed in 4 of 120.

## The rest of the baseline

- **Rare discoveries:** all 22 register, open and close for viewing. The first pass found 21, with the candy crab missing.
- **Readability:** all 64 cases from the [lighting pass](../phase3-lighting/README.md) still pass.
- **Routes:** [world positions and routes](habitats.json) show no difference from the build just before this pass. Against the original capture, sharks, rays and the humpback no longer jump on their first step (up to 8.65 m then, under 5 cm now), and the humpback's tight bend has opened from 5.3 m to 9.4 m.
- **Passages:** the smoke journey crosses every passage and returns without an error.
- **Schooling:** [six blocks of 600 steps](school.json) with 61 fish: 0.2–0.4 ms at p99 (0.2–0.9 ms in the first pass), slowest 2 ms.

## Limits

These are Chromium with SwiftShader (software rendering) results. Step times are for comparison on one machine. They say nothing about frame rates on a phone or a laptop, or about Safari. A look twice a second can miss a very brief touch, and the check does not judge whether movement is beautiful; the sheets and a dive are for that. Soft plants and coral are not treated as solid.

## Repeat

Start Vite with `npm run dev -- --host 127.0.0.1 --port 5173`, set `COZY_CHROMIUM` if Chromium is not at Playwright's own path, then:

```sh
python validation/astra-creatures.py /tmp/creatures --seconds 300
python validation/astra-creatures.py /tmp/creatures --compare docs/astra/creature-baseline/creatures.json
```

The first takes about seven minutes; name one or more places to run only those. The second lists anything worse than this baseline and returns a nonzero status if there is any. After an intended change, `--gather` writes a new `creatures.json`.
