# Large creatures, pass 1: sharks and rays

The large animals were the least detailed in the game: 138–404 triangles for most sharks and rays, against the art direction's 600–2,500. Seven of the eight sharks were one body stretched and recoloured. This pass gives eight sharks and three rays a body plan each. [The whales](whales.md), [the seals and sea lion](seals.md), [the penguins, turtle and sunfish](divers.md), and [the sea otter and polar bear](otter-bear.md) followed, which completes the game's large-creature list. The bottlenose dolphin and western gull are not on that list and keep their earlier models.

![Sharks before and after](sharks-before-after.jpg)
![Nurse shark, whale shark and rays before and after](rays-before-after.jpg)
![Staged in their own worlds](at-home.jpg)

## What changed

| Animal                  | Triangles before | After | What makes it that animal now                                                                      |
| ----------------------- | ---------------: | ----: | -------------------------------------------------------------------------------------------------- |
| Blacktip reef shark     |              320 | 1,316 | Sickle dorsal, black on every fin tip, white sweeping up the flank                                 |
| Whitetip reef shark     |              320 | 1,260 | Slim body, blunt head, heavy brow, nasal tubes, large second dorsal, white tips                    |
| Great white shark       |              276 | 1,288 | Conical snout, deep chest, upright dorsal, keeled tail stock, crescent tail, ragged colour line    |
| Great hammerhead        |              388 | 1,388 | Nearly straight front to a tapered head, towering sickle dorsal                                    |
| Scalloped hammerhead    |              404 | 1,476 | Bowed, notched head, lower dorsal, dusky tips                                                      |
| Leopard shark           |              320 | 1,528 | Slender body, near-equal rounded dorsals, low notched tail, tapering saddles with spots between    |
| Nurse shark (and swell) |              332 | 1,280 | Broad flat head, small eyes, barbels at a small mouth, rounded dorsals far back, single-lobed tail |
| Whale shark             |              620 | 2,124 | Mouth across the front, ridges down the back, spots between bars                                   |
| Spotted eagle ray       |              368 | 1,358 | Pointed swept wings, duck-billed head, rings and spots, pelvic fins, spines                        |
| Reef manta ray          |              158 | 1,122 | Curved wings, paddle-shaped cephalic fins, open mouth, shoulder patches, belly spots and gills     |
| Bat ray                 |              138 | 1,118 | Head standing proud of the wings and running into the back, eyes on its sides, spiracles           |

All eight sharks have eyes with a rim, five gill slits a side and an underslung mouth (the whale shark's is at the front). Every fin has a leading edge, a trailing edge and a thickness.

**A fault found on the way.** The great white came from a code builder that hung its dorsal fin and top tail lobe under its belly. It is now a Blender model like the others, with its back fin on its back. The minke whale comes from the same builder and had the same fault, fixed in [the whale pass](whales.md).

## What stayed the same

- Size, facing, node names, stroke morphs, swimming speeds, routes and album entries.
- Reach. `tests/large-creature-plans.test.ts` holds each animal, strokes included, within 1 cm of the space its earlier model used, so clearances and resting places still apply. The great white is the one exception: with its fin the right way up it reaches 33 cm higher and 17 cm less deep.

## Distance

Sharks and rays now keep their designed mesh at every distance. The automatic distance version snaps corners to a grid, which tore the whale shark's spots and the eagle ray's rings into shards and pulled eyes out of shape.

## How they are made

`tools/art/lowpoly/sharks_rays.py` holds the designs and `anatomy.py` the parts: a body whose colour line follows its own edges, fins with proper edges, a ray's body and wings as one form, and eyes, gills and markings laid on the surface.

```bash
python tools/art/lowpoly/benchmark_creatures.py reef-shark
node tools/art/lowpoly/draco_glb.mjs public/assets/models/creatures/reef-shark.glb
```

The first command needs Blender's Python module (5.3 was used here). Afterwards update the file's row in `public/assets/manifest.json`.

## Checks

Chromium with software rendering (SwiftShader), so this says nothing about real frame rates on a device.

| View        | Draw calls before / after | Triangles before / after | Animal triangles before / after |
| ----------- | ------------------------: | -----------------------: | ------------------------------: |
| Outer reef  |                 123 / 123 |        795,192 / 804,780 |                93,024 / 103,208 |
| Kelp forest |                   52 / 52 |    1,213,861 / 1,218,323 |                 41,408 / 45,870 |
| Shipwreck   |                 130 / 130 |    1,270,332 / 1,273,408 |                 85,718 / 88,794 |
| Sea cave    |                   79 / 79 |        877,725 / 881,493 |                 34,692 / 38,460 |

- **At home:** every world was watched for 300 seconds of its own time and compared with [the creature baseline](../creature-baseline/README.md). No animal is more buried, jumps, crosses anything new or goes unseen; the extra triangles are the only difference.
- **Readability:** all 64 cases pass.
- **Album:** the twelve cards that use these models are filled and unclipped.
- **Download:** the ten existing models grew by 38–85 KB each. The great white was built in code and is now a 67 KB file. A player who meets all eleven downloads about 560 KB more in total, each file only when its place loads. (The shipped folder itself shrinks by about 140 KB, because the great white's unused 692 KB file is replaced.)
