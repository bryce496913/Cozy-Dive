# Astra A08 | Coral, sponges and reef architecture

![Tank west, tank east and outer reef: before above, after below](reef-before-after.jpg)

The first part of A08 (the wreck's encrusting and barrel sponges, its soft coral, and recolouring) is in [phase3](../phase3/README.md). This part covers the shared coral library and how gardens are composed.

## Forty-eight colonies

![The library: branching, cauliflower, massive, brain, plate, sponge, soft, fan](library.jpg)

Eight families had three shapes each. They now have six:

| Family      | Forms                                                                        |
| ----------- | ---------------------------------------------------------------------------- |
| Branching   | Staghorn, bottlebrush, elkhorn, corymbose                                    |
| Cauliflower | Blunt clubs, upright paddles                                                 |
| Massive     | Broad lobes, many small knobs                                                |
| Brain       | Carved ridges that wander over the dome between dark valleys                 |
| Plate       | Tables, tiered shelves, a spiral, a lettuce rosette, a vase                  |
| Sponge      | Fluted barrels, an open vase, pipes, chimneys, all with real recessed mouths |
| Soft        | Toadstools, fingers, blossom heads                                           |
| Fan         | An open net, a candelabra                                                    |

They share one material and one set of palettes. Colour runs from a dark root to a pale growing edge. The meshes come from `tools/art/lowpoly/coral_designs.py`.

## Placement stays put

Placement knows three _slots_ per family: a box, a root and a body, frozen in `coralSeats.ts` from the previous library. Each slot has two designs, fitted to that box and rooted where the old colony stood. New art can therefore not move a colony into a swimming corridor or away from an animal's perch. Do not regenerate the seats from new art.

## Composition

- Gardens were a random family and colour per colony. They are now irregular patches of one species and colour, with about one colony in five a stray.
- Garden rules are unchanged: spacing, corridors, keep-outs, and exterior-only growth at the wreck. The families in a garden changed, so colonies inside it settle in different spots.
- Colony counts: tank 368, outer reef 677 and wreck rocks 56, all unchanged. The sea cave went from 854 to 850 and the Antarctic from 279 to 255.
- On the wreck, some sea fans, black corals, wire corals and plate corals took other spots, chosen by the same rules.
- The transparent Antarctic sponges and their draw order were not touched.

## Distance

- The near and distant shape of a colony now share one form and one size. The distant plates used to be about a fifth smaller.
- **Fixed:** gardens measured their switch distance from the world's origin, so most showed one level wherever the diver was. They now measure from the garden's own edge (8 m, or 10 m in the outer reef).
- The outer reef's hard corals were drawn from the coarse distant shape even up close. They now have the full shape within 9 m.
- The wreck's black coral and plate corals gained a distant shape.

## Measurements

| View            | Triangles before |     After | Change | Coral before |   After | Calls     | Median ms     |
| --------------- | ---------------: | --------: | -----: | -----------: | ------: | --------- | ------------- |
| Tank west       |          961,078 |   928,099 |  -3.4% |      570,526 | 392,922 | 95 / 94   | 770 / 620     |
| Tank east       |          969,435 |   938,556 |  -3.2% |      579,363 | 426,698 | 97 / 97   | 749.5 / 747   |
| Tank near       |          884,951 |   855,311 |  -3.3% |      560,630 | 381,782 | 75 / 75   | 582.5 / 564.5 |
| Outer reef wide |          736,427 |   712,630 |  -3.2% |      350,524 | 330,995 | 120 / 123 | 335.5 / 364   |
| Outer reef east |          587,309 |   642,242 |  +9.4% |      350,524 | 411,509 | 101 / 108 | 280 / 305     |
| Outer reef west |          568,780 |   650,437 | +14.4% |      350,524 | 407,592 | 93 / 101  | 224.5 / 225.5 |
| Wreck deck      |        1,057,511 | 1,070,588 |  +1.2% |      675,405 | 767,457 | 115 / 115 | 384.5 / 345.5 |
| Wreck bow       |        1,842,395 | 1,394,591 | -24.3% |    1,195,655 | 751,551 | 165 / 167 | 534.5 / 540.5 |
| Sea cave ledge  |          808,113 |   828,601 |  +2.5% |      534,000 | 444,480 | 42 / 42   | 272 / 225.5   |
| Sea cave corner |          750,143 |   799,571 |  +6.6% |      534,000 | 479,335 | 39 / 39   | 201 / 225     |
| Antarctic       |        1,213,928 | 1,222,688 |  +0.7% |      214,239 | 185,629 | 52 / 52   | 581 / 678.5   |

"Coral" counts every coral in the world at its current level, in view or not. The outer reef's side views cost more because corals beside the diver are now drawn in full; before, they were always coarse. [Before](before.json) and [after](after.json).

The coral mesh source grew from 230 KB to 300 KB gzipped. Every world still releases to the same resource counts.

These are Chromium with SwiftShader, two runs each way in the order before, after, after, before. Times vary by a fifth or more between runs, so read them as no clear change. They do not predict frame rates on a real GPU, and Safari and real devices were not tested.

## Kept

All 22 checked sightings are still found and the blacktip school has no unsafe positions ([habitats.json](habitats.json)). One animal moved: the candy crab, by 0.34 m, because it rides the crown of its soft coral.

## Repeat

```bash
python tools/art/lowpoly/coral_library.py   # needs bpy and numpy
python validation/astra-coral.py OUTDIR     # needs the dev server running
```
