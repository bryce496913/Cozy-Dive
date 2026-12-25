# Astra | Coral, sponges and reef architecture

[Illustrated review](reef-review.pdf) · [Eight shared families](families.png)

[Compare the templates](templates.png) in the original, near and distant columns. The rows show encrusting sponge, barrel sponge and soft coral. The sheet uses controlled light with one palette colour per row. See the [deck](after/deck.jpg) and [exterior](after/exterior.jpg) for in-game lighting.

## Geometry budget

| Wreck family      | Instances | Original triangles per colony |  Near | Distant | Original batch | All near | All distant |
| ----------------- | --------: | ----------------------------: | ----: | ------: | -------------: | -------: | ----------: |
| Encrusting sponge |       285 |                         2,184 |   800 |     154 |        622,440 |  228,000 |      43,890 |
| Soft coral        |       195 |                         2,300 | 1,403 |     532 |        448,500 |  273,585 |     103,740 |
| Barrel sponge     |        70 |                         3,476 | 1,632 |     378 |        243,320 |  114,240 |      26,460 |
| Total             |       550 |                               |       |         |      1,314,260 |  615,825 |     174,090 |

These are capacity figures. Normal rendering mixes both tiers, skips withheld placements and culls outside the view. The original geometry is still generated for attachment and wildlife placement, then retired before drawing. The extra template generation has a startup cost. No load time or allocation savings are claimed.

## Scene measurements

| Camera                          | Scene triangles before | Scene triangles after | Reduction | Calls before / after | Median ms before / after |
| ------------------------------- | ---------------------: | --------------------: | --------: | -------------------: | -----------------------: |
| [Deck](before/deck.jpg)         |              1,625,544 |             1,057,661 |     34.9% |            112 / 115 |            2,434 / 1,939 |
| [Exterior](before/exterior.jpg) |              2,013,655 |             1,251,537 |     37.8% |            122 / 125 |          2,417.5 / 1,859 |
| [Hold](before/hold.jpg)         |              1,309,530 |               814,124 |     37.8% |              86 / 89 |            1,849 / 1,385 |

At the exterior camera the three families alone went from 1,021,944 to 259,603 submitted triangles. Encrusting sponges fell from 469,560 to 76,392, barrel sponges from 205,084 to 63,684 and soft corals from 347,300 to 119,527.

The [original](before/growth.json) and [updated](after/growth.json) captures use the same 800 × 600 viewport, three fixed poses and paused simulation. Samples use Chromium with SwiftShader and a synchronous pixel read after each draw, excluding one warm-up draw. Four observations at each camera can show a gross change but cannot predict sustained gameplay frame rates or device GPU time. The hold checks submissions through the frustum even where steel occludes the exterior. It does not imply interior plant placement.

## Visual changes and safeguards

- Branching corals have brighter tips, cauliflower colonies have denser colour at the crown, plates show growth bands and the brain coral palette separates raised tissue from grooves. Fans, soft coral, massive coral and tube sponges have their own tone profiles. Garden colonies share local colour variation in both tiers without moving roots or consuming placement randomness.
- Wreck soft corals branch asymmetrically and end in three capped lobes that simplify to a single cluster. Barrel sponges retain an open, shaded centre and a rolled rim. Encrusting sponges keep raised vents with broader shadows on a lighter mesh.
- Each family shares geometry across instances. Existing sponge, tissue and crust materials are reused. The opaque wreck batches split by projected size with hysteresis, tracking original colour and transform together. Each split costs at most one additional draw. The Antarctic transparent sponges stay in their original batch.
- The three transform digests match across captures. Attachment, collision, hull openings and deck-only garden rules still use the original data. The [habitat run](habitats.json) matched all 22 Phase 2B discovery positions and returned zero unsafe fish samples in 91,500 checks. The [spatial check](spatial.json) compared the same paused frame and detail levels with and without frustum compaction. The wreck exterior, hold and Antarctic views matched pixel for pixel. This checks offscreen culling at three cameras. It cannot rule out every visible level transition in motion.

## Repeat locally

Run Vite on port 5173 with Chromium and Python Playwright available. Run the timing capture alone.

```sh
python validation/astra-growth.py /tmp/reef
python validation/astra.py /tmp/habitats --habitats
python validation/compare-habitats.py /tmp/habitats/habitats.json docs/astra/phase2b/habitats.json
python validation/astra.py /tmp/spatial --spatial
```
