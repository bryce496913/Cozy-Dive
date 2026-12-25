# Phase 2B | Creature movement and attachment checks

The [original reference](../pre-phase3/README.md) records the pre-fix state. Use [these measurements](habitats.json) for subsequent habitat comparisons. Both captures use scripted controller steps and inspection cameras. They establish specific behavior and clearance checks. They cannot rate the naturalness of every encounter.

## A07B | Swimming

- A hidden lane snap now translates the previous pose with the current one. The largest first update across ten routes fell from 8.65 m to 4.67 cm at 30 Hz. This removes false velocity from heading, banking and stroke calculations.
- The [humpback](humpback-whale.jpg) retains its near lane and turns farther offshore. Its smallest one-second horizontal radius increased from 5.34 m to 9.38 m. Peak bank decreased from 2.82° to 1.70°.
- Cruisers now anticipate a moving diver up to 0.75 seconds ahead. Tests compare the same encounter with an approaching and a departing diver. Current separation still contributes to avoidance. Schooling rules are unchanged.
- The [school](school.jpg) passed 91,500 habitat checks for 305 fish. The [wreck ray](swim.jpg) completed its approach-triggered swim and settled. Check mesh edges visually when changing coral or terrain.

## A07C | Candy crab

![Candy crab on an exposed soft coral tip](candy-crab.jpg)

The original seven candidate hosts remain unavailable. The crab now falls back to the near geometry of an existing composed soft coral. It checks spacing from other discoveries, a reachable approach, viewing distance and an upward-facing surface. When no host works the crab stays hidden.

The renderer and attachment use the same plant clock and vertex motion parameters. The crab moved 6.21 cm from its initial position during a ten-second sample. Hiding the crab at the viewing spot changed 395 pixels in the central 128 × 128 region. The journal tracker recorded the crab from this viewing spot during a scripted approach with a fixed gaze. Its maximum distance was 1.554 m across 300 updates including a pause and reduced motion. The original 21 sightings remain, bringing registration to 22. This does not verify every journal encounter by hand.

## A07D | Hardware validation remains open

The cloud browser identified SwiftShader. There is no exposed hardware GPU or thermal telemetry. The [timed software check](journey.json) exercises the duration option and dense swimming only. Resource counts are not GPU memory measurements.

Run Vite locally, then run each profile separately. The minimum duration starts after the office and finishes the active round. Use at least two rounds for repeated world visits. Record driver, browser, power mode, ambient conditions and device model. Use device profiling tools alongside the journey to log GPU memory, clock speed and temperature. Compare early and late rounds using startMs and endMs, frame p50/p95/p99, CPU submission and available GPU queries. Keep an unavailable GPU timer null.

```sh
python validation/astra.py /tmp/world --habitats
python validation/compare-habitats.py /tmp/world/habitats.json docs/astra/phase2b/habitats.json
python validation/astra.py /tmp/desktop --swim desktop --hardware --minutes 20
python validation/astra.py /tmp/dense --swim desktop --hardware --dense --minutes 20
python validation/astra.py /tmp/mobile-layout --swim mobile --hardware --minutes 20
```

The mobile preset changes viewport and pixel density on the host. Physical mobile acceptance still requires a real phone or tablet, normal touch swimming and on-device profiling. The automated journey uses Chromium pointer lock and keyboard input.
