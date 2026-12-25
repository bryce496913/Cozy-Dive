# Astra A12B | Water, fog, depth and atmosphere

![Views before on the left and after on the right](before-after.jpg)

## What was wrong

Fog and the water behind it were two separate paints. Five of the six places had one flat colour in every direction, so looking up, across or down gave the same water. The outer reef did have a gradient behind it, but its fog did not know about it: the far seabed faded to mid blue in front of water painted almost black, and the reef ended in a hard dark band.

## What changed

| Part                 | Before                                                | After                                                                                                                              |
| -------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Colour of the water  | Flat, except behind the outer reef                    | Brighter looking up, darker looking down. The cave has a roof, so it darkens both ways and the skylight stays the only bright spot |
| Fog and background   | Separate colours                                      | One colour function for both, so far things sink into exactly the water behind them                                                |
| Distance             | Depth along the view, so things cleared as you turned | True distance                                                                                                                      |
| Past the reef's edge | Black at any downward angle                           | Black where the view really falls away; blue over the reef itself                                                                  |
| Far silhouettes      | A fixed blue that showed bright against the dark      | A shade of the water behind them, with their feet faded out                                                                        |
| Drifting specks      | Same everywhere; popped in at the edge of their field | Brighter inside a shaft of light; fade in and out at the edge                                                                      |

The aquarium keeps its even water: it is a small lit box, and the office shows through its glass.

Fog density is unchanged in every place. Measuring true distance alone would have thickened the water towards the edges of the screen, by up to half as far again in the corners. The whole is eased by 12% to share that out, so the middle of the screen is a little clearer than before and the edges a little thicker.

Colours for each place are `open` in `src/config/waterProfiles.ts`. The shared colour function is `waterToward` in `src/rendering/deepFog.ts`.

## Checks

| Check                                    | Result                                                              |
| ---------------------------------------- | ------------------------------------------------------------------- |
| A12 creature readability at seven metres | All 42 staged animals and all 22 miniatures still meet their limits |
| Reduced motion                           | Nothing new moves                                                   |
| Collision, routes and placement          | Not touched                                                         |

[Readability in the new water](readability.json)

## Performance

| Place       | Change in drawing time |
| ----------- | ---------------------: |
| Aquarium    |                  +0.2% |
| Outer reef  |                  −0.9% |
| Kelp forest |                  +3.8% |
| Shipwreck   |                  +4.1% |
| Sea cave    |                  −1.6% |
| Antarctic   |                  +1.8% |

Median drawing time over fixed views of each place, two rounds, old and new side by side. This is Chromium with software rendering: it compares the two versions and says nothing about frame rates on a real device. The four places that had a flat background draw one more object, a shell of 528 triangles. It is drawn after the solid scenery, so it only costs where open water shows.

## Limits

- Chromium emulation only. No Safari, phone or real graphics card was tested.
- The brighter specks are subtle. They show best close to a shaft.

## Running it

```bash
COZY_URL=http://127.0.0.1:5173/ python validation/astra-composition.py /tmp/water --wide --water
```
