# NX-001 — Brewser feasibility report

**Decision: AMBER, proceed with investigation.** This is a provisional conclusion. **No hardware testing has been performed.**

Cozy Diver audited: `main` @ `a5c1682` (v0.6.0-rc.25). Brewser: v0.1.131, source @ `8040580`.

## 1. Executive summary

Brewser is an MPL-2.0 web runtime for the Switch, built on V8, Skia and Mesa/Nouveau. Its upstream feature list covers most of what Cozy Diver uses:

- a real DOM/CSS engine
- WebGL 1/2
- the Gamepad API
- Web Audio
- localStorage
- a documented local-app layout (`sdmc:/switch/brewser/apps/<id>/manifest.json`)
- loading Vite ESM builds, a specific fix in its latest release

There is a credible path to running the existing TypeScript/Three.js game unchanged in structure, and **no rewrite is indicated**.

It is AMBER, not GREEN, because three runtime risks can only be settled on hardware, and any one of them could force a contained adapter:

1. **Worker-based asset decoding.** The game's 62 GLBs go through Three's DRACOLoader and KTX2Loader, which decode WASM in Web Workers. Brewser "ships no `Worker` at all" in its engine, and its main-thread shim has "no parallelism, no structured clone". This is the most likely first failure.
2. **Custom shaders.** The game has 20 `onBeforeCompile` patches and 12 `ShaderMaterial`s. Brewser's own Three.js notes say custom GLSL identifiers need a `#pragma raw_passthrough` or SHADER_NAME marker under its WebGL bridge.
3. **Three.js r187.** Upstream has only tested r162 and r184, and r184 needs bridge shims (rAF heartbeat, WebGL1 check bypass, `resetState()` before each render).

Also unmeasured: memory and frame rate with 32 MB of assets and seven spaces on a Tegra X1, plus standalone NRO distribution.

## 2. Brewser investigation findings

See `BREWSER_COMPATIBILITY_MATRIX.md` §1. Sources:

- the README and releases v0.1.114–v0.1.131 on GitHub
- a clone of `main` @ `8040580`: `src/shell/nav-helpers.ts` (AppManifest), `src/forwarder/*`, `src/browser-shell.ts` (Gamepad use), `docs/threejs-demo-milestones.md`, `docs/storage-and-profiles.md`, `docs/PLATFORM_CONTRACT_FINDINGS.md`, `docs/security-model.md`

Not reviewed: `brewser.io` and `docs.brewser.io` (DNS failure from the investigation environment), and the engine fork `natureglass/nx.js_extended`.

## 3. Cozy Diver compatibility status

All 7 spaces exist on `main`: office, tank, outer reef, kelp forest, shipwreck (with interior and automatic torch), sea cave, and under-ice. See matrix §2 for each system.

## 4. Implemented in this pass

Everything is isolated in `src/platform/` and `switch/`, with small profile-gated hooks.

- `src/platform/platform.ts`: explicit build-time profile, browser by default, `VITE_PLATFORM=switch` only via `--mode switch`. No user-agent checks.
- `src/platform/gamepad.ts` and `GamepadControls.ts`: standard-mapping Gamepad normalization, radial dead zone with rescale, frame-rate-independent stick look scaled by the existing sensitivity setting, and rising-edge buttons. No synthetic keyboard events.
- `SwimControls.engage()/steer()`: a gamepad session counts as "locked", so every existing pause and resume path applies unchanged.
- `Application`:
  - The profile skips the pointer-lock notice and request.
  - Gamepad A enters or acts (E). The `E` handler is split into `action(event)` → `act()`.
  - PLUS or B pauses.
  - Hiding the page disengages.
- `src/platform/diagnostics.ts` and `DiagnosticsOverlay.ts`: built on the existing `FrameMeter`. Off in the browser unless `?diagnostics=1`; on by default on Switch.
- `npm run build:switch` builds `dist-switch/` and the SD-ready sideload package plus zip, including the Brewser `manifest.json`.
- Progressive test pages `switch-compat.html` and `switch-stage1…5.html` (scripts in `switch/compat/`). Stage 6 is the full game, `index.html`.
- Tests: `tests/platform.test.ts`, `tests/gamepad.test.ts`, `tests/nxDiagnostics.test.ts`.

Not done, by design: no Switch-specific graphics downgrades, no culling changes, no asset changes, and no change to the browser profile's behaviour.

## 5. Verified functionality

All of this was verified in desktop headless Chromium (SwiftShader), **not on Switch**. Results are in the PR description.

## 6. Unsupported / unknown

- **Pointer lock:** unsupported (adapted).
- **Workers:** shim only (risk 1).
- **Unknown on hardware:** shader patches, r187, compressed-texture formats, `ResizeObserver`/`matchMedia`, `backdrop-filter`, memory in each space, suspend/resume, whether sideloaded apps appear without a catalogue inventory, whether `exitGame: "MINUS"` frees PLUS, and whether the asset URL origin check passes under `brewser://`.

## 7. Standalone NRO feasibility

- Brewser itself is built by `make`, which is pure Node and reuses the prebuilt engine NRO. Rebuilding the engine (`Makefile_nxjs`) needs devkitPro.
- Brewser can **generate a forwarder NRO on-device** (`src/forwarder/generate.ts`), with an optional "embed a copy" RomFS bundle. That forwarder still launches `sdmc:/switch/brewser.nro`, and embedding is refused without an install inventory (`reason: 'no-inventory'`), which a sideloaded app probably lacks.
- A self-contained `CozyDiver.nro` is plausible by forking Brewser and placing the app in RomFS. MPL-2.0 requires publishing modified Brewser files, and the result carries Brewser's ~69 MB engine plus our ~33 MB. All game assets are local files, so all can be embedded.
- **Not built in this pass. No file is presented as an NRO.** The deliverable is a sideload package for an existing Brewser install.

## 8. Licensing

- Brewser is MPL-2.0 (file-level copyleft); Cozy Diver stays separately licensed when loaded as an app.
- The vendored Draco and Basis decoders are Apache-2.0 and are already shipped.
- No Nintendo SDK files, keys or firmware are used. Never reuse the `keys/` folder from the Brewser repo.

## 9. Performance concerns

Draw calls, shader count and memory vary by space and must be measured per space on hardware with the overlay. Desktop SwiftShader numbers are not evidence and are not reported as such. The Switch reports DPR 1, so the existing graphics-detail cap already renders at native resolution.

## 10. Adaptation complexity

- If stages 2–4 pass on hardware: **small**.
- If decoding fails: **medium**. A main-thread decode path for the Switch build only.
- If the shader bridge rejects the patches: **medium to large**, needing either an upstream Brewser fix or Switch-specific shader preambles.
- Standalone NRO: **medium** engineering plus a licence and signing review.

## 11. Highest compatibility stage reached

- **On Switch:** not run.
- **In desktop Chromium:** see the PR description.
- **Packaged for hardware:** stages 1–6.

## 12. NX-002 recommendation

1. Bryce runs the hardware guide and reports the first failing stage.
2. Fix that stage behind the Switch profile, most likely a worker-free Draco/KTX2 path or shader name markers.
3. Measure FPS and memory per space, handheld and docked.
4. Read `docs.brewser.io` and `nx.js_extended` once reachable.
