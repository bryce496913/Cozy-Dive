# Switch build guide (experimental)

## Requirements

- Node.js ≥ 22.12 (tested with 22.23.5), npm. Use the committed lockfile (`npm ci`).
- `zip` on PATH (optional; without it only the staged folder is produced).
- No devkitPro, libnx or Nintendo SDK is needed. This build creates a Brewser _app_, not an NRO.

## Commands

```bash
npm ci
```

```bash
npm run build:switch
```

The browser build (`npm run build` → `dist/`) is unchanged and does not include any Switch or compatibility pages.

## What `build:switch` does

1. `tsc --noEmit`.
2. `vite build --mode switch` using `switch/build-config.ts`:
   - `base: './'` (all URLs file-relative; no server or origin needed),
   - `define import.meta.env.VITE_PLATFORM = "switch"` (explicit platform flag, no user-agent sniffing),
   - target `es2022` (Brewser runs V8),
   - inputs: the game (`index.html`) plus the compatibility pages in `switch/compat/`.
3. `node switch/package.mjs`, which stages the SD-card layout, writes the Brewser `manifest.json` (`switch/app-manifest.ts`) and a SHA-256 `BUILD_INFO.json`, then zips the result.

## Outputs

| Path                                                  | Contents                                             |
| ----------------------------------------------------- | ---------------------------------------------------- |
| `dist-switch/`                                        | raw bundle (with source maps)                        |
| `dist-switch-package/switch/brewser/apps/cozy-diver/` | SD-ready app folder (no source maps)                 |
| `dist-switch-package/BUILD_INFO.json`                 | file list, sizes, SHA-256                            |
| `CozyDiver-Switch-Brewser-sideload.zip`               | the two items above, ready to extract to the SD root |

All three are git-ignored. At the time of writing the app is 20 files (~573 KiB). Three.js is ~545 KiB of that.

## Local preview (desktop)

```bash
npx vite preview --outDir dist-switch --port 4180
```

Then open `http://localhost:4180/switch/compat/index.html`. The game at `/` uses gamepad mode: press Enter or gamepad A. `?diagnostics=0` hides the overlay.

## Manifest fields used

Field names come from Brewser's `AppManifest` interface (`src/shell/nav-helpers.ts`). Their behaviour has not been confirmed on hardware:

- `entry: index.html`, `permissions: ["storage"]`, `allowed_origins: []` (no network)
- `fullscreen: true`
- `hideMouseDocked/Undocked: true`, so A/B/ZR reach the Gamepad API instead of the software cursor
- `exitGame: "MINUS"`, so PLUS is free for pause. **Exit the game with MINUS.**

## Standalone NRO

Not produced. See the feasibility report, section 7.
