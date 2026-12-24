# A14 · Final review, field album and regression

The last Astra pass. Every place was looked at again on the finished build, the field album's smallest portraits were reframed, and the browser checks written over the project's life were run against the game as it is now.

All results are Chromium with software rendering (SwiftShader). They say nothing about Safari, phones or frame rates on real hardware: those are the [device checklist](../phase5-performance/DEVICE_CHECKLIST.md)'s.

## Field album

The [follow-up scheduled in Phase 2](../phase2/README.md#final-presentation-pass--field-album-framing) named fifteen small portraits. Each now has its own framing in `PREVIEW_VIEWS` (`src/collection/AlbumPreviews.ts`): how close, how tilted, how turned. Models, proportions and animation are untouched, and the other 115 cards are identical to before.

![The fifteen cards before and after](album-before-after.jpg)

| Card                  | Coverage before | After |
| --------------------- | --------------: | ----: |
| Mimic octopus         |            0.8% |  4.0% |
| Ribbon worm           |            2.3% |  3.4% |
| Wonderpus octopus     |            2.6% |  9.3% |
| Sea pen               |            2.9% |  3.6% |
| Banded coral shrimp   |            3.0% |  4.8% |
| Skeleton shrimp       |            3.1% |  4.6% |
| Western gull          |            3.3% |  5.1% |
| Spiny lobster         |            3.3% |  5.2% |
| Weedy seadragon       |            3.5% |  6.4% |
| Cleaner wrasse        |            3.7% |  8.4% |
| Conger eel            |            3.9% |  5.3% |
| Cleaner shrimp        |            3.9% |  7.9% |
| Juvenile wolf eel     |            5.2% |  7.1% |
| Moray eel             |            5.6% | 11.3% |
| Ornate ghost pipefish |            6.0% |  9.3% |

- **Unclipped.** All 130 cards load and none touches an edge, over the card's whole swing, the enlarged card's full turn and three moments of each animation. The tightest keeps 5% of the card clear. Results are in [album.json](album.json).
- **Left small on purpose.** The ribbon worm and the sea pen stay under 4%. Both already span the card; they are simply thin.
- **The mimic octopus** was framed for its widest pose, so it was tiny at rest. It is framed by its resting body, and its spread arms still fit.
- **Desktop and phone** show the same picture at two sizes. Both were checked in the real album, at 1280 × 800 and 844 × 390.

Four album notes also explained why an animal is in the game ("an approved Australian temperate exception"). They now describe the animal, and a test keeps such wording out.

## Visual review

Thirty-four wide views and all 22 miniature sites were captured on the finished build.

![Nine of the views](places.jpg)

The six places whose A01 views could be repeated from the same camera:

![A01 against the finished build](places-before-after.jpg)

One fault was found and fixed. The outer reef reuses the tank's loose shells and coral rubble at four to nine times their size, and up close they were broken: the coiled shell was crumpled and the rubble hollow. This predates Astra. `src/environment/shared/Debris.ts` redraws the shell in the same box and closes the rubble's cut ends. Nothing moved, so seats and saved positions hold, and the hairy frogfish beside them shows as much as before (1,481 pixels against 1,482).

![Shells and rubble before and after](debris-before-after.jpg)

Seen and left alone: on the outer reef, one piece of rubble rests against a boulder coral and its end shows through.

## Regression

The scripts in `validation/` were written pass by pass, and many had not been run since the game around them changed. Each failure was read, then repeated on the build from before Astra (`a3789d0`) where that could tell a regression from an old expectation. Almost all were old expectations; what Astra did change is named below.

### Checks made for Astra

| Check                                     | Result                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| Readability at five and seven metres      | All 64 cases pass                                                                       |
| Miniatures in view from their approach    | All 22 sites pass; the outer reef's repeated after the debris fix                       |
| Animals swimming in the finished places   | No fault in 60 seconds, against the [creature baseline](../creature-baseline/README.md) |
| Three full journeys, tank to ice and back | Each ends at the same 429 geometries and 74 textures; no page errors                    |

### Play and interface

These ran on the finished art; `onboarding` and `wall-visitors` were repeated after the two fixes below. All pass: `acceptance` (repeated journeys through every place), `long-session`, `passage`, `outer-reef`, `kelp-forest`, `wreck-route`, `sea-cave`, `under-ice`, `reef-life`, `kelp-life`, `cave-life`, `ice-life`, `ice-rare`, `wall-visitors`, `barracuda`, `anchored-life`, `ornaments`, `discoveries`, the four miniature checks, `wreck-failure`, `edge-audit`, `interaction-combos`, `playtest-fixes`, `office`, `onboarding`, `keyboard`, `touch-controls`, `touch-placement` and `book-touch` (phones, tablets and desktop), `production` and `beta-smoke`.

### Repaired to match the game

These failed on what they expected, not on the game. The changes they had missed were nearly all made before Astra.

- **Worlds arrive on demand.** Several checks looked for a place's animals before its code had downloaded (A13). They now wait.
- **The first visit offers only the office.** `onboarding` and `keyboard` expect that; the rest arrive as a returning visitor.
- **Released worlds leave shared models cached.** Exact memory counts became the bounded budget the long-session check already used (`validation/retained.mjs`).
- **The wreck was enlarged and the reef given a back edge** in playtests. `wreck-route` now uses today's hatch and bridge door; `outer-reef` and `wall-visitors` use today's boundaries. The wreck's solid shapes are identical before and after Astra.
- **Slow machines.** Fixed pauses became waits for a page to turn or the pointer to be captured.

### Not passing, and why

| Script                                                                                    | Why                                                                                                                                                             | Before Astra                                     |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `compat`                                                                                  | Five of its six cases pass (old graphics, lost graphics, no pointer lock, blocked storage). The sixth expects a sound status that is no longer shown; see below | Same code; not repeated                          |
| `dive`, `dive-interrupt`                                                                  | Expect no new shader or texture at all after a dive                                                                                                             | Fail too                                         |
| `big-creatures`                                                                           | A height allowance the deep animals exceed over open water; no collisions                                                                                       | Fails the same                                   |
| `tank-catalog`, `tank-babies`, `tank-collection`, `tank-personalization`                  | Drive the v0.5 catalogue, which the tank book replaced                                                                                                          | First three fail too                             |
| `runtime-fixes`, `lifecycle`, `integration`, `asset-smoke`, `browser`, `visual-benchmark` | Read the retired office sound or model files that are now drawn in code                                                                                         | `runtime-fixes` fails too; the rest not repeated |

The superseded scripts are kept as history. `acceptance`, `book-touch`, `touch-placement` and the unit tests cover the same ground on the current game.

### What Astra costs in memory

`long-session` ends both of its journeys on the same counts, and `astra.py` all three. Arriving in the kelp forest adds 48 textures where it added 33 before Astra, over that check's old limit of 40, which is now 60. The whole journey holds 91 of the 220 allowed.

Two `acceptance` runs ended their second journey two geometries and two textures above the first (470 and 76, then 472 and 78). Repeated with a third journey, all three ended on 472 and 78 with the same models held. So nothing builds up; the likely cause is a shared model first drawn on the second trip, when a different animal happens to pass.

### Fixed on the way

Two faults the checks turned up, both older than Astra:

- **Neither hammerhead could be entered in the album.** They pass too deep to count from the reef's back edge, and the animals circling outside the side glass, 6–7 m away, were drawn but never counted as sights. Now they are, so both cards can be filled. A test and `wall-visitors` cover it.
- **Enter did not take a returning visitor back to the water.** "Dive In" is disabled until the water settles, and never took the focus afterwards. It does now, unless you have moved elsewhere. `onboarding` covers it.

The rare animals under the ice were tested for the same fault, by simulating a swimmer going towards each from several places. All five can be entered at the default swimming speed.

## Known and left alone

- With no audio available, Settings keeps its usual sound status instead of saying "unavailable". `Interface.audioStatus()` has had no caller since area music replaced the office ambience, before Astra.
- Climbing out to the office compiles one shader the first time, as it did before Astra.

## Repeat the checks

```sh
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
COZY_PLAYWRIGHT=/path/to/playwright/index.mjs node validation/field-guide-sheet.mjs
python validation/astra-composition.py OUT
python validation/astra-readability.py OUT
python validation/astra.py OUT --swim smoke --rounds 3 --frames 8
```

A first visit now offers only the office, so the older scripts that begin with "Dive In" need a browser that has been here before:

```sh
COZY_PLAYWRIGHT_BASE=/path/to/playwright/index.mjs COZY_PLAYWRIGHT=$PWD/validation/returning-visitor.mjs node validation/acceptance.mjs
```

`onboarding.mjs` and `keyboard.mjs` test the first visit itself and take Playwright directly. `production`, `beta-smoke`, `book-touch` and `touch-placement` need the built game (`npm run preview`). Run no more than three at a time: software rendering is slow, and a crowded machine fails on time alone.
