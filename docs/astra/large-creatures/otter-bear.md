# Large creatures, pass 5: sea otter and polar bear

The last two on the game's large-creature list. They had 420 and 482 triangles, with loose stick-like legs and spikes for ears. Each now has its own body plan, made the same way as [the sharks and rays](README.md). The bottlenose dolphin and western gull are not on that list; they keep their earlier, simpler models.

![Sea otter and polar bear before and after](otter-bear-before-after.jpg)
![The otter afloat in the kelp forest](otter-at-home.jpg)

## What changed

| Animal     | Triangles before | After | What makes it that animal now                                                                                                                                  |
| ---------- | ---------------: | ----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sea otter  |              420 | 1,392 | Pale broad head running into a bib, big nose, whiskers, forepaws folded on the chest, webbed hind feet, flat tail                                              |
| Polar bear |              482 | 1,878 | Long neck, flat narrow head with a Roman nose, small round ears, high hips, jointed legs that grow out of the shoulders and haunches, paws with toes and claws |

The otter is mostly seen floating on its back from below, so its chest, paws and chin were designed for that view.

**The polar bear is not in the game.** It was taken out after a playtest, and nothing loads its model. It was redone so that nothing on the list is left in the old style, and it costs players no download. Bringing it back would be a separate decision.

## What stayed the same

- Length, facing, node names, routes, floating and diving, and the otter's album entry. The otter still swims with its back and tail, and the bear still paddles.
- Reach. `tests/large-creature-plans.test.ts` holds each animal, strokes included, within 1 cm of the space its earlier model used.
- Like the earlier passes, these keep their designed mesh at every distance.

## How they are made

`tools/art/lowpoly/otter_bear.py` holds the two designs. `limb`, new in `anatomy.py`, builds a leg that never twists as it bends. Build them as described in [the first report](README.md#how-they-are-made).

## Checks

Chromium with software rendering (SwiftShader), so this says nothing about real frame rates on a device.

- **At home:** every world was watched for 300 seconds of its own time and compared with [the creature baseline](../creature-baseline/README.md). Only the extra triangles of the earlier passes differ; nothing is newly buried, jumping or crossing scenery.
- **Cost:** draw calls and triangles in the six measured views are the same as after pass 4. The otter is not in the kelp forest's measured view; when it is in sight it adds 972 triangles and no draw call.
- **Readability:** all 64 cases pass. The otter has no case of its own.
- **Album:** the otter's card is filled and unclipped.
- **Download:** the otter's file grew from 20 KB to 65 KB, loaded only with the kelp forest or its card.
