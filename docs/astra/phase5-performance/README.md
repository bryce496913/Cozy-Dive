# Phase 5: performance, memory and loading (A13)

**Every browser number here is Chromium with SwiftShader, a software renderer.** It shows work, memory and leaks. It says nothing about frame rate, heat or Safari. No iPhone, iPad or graphics hardware was available, so those checks are still open: see [the device checklist](DEVICE_CHECKLIST.md).

## The 9–13 second repeat loads

They were mostly not the software renderer. Five to seven seconds of each visit went on working out, again, where every coral and sponge attaches, although the answer never changes. The shipwreck also waited a whole screen frame for each ray that placed its hull growth. Real devices paid for both.

| Area          | Before: first / repeat | After: first / repeat | Frames waited on a repeat |
| ------------- | ---------------------: | --------------------: | ------------------------: |
| Shipwreck     |        13.5 s / 13.0 s |    10.9 s / 5.5–5.8 s |                 585 → 180 |
| Sea cave      |         10.4 s / 9.1 s |     8.9 s / 4.9–5.3 s |                 398 → 135 |
| Antarctic ice |        12.8 s / 11.1 s |     9.6 s / 4.8–5.2 s |                         - |
| Outer reef    |          3.9 s / 3.2 s |     3.9 s / 2.0–2.2 s |                  104 → 41 |
| Kelp forest   |          4.0 s / 3.5 s |     3.3 s / 2.0–2.3 s |                   25 → 22 |

Three browsers ran at once on four cores, so treat these as about ±10%. What is left of a repeat visit is building rock and hull shapes, compiling shaders and uploading, much of it slower here than on a graphics chip. It stays on the watch list until it is timed on a device.

What changed:

- **Growth is remembered** (`PlacementMemo`). The first visit records each answer; later ones read it back. Every surface and request is compared with the recorded one, and at the first difference the rest is worked out afresh. A cancelled load leaves a usable beginning. Memory is for the life of the page only.
- **Rays cost less.** Cells spread better in the lookup table, and long rays skip the steps outside a surface's bounds. The answers are the same, ray for ray.
- **Surfaces are laid out a few milliseconds at a time**, instead of up to a second in one frame.
- **Warm-up no longer sends every instance buffer twice.**
- **Released builds no longer read back shader logs**, which forced the driver to finish compiling on the spot. Development builds still do.

The growth itself did not move: in all five areas every named mesh matches the previous build exactly, on first and repeat visits. Only the seabed animals that were already walking when measured differ. All 64 readability cases still pass.

## Memory

Bytes the page asks WebGL to hold, by use (`gpu-ledger.js`), and the JavaScript memory after a collection. Drivers add padding, and the screen's own buffers grow with resolution.

| Place         | Graphics memory | Of which morph targets | JavaScript arrays / objects |
| ------------- | --------------: | ---------------------: | --------------------------: |
| Aquarium      |           94 MB |                 1.5 MB |                 166 / 34 MB |
| + Outer reef  |      125–126 MB |             3.3–3.8 MB |                 245 / 60 MB |
| + Kelp forest |          118 MB |                 3.8 MB |                 213 / 53 MB |
| + Shipwreck   |          182 MB |             3.9–4.2 MB |                 267 / 53 MB |
| + Sea cave    |          158 MB |                 3.0 MB |                 249 / 61 MB |
| + Antarctic   |          142 MB |                 2.5 MB |                 261 / 59 MB |

- **Morph-target textures are not a concern.** The largest single one, the wonderpus, is 0.28 MB.
- **About 21 MB freed everywhere:** each loaded model kept its original file and parser. Only the model is kept now.
- **Remembered growth** costs roughly 5 MB at most for one area.
- **Nothing builds up.** Leaving an area returns graphics memory to 94–96 MB, and a second round ends where the first did.
- **The shipwreck is the peak**, so it is the one to watch on an iPhone.

## Longer sessions

| Check                | Result                                                                                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repeated transitions | Two rounds through all five areas by their real passages. Both ended at 429 geometries, 74 textures and 97 programs. Waits fell from 2.4–10.6 s to 1.1–5.2 s.                                             |
| Tank customization   | Three sessions, each adding 20 decorations, 29 fish and 90 visitors, undoing, and clearing. Graphics memory returned to 100.2 MB each time. Median edit under 1 ms, longest 87 ms (adding a new visitor). |
| Dense population     | 61 fish against 41: the same lap time (409 and 411 ms). Drawing, not fish, sets the cost here.                                                                                                            |
| Photo mode           | Same frame time as with the display on. Nothing extra is allocated.                                                                                                                                       |
| Sustained swimming   | The same lap repeated: 411, 410, 403 ms. No slowing over 45 s of laps, but software rendering cannot show heat.                                                                                           |

## Known and left

- The ray walk has always taken even steps, so a few rays in a thousand cut the corner of a cell without seeing it. Correcting it would move settled growth.
- About 40 MB of JavaScript arrays belong to the reef model libraries. Checking which of those models are still drawn, and trimming the rest, looks like the next large saving.

## Running these

```bash
python validation/astra-loads.py OUT Shipwreck SeaCave            # first and repeat loads (--profile)
python validation/astra-session.py OUT memory --worlds Shipwreck  # or edits, photo, sustain, dense
python validation/astra.py OUT --swim smoke --rounds 2 --frames 8 # through every passage
```

On a computer with a graphics chip add `--hardware` to the last two; `astra-session.py OUT sustain --hardware --seconds 1200` is the desktop heat run.
