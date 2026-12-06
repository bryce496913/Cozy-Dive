# NX-001 — Brewser feasibility report

**Decision: AMBER, proceed with investigation.** This is a provisional conclusion. **No hardware testing has been performed.**

## 1. Executive summary

Brewser (v0.1.131, MPL-2.0) is a V8 + Skia + Mesa/Nouveau web runtime for the Switch. It has a real DOM/CSS engine, WebGL 1/2, the Gamepad API, Web Audio, localStorage, and a documented local-app layout (`sdmc:/switch/brewser/apps/<id>/manifest.json`). Its release notes specifically fixed loading Vite production ESM builds. On paper it fits Cozy Diver's architecture well, and no rewrite is indicated.

It stays AMBER because of the following:

1. Brewser's own Three.js demos need workarounds for the nx.js WebGL bridge (state-cache drift, shader identifier resolution, rAF heartbeat, tessellation bug). Cozy Diver uses **r187**, which is newer than any upstream-tested version (r184).
2. Pointer lock is absent. This is solved here with a gamepad adapter, but untested on hardware.
3. No public performance or memory figures exist for scenes like ours (292 draw calls, ~21k triangles, fog, ACES tone mapping).
4. A truly standalone `CozyDiver.nro` is not available out of the box.
5. The public docs site could not be reached during the investigation.

## 2. Important scope note

The repository is **v0.1 "First Dive"**. It contains one procedural aquarium (sand, rocks, plants, glass, light beams, particles), swimming, settings and a UI. The brief mentions fish, special creatures, coral, a diving torch, audio, discovery UI, customization, the office, and the reef, kelp, shipwreck, cave and Antarctic environments. **None of these exist in the codebase**, so they could not be audited or tested. No placeholders were substituted. Each will need its own Switch compatibility check when it is built.

## 3. Brewser investigation findings

See `BREWSER_COMPATIBILITY_MATRIX.md` §1. Sources: the upstream README, the releases page (v0.1.114–v0.1.131), and a clone of `main` @ `8040580` (`src/shell/nav-helpers.ts`, `src/forwarder/*`, `src/browser-shell.ts`, `docs/threejs-demo-milestones.md`, `docs/storage-and-profiles.md`, `docs/PLATFORM_CONTRACT_FINDINGS.md`, `docs/security-model.md`). The engine fork `natureglass/nx.js_extended` was not inspected.

## 4. Implemented in this pass

- `src/platform/` holds the following:
  - explicit build-time platform profile (`platform.ts`)
  - injectable capability probe (`capabilities.ts`)
  - Gamepad normalization with a radial dead zone, frame-rate-independent look and rising-edge buttons (`gamepad.ts`, `GamepadControls.ts`)
  - diagnostics (`diagnostics.ts`, `DiagnosticsOverlay.ts`)
- Small, profile-gated hooks in `Application`, plus `SwimControls.look()` and an optional pixel-ratio cap on `UnderwaterScene`. The browser profile reproduces v0.1 behaviour exactly: pointer lock, no gamepad, no overlay, 1.75 DPR cap.
- `npm run build:switch`, which builds `dist-switch/` and the SD-ready package and zip, with the Brewser manifest.
- Progressive compat pages for stages 1–4 (`switch/compat/`). Stages 5 and 6 use the real game.
- New unit tests (platform, capabilities, build config, manifest, gamepad, diagnostics).

## 5. Verified functionality (desktop Chromium, SwiftShader, headless; not Switch)

- All four compat stages pass. Disposal is stable across 3 rebuilds (223 → 223 geometries).
- The Switch-profile game boots with the overlay showing 292 draws, 21,322 triangles, 7 programs and ~100 ms init.
- A mocked standard gamepad works: A enters, ZR ascends (depth 9.4 m → 3.7 m), PLUS pauses and resumes, B pauses.
- The browser build has no diagnostics element and no behaviour change.

## 6. Unsupported / unknown functionality

- **Pointer lock:** no evidence of support; the Switch build doesn't need it.
- **Workers:** shim only; unused by the game.
- **Unknown on hardware:** `ResizeObserver`, `matchMedia`, FogExp2/ACES shader compilation, additive blending, JS heap reporting, suspend/resume, sideload discovery without catalogue inventory, and whether the `exitGame` override frees PLUS.

## 7. Standalone NRO feasibility

- Brewser's NRO is built from the prebuilt engine NRO plus a RomFS shell (`make`, pure Node; `make -f Makefile_nxjs` with devkitPro rebuilds the engine).
- Brewser can generate a **forwarder NRO on-device** with an optional "embed a copy" bundle in RomFS (`src/forwarder/generate.ts`). The forwarder still depends on `sdmc:/switch/brewser.nro`, and embedding is refused without an install inventory (`reason: 'no-inventory'`), which sideloaded apps likely lack.
- A fully self-contained `CozyDiver.nro` is technically plausible: fork Brewser, place the app in RomFS, and change the boot target. It is licence-compatible under MPL-2.0 if modified Brewser source files are published. It would carry the ~69 MB engine and need its own signing and update keys. **It was not built**, and no file is labelled as an NRO.
- Every asset can be embedded, since Cozy Diver has no external asset files.

**Status: not produced. The sideload package for an existing Brewser install is provided instead.**

## 8. Licensing considerations

- Brewser is MPL-2.0 (file-level copyleft). Redistributing a modified Brewser requires publishing the changed files.
- Cozy Diver can remain separately licensed as a web app loaded by Brewser.
- No Nintendo SDK files, keys or firmware are used or committed.
- The upstream repo contains a `keys/` folder. Never copy or reuse it.

## 9. Performance concerns

- 292 draw calls per frame, mostly 65 plants × 5 leaf meshes plus 89 rocks. This is the first thing to measure on Tegra.
- Antialias, ACES and FogExp2 have unknown cost on Nouveau. The Switch profile caps DPR at 1.0.
- Desktop SwiftShader frame rates are meaningless for the Switch and are not reported as evidence.

## 10. Estimated adaptation complexity

If stage 2 passes on hardware, getting the current v0.1 to boot is **small to medium** (a few targeted adapters). If r187 conflicts with the bridge, it becomes **medium**: pin a compatible Three.js for the Switch build only, or contribute a fix upstream. Standalone NRO distribution is **medium to large** plus legal review.

## 11. Highest compatibility stage reached

- **On Switch:** none yet (not run).
- **Prepared for hardware:** stages 1–6.
- **Passed in desktop Chromium:** all stages.

## 12. Recommended next steps (NX-002)

1. Bryce runs `SWITCH_HARDWARE_TEST_GUIDE.md` and reports the highest stage plus photos and logs.
2. Fix the first failing stage with Switch-profile-gated adapters.
3. Record handheld and docked FPS and memory.
4. Re-run this investigation against `docs.brewser.io` (engine status page) and `nx.js_extended` once reachable.
