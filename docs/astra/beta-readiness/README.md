# Beta readiness: Astra against today's beta

**Verdict: yes, ready for public beta testing, once the version is bumped.** No release-blocking fault was found. Frame rate on real phones, tablets and laptops has still never been measured, so play the published build on your own devices before inviting people.

|                             | Commit              | Version         |
| --------------------------- | ------------------- | --------------- |
| Today's beta ("before")     | `af9f116` on `beta` | `0.8.0-beta.11` |
| Release candidate ("after") | `aa5f341` on `main` | `0.8.0-beta.11` |

Everything ran in Chromium with software rendering (SwiftShader), on four cores. It shows faults, work, memory and leaks. **It does not show frame rate, heat, Safari or Firefox.**

## Before publishing

1. **Bump the version** (for example `0.8.0-beta.12`), in its own pull request. Both builds call themselves `beta.11`, so testers' feedback could not be told apart.
2. **Play it on real devices**: at least one phone and one laptop, [run 1 of the device checklist](../phase5-performance/DEVICE_CHECKLIST.md). The shipwreck is the one to watch on an iPhone, because it holds the most memory.
3. **Update the [beta release notes](../../RELEASE_NOTES_BETA.md)** if they are sent to testers. They still say desktop only, and that phones only show an explanation.

If something goes wrong, publish `af9f116` again. A full save made on the new build loaded intact on the old one.

![Four places, beta now and the release candidate](before-after.jpg)

## Performance

### Drawn from the same viewpoint

| Place       | Triangles before → after | Change | Draw calls |
| ----------- | -----------------------: | -----: | ---------: |
| Office      |          1.13 M → 0.67 M |   −41% |  226 → 228 |
| Aquarium    |          1.12 M → 0.92 M |   −18% |  121 → 123 |
| Outer reef  |          0.50 M → 0.46 M |    −7% |    81 → 89 |
| Kelp forest |          3.04 M → 1.19 M |   −61% |    40 → 49 |
| Shipwreck   |          2.42 M → 1.21 M |   −50% |  116 → 128 |
| Sea cave    |          1.04 M → 0.81 M |   −22% |    68 → 70 |
| Ice         |          1.94 M → 1.44 M |   −26% |    91 → 90 |

### Loading

First visit, then the average of two repeats, one browser at a time. The outer reef and kelp first visits are averages of four runs; the others are single runs.

| Place       | First visit before → after | Repeat before → after |
| ----------- | -------------------------: | --------------------: |
| Outer reef  |          2.8 s → **3.5 s** |         2.4 s → 2.0 s |
| Kelp forest |          2.6 s → **3.1 s** |         2.3 s → 2.5 s |
| Shipwreck   |              8.5 s → 8.5 s |         7.8 s → 5.3 s |
| Sea cave    |              9.0 s → 7.2 s |         8.3 s → 4.5 s |
| Ice         |              9.2 s → 7.5 s |         8.5 s → 4.1 s |

The longest single freeze on the way into the outer reef fell from about 1.0 s to 0.3 s, and into the kelp from about 0.8 s to 0.5 s.

### Graphics memory

| Place       | Before → after (second visit) |
| ----------- | ----------------------------: |
| Aquarium    |                   100 → 94 MB |
| Outer reef  |                  151 → 130 MB |
| Kelp forest |                  132 → 121 MB |
| Shipwreck   |                  192 → 186 MB |
| Sea cave    |                  176 → 161 MB |
| Ice         |                  154 → 146 MB |

Leaving an area returns to 96–98 MB, on the first round and the second. The long-session check, two rounds by the real passages, stayed within its limits too.

### Everything else

| Measure                            | Before     | After      |
| ---------------------------------- | ---------- | ---------- |
| First download                     | 14.6 MB    | 14.8 MB    |
| Whole build                        | 50 MB      | 39 MB      |
| Game logic per frame, by place     | 1.9–5.9 ms | 1.9–5.3 ms |
| Whole CPU frame, by place          | 3.6–7.4 ms | 3.2–7.0 ms |
| Aquarium lap, software-drawn frame | 324 ms     | 344 ms     |
| The same with 61 fish              | 333 ms     | 348 ms     |
| Photo mode                         | 385 ms     | 391 ms     |
| Longest tank edit (a new visitor)  | 63 ms      | 105 ms     |

**What got slower:** the first visit to the outer reef (about 0.7 s) and to the kelp (about 0.5 s), the aquarium's software-drawn frame (about 4–6%), and the worst tank edit. All are small, and the frame time needs a graphics chip to judge.

## Playthrough

| Check                                                                                   | Result                                       |
| --------------------------------------------------------------------------------------- | -------------------------------------------- |
| Unit tests, build, type check, lint                                                     | 2,061 of 2,061 tests; all clean              |
| Long ecosystem runs (`test:stress`)                                                     | 10 of 10                                     |
| Whole journey twice (`acceptance`): office, dive, tank, areas, back, reload             | 65 of 65, no page errors                     |
| Each area, its passages and edges, the wreck's rooms, a failed wreck load               | All pass                                     |
| Animals: reef, kelp, cave and ice life, wall visitors, barracuda, five rare ice animals | All pass                                     |
| Rare miniatures, ornaments, anchored life, discoveries                                  | All pass                                     |
| First visit, keyboard only, office, pause, books, photo mode, music                     | All pass                                     |
| Phones and tablets (emulated): swimming, books, placing decorations                     | All pass                                     |
| Released build, and updating from today's beta                                          | Pass; nothing is requested from another site |
| Animals readable against the water                                                      | All cases pass                               |
| Field album                                                                             | 130 of 130 cards, none empty or clipped      |
| Old graphics, lost graphics, no pointer lock, blocked storage                           | Pass; no audio: see below                    |

**Saves.** A tank filled to its limits on today's beta (20 decorations, 29 fish, 90 young visitors, 121 sightings, changed settings) opened on the new build with nothing missing, and went back to the old build the same way.

## Seen and not blocking

All three are in today's beta too.

- **A loose sponge.** By the aquarium's east rock, near the crevice, a clump of red sponge hangs just clear of the stone.
- **No "unavailable" message** in Settings when a browser has no audio. The game itself plays on.
- **Kelp forest rock walls are nearly black** right up close.

![The loose sponge](loose-sponge.jpg)

## Not tested

Real devices and graphics chips, Safari, Firefox and Edge, heat over a long session, and a first-time player who has not seen the game. Rare encounters are random now, so testers will not all see the same animals; that is intended.

## Test scripts repaired

The game was right and the scripts were out of date. `reef-life`, `barracuda` and `habitat-polish` still expected the timed visitor list that random encounters replaced, and `habitat-polish` drew its scenes without the game's own fog. `mobile-probe` was left alone: it taps the start button on an upright phone, where the game asks for the phone to be turned.
