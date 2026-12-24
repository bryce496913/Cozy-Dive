# Large creatures, pass 4: penguins, turtle and sunfish

The two penguins, the green turtle and the ocean sunfish had 222–280 triangles, marked with square blocks of colour. Each now has its own body plan, made the same way as [the sharks and rays](README.md). [The sea otter and polar bear](otter-bear.md) followed.

![Penguins, turtle and sunfish before and after](divers-before-after.jpg)
![In their own worlds](divers-at-home.jpg)

## What changed

| Animal          | Triangles before | After | What makes it that animal now                                                                                                          |
| --------------- | ---------------: | ----: | -------------------------------------------------------------------------------------------------------------------------------------- |
| Emperor penguin |              276 | 1,057 | Small black head, long bill with an orange stripe, golden patch running into a yellow breast, slate back, long raised flippers         |
| Adélie penguin  |              276 |   997 | Stout, peaked crown, brick-red bill with a dark tip, white ring round the eye, black throat, pink feet, long stiff tail                |
| Green turtle    |              280 | 1,462 | A shell of real plates with rayed tones and dark seams, a rim of small ones, a scaled head with a blunt beak, long curved foreflippers |
| Ocean sunfish   |              222 | 1,202 | Flat disc, small round open mouth, calm eye, scalloped rudder for a stern, two tall curved fins, pale blotches                         |

All four have dark eyes with a rim and a glint. The old turtle's head had a black block across it and see-through gaps; it is now one closed form.

## What stayed the same

- Length, facing, node names, swimming speeds, routes, resting places and album entries. Penguins and the turtle still row with their flippers, and the sunfish still sculls with its tall fins. The turtle's stroke no longer bends the edge of its shell.
- Reach. `tests/large-creature-plans.test.ts` holds each animal, strokes included, within 1 cm of the space its earlier model used.
- Like the earlier passes, these keep their designed mesh at every distance.

## How they are made

`tools/art/lowpoly/divers.py` holds the four designs, with the turtle's `shell` built plate by plate. Build them as described in [the first report](README.md#how-they-are-made).

## Checks

Chromium with software rendering (SwiftShader), so this says nothing about real frame rates on a device.

| View        | Draw calls before / after | Triangles before / after |
| ----------- | ------------------------: | -----------------------: |
| Outer reef  |                 123 / 123 |        806,328 / 808,692 |
| Under ice   |                 115 / 115 |    1,471,167 / 1,478,865 |
| Shipwreck   |                 130 / 130 |    1,273,408 / 1,274,632 |
| Other three |                 unchanged |                unchanged |

- **At home:** every world was watched for 300 seconds of its own time and compared with [the creature baseline](../creature-baseline/README.md). Only the extra triangles differ; nothing is newly buried, jumping or crossing scenery, and step times are no higher.
- **Readability:** all 64 cases pass. The turtle's outline rose from 0.74 to 0.86; the penguins and sunfish have no case of their own.
- **Album:** the four cards are filled and unclipped.
- **Download:** the four files grew from 9–13 KB to 29–39 KB each, loaded only with their worlds.
