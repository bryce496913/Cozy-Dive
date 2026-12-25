# Astra A09 | Plants, kelp and underwater vegetation

![Kelp forest before (left) and after (right): lane, grove, tunnel wall](kelp-before-after.jpg)

## One current

`src/environment/shared/UnderwaterCurrent.ts` holds the one current every plant answers. It sets broadly one way, its strength swells and eases over minutes between about a third and full, and each surge travels downstream, so neighbours bend a moment apart. The shaders and the CPU (the candy crab rides its coral) use the same numbers, and a test runs the shader's own arithmetic against the CPU version.

| Plant                          | How it answers                                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Giant kelp                     | Bends as a long curve, each metre lagging the one below. A fifth of its motion is its own slow wander. Blades stream and flutter |
| Young kelp at the tunnel wall  | Moves for the first time                                                                                                         |
| Seagrass                       | Limber all the way up, with a quick ripple of its own                                                                            |
| Caulerpa, red algae, Halimeda  | Progressively stiffer: the calcified Halimeda moves only near its tips                                                           |
| Strap algae (cave, Antarctic)  | Tips trail the base by 2.4 s                                                                                                     |
| Bushy algae (Antarctic, wreck) | Follows at once with a livelier ripple. The wreck's algae move for the first time                                                |

Every base stays still. Reduced motion stops the current for every plant; kelp still leans away from the diver, as before. With reduced motion on, five seconds of plant updates changed no pixels in any of the four worlds.

## Kelp geometry

- Near and distant shapes grow from the same random numbers, so stipes, bulbs and blades are in the same places. The distant shape has fewer facets.
- A plant changes shape at 10.5 m and back at 9 m. The blade flutter eases out by 9 m, so it is already still when the shapes swap.
- Parts share their vertices, so each is bent in the shader once, not up to six times.
- Blades fold along a darker midrib and pale to amber at the tip. Old low blades are olive and young high ones golden, and each grove has its own shade.
- The plants at the foot of the tunnel wall were the tank's whole three-plant stand, about 12,000 triangles, shrunk to a sprig. They are now young kelp, 1.4 to 2.4 m tall.

## Measurements

| Kelp view | Triangles before |     After | Reduction | Plant vertices before |   After | Calls   | Median ms       |
| --------- | ---------------: | --------: | --------: | --------------------: | ------: | ------- | --------------- |
| Lane      |        2,305,797 | 1,147,675 |     50.2% |             4,527,258 | 316,456 | 42 / 49 | 1,058.5 / 690.5 |
| Grove     |        2,019,917 | 1,209,573 |     40.1% |             3,664,950 | 333,328 | 36 / 43 | 808.5 / 517.5   |
| Canopy    |        1,921,969 | 1,072,147 |     44.2% |             3,383,712 | 243,759 | 37 / 44 | 373.5 / 208     |
| Floor     |        2,281,311 | 1,141,169 |     50.0% |             4,456,548 | 311,515 | 38 / 45 | 1,136.5 / 696   |
| Wall      |        1,337,949 |   956,231 |     28.5% |             1,632,030 | 124,945 | 37 / 37 | 429 / 311       |

[Before](before.json) and [after](after.json). The distant shapes cost up to seven more draws. In the Phase 1 fixed view the forest went from 2,128,925 to 1,092,805 triangles. The other worlds' counts are unchanged but for the wreck, up 688 because its moving algae need a wider culling margin. Every world released to the same resource counts as before.

These are Chromium with SwiftShader at 800 × 600: four synchronous draws per view. They show a large change; they do not predict frame rates on a real GPU.

## Habitat checks

- All 22 rare sightings remain, and the school had no unsafe positions. The [comparison](habitats.json) with Phase 3 has one difference: the candy crab was 2.9 cm away, because the coral it holds moves in the new current. It stayed visible (386 changed pixels, 397 before).
- Placement is unchanged for the cave, Antarctic and wreck algae. Attachment samples a template's vertices, so sharing them moved the seat of 66 of the 217 forest and wall kelp plants by up to 22 cm. The same plants are drawn, and on average they now sit slightly closer to where they were planned.
- No collision, swimming corridor or fish habitat data changed.

![Kelp and wreck algae at four-second intervals](motion.jpg)

## Not verified

- The motion was checked in stepped stills. Its feel, and the change of kelp shape while swimming, need a play-through at normal speed.
- Physical desktop and phone performance remains unmeasured.
- Aquarium and outer-reef plants keep their geometry; only their motion changed.

## Repeat locally

Run Vite on port 5173 with Chromium and Python Playwright available. Time one world at a time.

```sh
python validation/astra-vegetation.py /tmp/kelp KelpForest
python validation/astra-vegetation.py /tmp/others SeaCave UnderIce Shipwreck
python validation/astra.py /tmp/habitats --habitats
python validation/compare-habitats.py /tmp/habitats/habitats.json docs/astra/phase3-vegetation/habitats.json
```
