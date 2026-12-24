# Large creatures, pass 6: bottlenose dolphin and western gull

These two sit outside the game's large-creature list, so the first five passes missed them. They had 280 and 216 triangles. Each now has its own body plan, made the same way as [the sharks and rays](README.md).

![Dolphin and gull before and after](dolphin-gull-before-after.jpg)
![The pod in the wreck and the gull diving in the kelp forest](dolphin-gull-at-home.jpg)

## What changed

| Animal             | Triangles before | After | What makes it that animal now                                                                                                                                                     |
| ------------------ | ---------------: | ----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bottlenose dolphin |              280 | 1,338 | Short beak set off from a round melon by a crease, a smiling mouth, a dark eye with a bridle to the beak, three soft tones from cape to belly, a hooked fin, swept notched flukes |
| Western gull       |              216 | 2,105 | Wings built of single flight feathers with a white trailing edge and black tips, a round head, a hooked yellow bill with its red spot, a fanned tail, pink feet tucked beneath    |

The gull keeps the slim white look with black wingtips that was asked for in [the earlier remake](../../low-poly/CREATURE_REMAKES.md); its back and upper wings are now a pale grey so the feathers show. A living western gull is darker above.

## What stayed the same

- Length, wingspan, facing, node names, the pod's lanes and turns, the gull's plunge and pecking, and the gull's album entry. The dolphin still swims with its tail and the gull still beats its wings.
- Reach. `tests/large-creature-plans.test.ts` now covers both and holds each, strokes included, within 1 cm of the space its earlier model used.
- Both already used one mesh at every distance.

## How they are made

`tools/art/lowpoly/dolphin_gull.py` holds the two designs. `Hull` in `anatomy.py` can now give the spine a third tone (`cape`). Build them as described in [the first report](README.md#how-they-are-made).

## Checks

Chromium with software rendering (SwiftShader), so this says nothing about real frame rates on a device.

- **At home:** every world was watched for 300 seconds of its own time and compared with [the creature baseline](../creature-baseline/README.md). Only the extra triangles of the earlier passes differ, and both animals move exactly as before.
- **Cost:** draw calls and triangles in the six measured views are the same as after pass 5, because neither animal is there at that moment. When present, the pod of five adds 5,290 triangles and the gull 1,889, with no draw call.
- **Readability:** all 64 cases pass. These two have no case of their own.
- **Album:** the gull's card is filled and unclipped. The dolphin has no album entry.
- **Download:** the dolphin's file grew from 16 KB to 60 KB and the gull's from 11 KB to 112 KB, most of it the moving feathers.
