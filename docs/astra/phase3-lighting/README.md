# Astra A12 | Lighting and materials

![Ten staged animals, before above and after below](before-after.jpg)

The Phase 2 comparison put every animal seven metres away in the aquarium and judged it by eye. This pass turned that into requirements, measured in each animal's own world, and then lit the ones that missed.

## Requirements

The model stands seven metres from the eye, against the backdrop that suits it least. The frame is compared with the same frame without it, along its exact outline. Differences are in OKLab, where 0.035 counts as visible.

| Kind                                                     | Visible outline | Mean difference along it |
| -------------------------------------------------------- | --------------: | -----------------------: |
| Large animals, and small ones coloured to be seen        |    at least 45% |           at least 0.050 |
| Small animals coloured like their water or their dark    |    at least 33% |           at least 0.030 |
| Rare miniatures, from their viewing spots about 1 m away |    at least 70% |           at least 0.070 |

No staged animal may be more than 0.15 lighter than its surroundings, so nothing glows. An animal crossing a shaft must be lighter in it than beside it.

The limits were set after seeing the first measurements. They mark what looked readable in the pictures while leaving camouflage alone; they are not a published standard. The harness fails when a case misses, so later passes cannot lose this quietly.

## What the measurements said

- **Rays on sand already read**, by being dark on pale. So do seals and small fish seen from below against the ice. The first version of the new light made them paler and _worse_. It now fades out when looking steeply down or up.
- **Sharks were lost** against the cave wall, the wreck's hull and the open reef water: they had the same value as what was behind them.
- **Dark fish in the hold** had no edge the torch could find.
- **Pale fish under the ice** split two ways. The icefish vanished against open water. The silverfish is so light already that extra light bleached it, so pale animals now take little of it.
- **All 22 miniatures already passed.** Their materials are unchanged.

## What changed

Animals now take three things from the water (`src/rendering/atmosphere/AnimalLight.ts`), set for each world in `src/config/waterProfiles.ts`:

| Light  | Effect                                                                                                                                          |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Graze  | Daylight along the edge of the back. The belly keeps its own tone.                                                                              |
| Bounce | Faint light scattered up from the water. Only in the wreck, the cave and under the ice.                                                         |
| Shaft  | An animal crossing a beam brightens on its back. The beams' positions moved to `src/config/lightBeams.ts`, which the drawn shafts now read too. |

It is a small addition to the existing animal shader. There are no new lamps, textures, draw calls or triangles. Fog, exposure, scenery light and every species' colours are unchanged. The gull, above the water, is left out, and so are the tank's moray and host anemone, which have their own shaders.

## Results

28 of 42 staged cases met the limits before, and all 42 do now, along with all 22 miniatures. The misses include one that read well but did not brighten in its shaft.

