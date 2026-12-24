# Large creatures, pass 7: tiger shark and batfish

The shipwreck's tiger shark is the biggest shark there, but had only 266 triangles and a blurred pattern. [The shark pass](README.md) missed it because it lives in the wreck's own library, not a file of its own. The batfish beside it was as simple, so both are rebuilt here.

![Before and after](tiger-before-after.jpg)
![At home in the shipwreck](tiger-at-home.jpg)

## What changed

| Animal      | Triangles before | After | What makes it that animal now                                                                                                                                   |
| ----------- | ---------------: | ----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tiger shark |              266 | 1,668 | Broad, square snout; heavy front and slim tail; dark bars that break into spots near the head; pale belly; long upper tail lobe; eyes, gills, mouth and furrows |
| Batfish     |              268 |   844 | Steep face and round body, gold-ringed eye in a black band, swept dark-tipped fins, trailing yellow pelvic fins, fanned tail with a dark edge                   |

The batfish is above the 150–600 triangles the art direction suggests for common fish. Only three live at the wreck.

**A fault found on the way.** The remora that rides the tiger shark hovered about half a metre above its back, with the old model too. The game looked for the shark's back too far to one side, missed it and guessed a height. It now looks nearer the midline until it finds the skin. Remoras that already found their host's back keep their place.

## What stayed the same

Size, facing, node names, routes, swimming speeds, album entries and saves. Both stay within 2 cm of the space the earlier models used, strokes included. The tiger's tail now sweeps about as far as the other sharks' do, inside that space.

## How they are made

```bash
python tools/art/lowpoly/wreck_swimmers.py
```

It needs Blender's Python module. It rebuilds the two animals and replaces only those two in `wreck-extras.glb`; afterwards update the file's row in `public/assets/manifest.json`. `swap_node.mjs` also had a fault: it left the replaced model's data in the file. That is fixed.

## Checks

- All 2,050 unit tests, typecheck, lint and build pass. New tests hold both animals' space, detail and strokes, and the remora's seat.
- All nine shipwreck readability cases pass.
- The tiger shark, batfish and remora album cards are filled and unclipped through their whole turn.
- The shipwreck and the aquarium were watched for 300 seconds. Neither animal is in the standard view, so triangles and draw calls there are the same as before.
- The wreck's library grows from 814 KB to 976 KB.

Browser checks used Chromium with software rendering (SwiftShader), so this says nothing about real frame rates on a device.
