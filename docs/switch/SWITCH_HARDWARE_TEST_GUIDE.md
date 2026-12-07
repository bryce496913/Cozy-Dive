# Switch hardware test guide — NX-001

For Bryce. This assumes the console already launches homebrew NROs through hbmenu. It contains no firmware or security instructions.

## 1. What you need

| Item                    | Version                                  | Where                                                                              |
| ----------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| Brewser                 | **v0.1.131** (the version investigated)  | GitHub `natureglass/Brewser` → Releases → `brewser.nro`                            |
| Cozy Diver test package | from branch `nx-001-brewser-feasibility` | `CozyDiver-Switch-Brewser-sideload.zip` (~38 MB), made with `npm run build:switch` |

Upstream says Brewser is tested on Atmosphère 1.10+.

## 2. SD card layout

Copy `brewser.nro` to **exactly** `sd:/switch/brewser.nro`. Upstream says the path matters.

Extract the zip at the **SD card root**. Result:

```text
sd:/
└── switch/
    ├── brewser.nro
    └── brewser/
        └── apps/
            └── cozy-diver/
                ├── manifest.json        (game app: opens index.html)
                ├── index.html
                ├── assets/…
                └── switch-compat.html, switch-stage*.html   (test pages)
            └── cozy-diver-nx-tests/  (same files; manifest opens switch-compat.html)
```

Launch Brewser once _before_ copying Cozy Diver, so it creates `sd:/switch/brewser/`. Do not overwrite or delete anything else in that folder.

## 3. Launch

1. **Hold R while launching a game**, so hbmenu runs in full-memory application mode. Applet mode (album) is memory-limited and not recommended upstream. Note which mode you used.
2. Start Brewser from hbmenu.
3. Open the Cozy Diver app from Brewser's installed/local apps list.
   - It is **unverified** that a sideloaded app with no catalogue inventory shows up there. If it doesn't, try entering `brewser://apps/cozy-diver/switch-compat.html` in the address bar, then `brewser://apps/cozy-diver/index.html`. Record what you tried and what happened.

## 4. Progressive tests (run in order, stop at the first failure)

The test pages are **not** visible in the homebrew menu (hbmenu lists only `.nro` programs). Open them inside Brewser: launch the **Cozy Diver NX Tests** app from Brewser's apps list. It opens on the test menu, and you move the cursor with the left stick and press A to follow a link. Use the plain **Cozy Diver** app for the controller tests (stages 5 and 6), because it hides the cursor so A/B reach the game.

In the test menu (`switch-compat.html`) For each stage, **photograph the screen**: the log is on screen because the runtime's console is unreliable.

| Stage | Page              | Pass looks like                                                                                                                                                                                                                                                                                              |
| ----- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | Runtime boot      | `PASS JavaScript module executed`, a capability list, `PASS all hard requirements present`. **Photograph the whole capability list** (gamepad, resizeObserver, matchMedia, webgl2, glRenderer, webAssembly, worker).                                                                                         |
| 2     | Basic Three.js    | an orange cube spinning beside a green sphere, `PASS 120 frames rendered, avg N fps`                                                                                                                                                                                                                         |
| 3     | Cozy Diver assets | five real models in a row (garibaldi, sea turtle, acropora coral, anchored plants, rock), one `PASS` line each with load time, `PASS 180 animated frames`, `PASS disposal released GPU geometry`. **If stage 2 passes but this fails, photograph the error: it is probably the Draco/KTX2 worker decoders.** |
| 3P    | Loading probe     | one `PASS`/`FAIL` line per loading layer (fetch, query string, stream, Request options, decoder files, WASM, Blob-URL workers). Photograph the whole list: any `TIMEOUT` names the layer that hangs.                                                                                                         |
| 4     | Underwater        | the real tank: fog, plants, fish, slowly panning, with a log line every ~5 s (fps, draws, programs)                                                                                                                                                                                                          |
| 5     | Aquarium init     | the real game started in the tank: the start screen, then A to swim                                                                                                                                                                                                                                          |
| 6     | Full game         | the real game from the office: A to walk, A at the tank to dive (like E), then try the hidden passages to the outer reef, kelp, wreck, cave and ice                                                                                                                                                          |