| Place       | Animal / backdrop         | Outline before | after | Difference before | after | Kind        | Before   | After |
| ----------- | ------------------------- | -------------: | ----: | ----------------: | ----: | ----------- | -------- | ----- |
| Aquarium    | Chromis / reef            |            87% |   87% |             0.097 | 0.097 | clear       | pass     | pass  |
| Aquarium    | Tang / water              |           100% |  100% |             0.166 | 0.166 | clear       | pass     | pass  |
| Aquarium    | Cardinalfish / reef       |            88% |   88% |             0.127 | 0.127 | clear       | pass     | pass  |
| Aquarium    | Blue tang / in a shaft    |            95% |   95% |             0.166 | 0.150 | clear       | pass     | pass  |
| Aquarium    | Blue tang / beside it     |            95% |   95% |             0.157 | 0.157 | clear       | pass     | pass  |
| Outer reef  | Eagle ray / sand          |            86% |   86% |             0.108 | 0.108 | clear       | pass     | pass  |
| Outer reef  | Manta / sand              |            78% |   78% |             0.104 | 0.104 | clear       | pass     | pass  |
| Outer reef  | Eagle ray / water         |            79% |   80% |             0.076 | 0.076 | clear       | pass     | pass  |
| Outer reef  | Reef shark / reef         |            50% |   56% |             0.043 | 0.054 | clear       | **miss** | pass  |
| Outer reef  | Reef shark / water        |            51% |   58% |             0.043 | 0.055 | clear       | **miss** | pass  |
| Outer reef  | Blue tang / reef          |            46% |   48% |             0.041 | 0.040 | camouflaged | pass     | pass  |
| Outer reef  | Blue tang / in a shaft    |            30% |   36% |             0.029 | 0.033 | camouflaged | **miss** | pass  |
| Outer reef  | Blue tang / beside it     |            49% |   44% |             0.035 | 0.032 | camouflaged | pass     | pass  |
| Kelp forest | Bat ray / sand            |            93% |   93% |             0.237 | 0.237 | clear       | pass     | pass  |
| Kelp forest | Leopard shark / sand      |            89% |   89% |             0.140 | 0.140 | clear       | pass     | pass  |
| Kelp forest | Garibaldi / kelp          |            90% |   90% |             0.082 | 0.081 | clear       | pass     | pass  |
| Kelp forest | Blacksmith / water        |            84% |   84% |             0.087 | 0.087 | clear       | pass     | pass  |
| Kelp forest | Garibaldi / in a shaft    |            99% |   98% |             0.097 | 0.095 | clear       | **miss** | pass  |
| Kelp forest | Garibaldi / beside it     |           100% |  100% |             0.092 | 0.092 | clear       | pass     | pass  |
| Shipwreck   | Sweeper / hold            |            61% |   76% |             0.042 | 0.058 | clear       | **miss** | pass  |
| Shipwreck   | Grouper / hold            |            18% |   55% |             0.024 | 0.050 | clear       | **miss** | pass  |
| Shipwreck   | Soldierfish / hold        |            34% |   46% |             0.029 | 0.035 | camouflaged | **miss** | pass  |
| Shipwreck   | Reef shark / hull         |            29% |   47% |             0.031 | 0.059 | clear       | **miss** | pass  |
| Shipwreck   | Eagle ray / sand          |            81% |   81% |             0.082 | 0.082 | clear       | pass     | pass  |
| Sea cave    | Whitetip / west wall      |            45% |   55% |             0.047 | 0.069 | clear       | **miss** | pass  |
| Sea cave    | Whitetip / east wall      |            44% |   51% |             0.045 | 0.068 | clear       | **miss** | pass  |
| Sea cave    | Nurse shark / west wall   |            48% |   57% |             0.050 | 0.078 | clear       | pass     | pass  |
| Sea cave    | Whitetip / floor          |            73% |   73% |             0.105 | 0.105 | clear       | pass     | pass  |
| Sea cave    | Soldierfish / wall        |            28% |   36% |             0.027 | 0.032 | camouflaged | **miss** | pass  |
| Sea cave    | Turtle / water            |            81% |   72% |             0.102 | 0.091 | clear       | pass     | pass  |
| Sea cave    | Whitetip / in the shaft   |            57% |   64% |             0.056 | 0.061 | clear       | pass     | pass  |
| Sea cave    | Whitetip / beside it      |            43% |   52% |             0.040 | 0.056 | clear       | **miss** | pass  |
| Antarctic   | Weddell seal / ice        |            90% |   90% |             0.121 | 0.121 | clear       | pass     | pass  |
| Antarctic   | Seal pup / ice            |            91% |   91% |             0.144 | 0.144 | clear       | pass     | pass  |
| Antarctic   | Leopard seal / water      |            55% |   52% |             0.053 | 0.055 | clear       | pass     | pass  |
| Antarctic   | Silverfish / water        |            56% |   75% |             0.042 | 0.060 | clear       | **miss** | pass  |
| Antarctic   | Silverfish / shaft behind |            76% |   66% |             0.069 | 0.056 | clear       | pass     | pass  |
| Antarctic   | Icefish / water           |            29% |   75% |             0.033 | 0.053 | clear       | **miss** | pass  |
| Antarctic   | Icefish / floor           |            77% |   77% |             0.077 | 0.077 | clear       | pass     | pass  |
| Antarctic   | Notothen / ice            |            91% |   91% |             0.124 | 0.124 | clear       | pass     | pass  |
| Antarctic   | Icefish / in a shaft      |            85% |   62% |             0.086 | 0.068 | clear       | pass     | pass  |
| Antarctic   | Icefish / beside it       |            96% |   87% |             0.160 | 0.120 | clear       | pass     | pass  |

[Before](before.json) · [After](after.json)

A few cases that already passed lost some margin, mostly animals that were dark against brighter water. The turtle in the cave and the icefish beside a shaft are the largest.

## Performance

| Place       | Change in drawing time |
| ----------- | ---------------------: |
| Aquarium    |                  +0.5% |
| Outer reef  |                  +1.9% |
| Kelp forest |                  +2.0% |
| Shipwreck   |                   0.0% |
| Sea cave    |                  −0.9% |
| Antarctic   |                   0.0% |

Median drawing time over fixed views of each world, two rounds, old and new side by side. This is Chromium with SwiftShader software rendering: it compares the two versions, and says nothing about frame rates on a real device. Triangles and draw calls are identical.

An early version checked ten beams for every vertex and cost the cave 8%. Stopping at the world's last beam removed that.

## Limits

- Chromium emulation only. No Safari, phone or real graphics card was tested.
- Each case is one pose at one spot. It shows the animal can be read there, not from every route.
- The soldierfish in the hold and against the cave wall, and the blue tang at the reef, stay hard to pick out at seven metres. That is their camouflage, and they pass only the lower limit.
- The soldierfish does not live in the wreck. It stands in there for any small dark fish.

## Running it

```bash
COZY_URL=http://127.0.0.1:5173/ python validation/astra-readability.py /tmp/readability
```

Add world names to test only those, `--wide` for the staged animals or `--minis` for the miniatures.
