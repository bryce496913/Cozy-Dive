# Large creatures, pass 3: seals and the sea lion

The four seals were one 268-triangle body in different colours, with a black block for an eye; the sea lion had 288. Each now has its own body plan, made the same way as [the sharks and rays](README.md). The penguins, turtle, sunfish, sea otter and polar bear are still to come.

![Seals and the sea lion before and after](seals-before-after.jpg)
![At home in the kelp and under the ice](seals-at-home.jpg)

## What changed

| Animal              | Triangles before | After | What makes it that animal now                                                                                      |
| ------------------- | ---------------: | ----: | ------------------------------------------------------------------------------------------------------------------ |
| Harbour seal        |              268 | 1,267 | Plump, round dog-like head on a short neck, dark blotches                                                          |
| Weddell seal        |              268 | 1,264 | Small neat head with an upturned mouth on a barrel of a body, silver flecks                                        |
| Weddell seal pup    |              268 | 1,080 | Large round head and eyes, soft short body, oversized paws, plain coat                                             |
| Leopard seal        |              268 | 1,335 | Long body, flat heavy-jawed head with a gape running back below a small eye, spotted throat, long pointed flippers |
| California sea lion |              288 | 1,128 | Dog's muzzle, furled ears, long neck, deep chest, great smooth foreflippers                                        |

All five have dark eyes with a rim and a glint, whisker pads and whiskers, a nose with two slits and a mouth. Their flippers are webbed fans with a ridge along each digit; the sea lion's foreflippers are smooth wings.

## What stayed the same

- Length, facing, node names, swimming speeds, routes, resting places and album entries. True seals still scull with the hind end, and the sea lion still flies with its foreflippers.
- Reach. `tests/large-creature-plans.test.ts` holds each animal, strokes included, within 1 cm of the space its earlier model used.
- Like the earlier passes, these keep their designed mesh at every distance.

## How they are made

`tools/art/lowpoly/seals.py` holds the five designs, and `anatomy.py` gained `paw`, the webbed flipper. Build them as described in [the first report](README.md#how-they-are-made).

## Checks

Chromium with software rendering (SwiftShader), so this says nothing about real frame rates on a device.

- **Cost:** draw calls unchanged. Kelp forest 1,218,323 → 1,219,217 triangles; under the ice 1,470,171 → 1,471,167. The other worlds draw the same, and step times match the last pass.
- **At home:** every world was watched for 300 seconds of its own time and compared with [the creature baseline](../creature-baseline/README.md). Only the extra triangles differ; nothing is newly buried, jumping or crossing scenery.
- **Readability:** all 64 cases pass, including the Weddell seal, the pup and the leopard seal. The leopard seal's grey is close to its water, as before: its outline scores 0.56 against a limit of 0.45, and its edge 0.057 against 0.05.
- **Album:** the five cards are filled and unclipped.
- **Download:** the four seals grew from 14 KB to 49–59 KB each and the sea lion from 11 to 32 KB, each loaded only with its world.