Typical failure signs: a black canvas, white faces, everything in one flat colour, the log page turning into text, or a freeze. If you see one of these, note which stage it happened at.

## 5. Controls (game, Switch build)

| Input       | Action                                                                                               | Status                                                 |
| ----------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| A           | start/resume from the pause screen; while swimming, the same as E (dive in at the tank, surface)     | implemented                                            |
| Left stick  | swim / walk forward, back, strafe                                                                    | implemented                                            |
| Right stick | look (speed follows the Look sensitivity setting)                                                    | implemented                                            |
| ZR / ZL     | not bound: Cozy Diver swims where you look (keyboard has no up/down either)                          | by design                                              |
| PLUS        | pause / resume                                                                                       | implemented (manifest moves exit to MINUS, unverified) |
| B           | pause                                                                                                | implemented                                            |
| X           | diving torch: the game's torch switches on by itself inside the wreck, so there is nothing to toggle | n/a                                                    |
| MINUS       | exit app (Brewser shell)                                                                             | per manifest, unverified                               |
| Home        | always returns to HOME menu                                                                          | system                                                 |

If buttons seem swapped (e.g. A acts like B), report it. The mapping assumes W3C "standard" button indices.

## 6. Diagnostics overlay

It is on by default in the Switch build (top-left). It shows:

- the current space and how long it took to build
- FPS, mean frame time and 95th-percentile frame time
- draw calls, triangles, geometries, textures and shader programs
- JS heap (`n/a` if not exposed)
- boot time
- JS error count and GL error count

Fish and creature counts are not instrumented yet. Photograph the overlay after about 30 s in **each** space, both handheld and docked. The game's own Settings → frame time readout also works.

## 7. Logs and crash reports

- Brewser writes logs under `sd:/switch/brewser/logs/`. After a session, copy that whole folder to a PC.
- Atmosphère crash reports (if the console crashes) are in `sd:/atmosphere/crash_reports/`. Attach the newest one.
- Report: Brewser version, hbmenu mode (R-held or applet), docked/handheld, the highest stage passed, photos, and the logs.

## 8. Exiting safely

MINUS (per manifest), or Brewser's default shell exit if that didn't take effect. Otherwise press HOME and close the software. Don't power off during a write to the SD card.

## 9. Checklist

- [ ] Brewser launches successfully.
- [ ] Local compatibility application loads.
- [ ] JavaScript initializes (stage 1).
- [ ] Three.js scene renders (stage 2).
- [ ] Representative Cozy Diver assets render (stage 3: fish, creature, coral, plants, rock).
- [ ] Fish animations work (stage 3 and stage 4).
- [ ] Underwater fog renders (stage 4).
- [ ] Aquarium initializes (game title screen visible behind the overlay).
- [ ] Controller input is detected (A enters the water).
- [ ] Swimming works.
- [ ] Camera movement works.
- [ ] Collision detection works (can't leave the tank).
- [ ] Ambient audio plays (office hum, underwater ambience).
- [ ] Pause menu opens (PLUS / B).
- [ ] Game can exit cleanly (MINUS).
- [ ] Frame-rate diagnostics are visible.
- [ ] No immediate memory-related crashes (swim for 10 minutes).
- [ ] Full game initialization attempted.
- [ ] Environment transitions attempted: office → tank → outer reef → kelp / wreck / cave / ice (record each separately).

## 10. Known limitations

- Nothing in this package has run on a Switch yet.
- Three.js r187 is newer than anything Brewser's own demos use (r184).
- Menus (settings, album, tank editor) are not navigable by controller beyond what Brewser's shell provides.
- The game's on-screen hints still show keyboard keys.
- Full controller navigation is NX-004 scope.
