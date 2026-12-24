# Large creatures, pass 2: whales

The humpback, minke and killer whale had 244–340 triangles, against the art direction's 600–2,500. Each now has its own body plan, made the same way as [the sharks and rays](README.md). The seals, penguins, turtle and the rest come next.

![Whales before and after](whales-before-after.jpg)
![Passing the reef and coming down through the ice](whales-at-home.jpg)

## What changed

| Animal       | Triangles before | After | What makes it that animal now                                                                                                         |
| ------------ | ---------------: | ----: | ------------------------------------------------------------------------------------------------------------------------------------- |
| Humpback     |              340 | 1,816 | Knobs over a broad head, long downturned mouth, throat pleats, lumpy flippers a third of its length, low hump of a fin, ragged flukes |
| Minke whale  |              244 | 1,444 | Slim body, sharp ridged snout, throat pleats, hooked fin set well back, narrow flippers, pale sweep on the flank                      |
| Killer whale |              280 | 1,314 | Rounded head, tall fin, broad paddles, oval eye patch, white belly flaring up each flank, grey saddle behind the fin                  |

All three have eyes with a rim, blowholes, notched flukes with pale undersides, and fins with a proper edge and thickness. The humpback's back is now slate blue; it had been close to violet.

**The minke's fault is fixed.** The code builder it came from hung its back fin under its belly, on a body 40% as deep as it was long. It is now a Blender model at a whale's proportions, with its fin on its back.

## What stayed the same

- Length, facing, node names, stroke morphs, swimming speeds, routes and album entries.
- Reach. `tests/large-creature-plans.test.ts` holds each whale, strokes included, within the space its earlier model used, so the ice holes and the reef lane keep their clearance. The minke needs less: it is 40% shallower than before.
- Like the sharks and rays, whales keep their designed mesh at every distance, so the killer whale's patches are never torn.

## How they are made

`tools/art/lowpoly/whales.py` holds the three designs. Build them as described in [the first report](README.md#how-they-are-made).

## Checks

Chromium with software rendering (SwiftShader), so this says nothing about real frame rates on a device.

- **Cost on the outer reef:** draw calls unchanged at 123; triangles 804,780 → 806,328. The other worlds draw the same as before. Under the ice, the visiting whales add about 1,200 triangles for a minke and 1,000 for each killer whale while they are there.
- **Step time:** the first reef reading was higher than last pass's (6.7 ms against 4.4 ms). Running the previous code and this one in turn on the same machine gave 6.7 and 5.7 ms before, 5.5 and 6.2 ms after, so the machine was slower, not the whales.
- **At home:** every world was watched for 300 seconds of its own time and compared with [the creature baseline](../creature-baseline/README.md). Only the extra triangles differ; nothing is newly buried, jumping or crossing scenery.
- **Readability:** all 64 cases pass. None includes a whale, so the three were also staged at full size against water, reef and ice; all five of those cases pass too.
- **Album:** the three cards are filled and unclipped.
- **Download:** the humpback grew from 22 to 81 KB and the killer whale from 17 to 69 KB. The minke was built in code and is now a 65 KB file, each loaded only with its world.
