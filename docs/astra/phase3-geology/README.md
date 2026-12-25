# Astra A10 | Geological formations

![Tank, outer reef cliff and kelp wall, then cave pillar, cave boulders and Antarctic outcrop: before above, after below](before-after.jpg)

Stone was smooth and evenly toned. It now has beds, partings, joints, silt and seep stains, from one description of how the rock was laid down and worn (`src/environment/shared/Strata.ts`).

## One geology per world

| World                      | Rock                                                                     |
| -------------------------- | ------------------------------------------------------------------------ |
| Aquarium and outer reef    | Pale limestone, thin and nearly level beds                               |
| Kelp forest and its grotto | Dark sandstone and shale, steeply tilted, closely jointed                |
| Sea cave and shipwreck     | Limestone in beds over a metre thick, with dark streaks of seeping water |
| Antarctic                  | Finely banded, folded gneiss                                             |

- **Layering.** Beds differ in thickness, hardness and tone, and gently fold. They follow position in the world, so they run on from rock to wall to tunnel mouth.
- **Erosion.** Soft beds are worn back, hard beds stand proud, and shade gathers beneath their ledges. Partings open and pinch out along the rock.
- **Joints.** Upright cracks cross only the hard beds, and shift from one bed to the next.
- **Material.** Silt settles on level tops. Run-off stains steep faces.
- Detail fades out before it would be finer than a pixel, so distant rock does not shimmer.
- Icebergs and sea ice are unchanged and keep their crisp facets. The seabeds are unchanged.

There are no new textures, models, draw calls or triangles. Cutting the kelp stone adds about an eighth of a second to building that world (75,000 triangles in 124 ms here).

## Animals come first

The rule is that stone may only be **worn back, never built out**. Colliders are made from the uncut stone.

- In the kelp forest the boulders and wall ledges are really cut, by up to 16 cm, before life settles on them.
- Everywhere else the relief is in the shading alone. Cutting the cave's stone was tried and dropped: it moved the cave's coral gardens, and their colliders with them.

| Asked for                | Check                                                                                                       | Result                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Existing collision       | Fingerprint of every collider list, to 0.1 mm                                                               | Identical in all six worlds                               |
| Cave entrances and exits | The same fingerprints cover the tunnels, crevices, wreck maze and seals. The mouths' shapes were not edited | Identical                                                 |
| Shark and ray clearance  | Nearest drawn stone (measured out to 4 m) to 40 patrolling animals, 400 points along each route             | None closer. Leopard sharks and bat rays gain up to 12 cm |
| Schooling corridors      | The same distance for every sampled fish in six schools                                                     | None closer. The kelp school gains 2 cm                   |
| Miniature habitats       | Shelters, perches and visibility at the 22 checked sightings ([habitats.json](habitats.json))               | Unchanged. No unsafe school positions                     |
| Photography              | The same 22 sightings, with their sight lines                                                               | All still found                                           |

The patrol count includes turtles, whales and the cave's whitetip as well as sharks and rays.

## Measurements

| View               | Triangles | Calls | Median ms before / after |
| ------------------ | --------: | ----: | ------------------------ |
| Tank ridge         |   876,142 |   111 | 799 / 744                |
| Tank terraces      |   934,551 |    89 | 685 / 693                |
| Outer reef cliff   |   529,287 |    93 | 105.5 / 116.5            |
| Outer reef gardens |   641,930 |   106 | 253.5 / 267              |
| Outer reef mouth   |   533,018 |    91 | 105 / 133                |
| Outer reef shelf   |   701,371 |   101 | 226.5 / 242              |
| Kelp wall          |   874,059 |    49 | 264 / 269.5              |
| Kelp mouth         |   899,229 |    35 | 192 / 207.5              |
| Kelp side          |   882,567 |    38 | 268.5 / 251.5            |
| Wreck wall         |   192,598 |    23 | 255.5 / 250              |
| Cave wall          |   820,917 |    41 | 256.5 / 224.5            |
| Cave pillar        |   832,895 |    55 | 221 / 227                |
| Cave entrance      |   708,508 |    44 | 201.5 / 217              |
| Cave boulders      |   876,757 |    45 | 329.5 / 339              |
| Antarctic outcrop  | 1,122,341 |    51 | 440.5 / 480              |
| Antarctic stones   | 1,237,180 |    50 | 623.5 / 588.5            |

Triangles, calls and resident geometries and textures are the same before and after. [Before](before.json) and [after](after.json).

Summed over the views the time is level (+0.4%), and single views vary by about a tenth either way between runs. The cost is in the pixels stone covers, so a view filled by bare rock pays most: the outer reef's mouth took 27% longer. A first version of the shader cost about 6% overall and up to 24% in the cave and kelp. It now works out each bed once and skips joints too far off to see.

These are Chromium with SwiftShader, which draws on the processor, two runs each way in alternation. They do not predict frame rates on a real GPU. Safari and real devices were not tested.

## Repeat

```bash
python validation/astra-geology.py OUTDIR         # needs the dev server running
python validation/astra.py OUTDIR --habitats
```
