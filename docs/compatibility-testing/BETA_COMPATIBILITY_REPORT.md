# Beta compatibility report (v0.6.0-rc.25)

**Status: complete for this pass.** Run on 2026-12-10 against `main` at `4af7e9e` (PR #300), then re-run for touch after the touch controls landed (PR #301, `129185e`). **Safari: passed**, by automation and confirmed by hand by the developer. Cells marked **Not run** say why; nothing here is claimed from unit tests alone.

## Test machine

| Item              | Value                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| Mac               | Apple M1, macOS 26.5                                                                                           |
| Renderer          | ANGLE Metal Renderer: Apple M1 (a real GPU, not SwiftShader)                                                   |
| Chrome            | Google Chrome 158.0.8127.108                                                                                   |
| Safari            | Safari 26.5                                                                                                    |
| In-app            | Claude desktop browser pane (Chromium 156)                                                                     |
| iOS               | iPhone 17 simulator (iOS 26.5); iPad 10th gen simulator (iOS 16.1); iPad Pro 11-inch (M5) simulator (iOS 26.5) |
| Safari automation | `safaridriver` (WebDriver), Safari 26.5 at a 1440×848 viewport                                                 |

Builds: the dev server (`npm run dev`, :5173) and the production build (`npm run build` + `vite preview`, :4173).

## Quality gates

| Command             | Result                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`     | Pass                                                                                                                                                                                        |
| `npm run test`      | Pass: 164 files, 1765 tests                                                                                                                                                                 |
| `npm run typecheck` | Pass                                                                                                                                                                                        |
| `npm run lint`      | **Fails locally**, but only on untracked Switch build output (`dist-switch/`, `dist-switch-package/`), which ESLint and Prettier do not ignore. ESLint is clean with those folders excluded |

## Results

| Check                         | Desktop pane (Chromium, M1)                             | Chrome 158                      | Safari 26.5                                                                                                   | Android phone (emulated) | iPhone 17 sim (Safari)                           | iPad sim (Safari)                                                                                              |
| ----------------------------- | ------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Loads and renders             | Pass                                                    | Pass (manual, by the developer) | Pass (WebGL 2, buffer 2520×1484)                                                                              | Pass                     | Pass (production); **context lost** (dev server) | Pass on iOS 26.5 (portrait and landscape); **fail on iOS 16.1**: blank page (below the build's browser target) |
| Pointer lock                  | Refused by the pane; the "not granted" message is clear | Pass (manual, by the developer) | Pass: the canvas locks on Enter the Office                                                                    | n/a                      | n/a                                              | n/a                                                                                                            |
| Keyboard swimming             | Blocked (no lock)                                       | Pass (manual, by the developer) | Pass: W walks and swims; the mouse turns the view (see note 6)                                                | n/a                      | n/a                                              | n/a                                                                                                            |
| Pause / resume                | Not run: the pane refuses pointer lock                  | Pass (manual, by the developer) | Pass: losing the lock shows "Stay a little longer"; Return re-locks                                           | n/a                      | n/a                                              | n/a                                                                                                            |
| Settings persist              | Not run: the pane refuses pointer lock                  | Pass (manual, by the developer) | Pass: reduced motion, inverted look and sensitivity 1.5 survive a reload                                      | Not run (touch pass)     | Not run (touch pass)                             | Pass: reduced camera motion survives a reload                                                                  |
| Reduced motion                | Not run: the pane refuses pointer lock                  | Pass (manual, by the developer) | Pass: the toggle saves; it defaults from `prefers-reduced-motion`                                             | Not run (touch pass)     | Not run (touch pass)                             | Pass: the toggle works by touch and saves                                                                      |
| Hidden passages / kelp forest | Not run: the pane refuses pointer lock                  | Pass (manual, by the developer) | Pass: tank → crevice → outer waters → cleft → kelp forest; kelp, fish, bat rays and the sighting toast render | Not run (touch pass)     | Not run (touch pass)                             | Pass by touch: crevice, outer waters, cleft, kelp forest                                                       |
| Touch controls                | n/a                                                     | n/a                             | n/a                                                                                                           | Not re-run since PR #301 | Pass: see iPhone touch notes below               | Pass: see Touch controls below                                                                                 |

## Responsive layout (production build, start screen)

Probed in the pane: horizontal and vertical overflow, controls off-screen, canvas size, and the drawing buffer.

| Viewport                         | Overflow | Off-screen controls | Canvas buffer (1.75× cap) | Notes                                                                                        |
| -------------------------------- | -------- | ------------------- | ------------------------- | -------------------------------------------------------------------------------------------- |
| 1920×1080                        | None     | None                | 3360×1890                 | Clean                                                                                        |
| 1440×900                         | None     | None                | —                         | Clean                                                                                        |
| 1280×720                         | None     | None                | 2240×1260                 | Clean                                                                                        |
| 1024×768 (tablet landscape)      | None     | None                | 1792×1344                 | Clean                                                                                        |
| 768×1024 (tablet portrait)       | None     | None                | 1344×1792                 | Clean                                                                                        |
| 375×812 (Android, touch, coarse) | None     | None                | —                         | Touch notice shown; "Mute audio" wraps to two lines                                          |
| iPhone 17 (402×874, real WebKit) | None     | None                | —                         | Touch notice shown; "Mute audio" wraps to two lines; body text over the tank is low contrast |

The pane only emulates touch below 768 px wide, so the tablet rows above are mouse-pointer layouts. Real tablet behaviour comes from the iPad simulator: on the iPad Pro 11-inch (iOS 26.5) the start screen lays out cleanly in portrait and re-flows correctly in landscape, the touch notice shows, and tapping Enter does nothing. The header's Mute and Settings buttons are barely visible against the bright office wall, and the "The Sunlit Reef Aquarium" caption sits over the tank.

## Findings

1. **Touch controls were missing: resolved by PR #301.** Before that PR every touch device said Cozy Diver "needs a mouse or trackpad for now". With PR #301 merged, the iPad simulator plays fully by touch (see Touch controls). The iPhone 17 simulator also plays by touch. Still to confirm: Android and a real device.
2. **iPhone Safari lost the WebGL context on the dev server.** On the first load of `:5173` in the iPhone 17 simulator, the page showed "The water has stopped… The graphics connection was interrupted" with Reload. The production build on `:4173` loaded fine. The recovery UI worked as designed. The likely cause is dev-server memory: unbundled modules, with WebContent at 167 MB after load. It should be re-checked on a real iPhone once touch exists.
3. **Small header controls on phones.** "Mute audio" (60×44) wraps to two lines, and the header crowds the wordmark at ≤402 px. On desktop, the header buttons are 31–35 px tall, below the 44 px touch-target guideline. That is fine for a mouse, but it matters once touch is supported.
4. **Text over the 3D scene is low contrast on phones and tablets.** The body copy sits on top of the bright tank, and on iPad the header's Mute and Settings buttons nearly vanish against the wall.
5. **`npm run lint` does not ignore local Switch build output.** Add `dist-switch*/` (and the zip) to `.gitignore` and to the ESLint and Prettier ignores.
6. **Safari mouse look: resolved.** A sideways WebDriver move turned the view mostly upward, an artifact of WebDriver's synthetic `movementX/Y`. The developer checked Safari by hand and it passed.
7. **iOS 16.1 shows a blank page with no explanation.** Vite 8 builds for `baseline-widely-available` (Safari/iOS 16.4 and later), so older iPads and iPhones get a teal screen and no message. Either set an explicit `build.target` and document it, or add a tiny non-module script that shows "This browser is too old" when the module bundle never starts.
8. **Settings still say "Mouse sensitivity" on touch devices.** The slider sets drag-look speed there; "Look sensitivity" would be clearer. _Resolved in the touch polish pass: the slider is now "Look sensitivity" everywhere._
9. **A first look drag or thumb-pad hold was occasionally ignored** in the iPad simulator; the retry worked each time. This may be simulator input timing; check on a real iPad. _Likely cause fixed in the touch polish pass:_
   - _The app clears input at the end of every dive, switch and passage. On touch, that used to forget any finger already on the screen until it was lifted. Now a clear stops movement but keeps following the finger._
   - _A finger whose touch-down was missed is adopted on its first move. A finger resting on the pause screen as play starts is still lost, because the browser takes it as a scroll._

   _Both are checked in Chromium emulation. Re-check on the iPad simulator or a real iPad._

10. **iPhone simulator screen captures lag behind the game.** After tapping "Tap to dive in" the captures kept showing the office for several seconds although the dive had happened; it was only visible after pausing. This is a capture artifact, not a game bug, but it makes simulator results slow to confirm.
11. **On iPhone, ▲ / ▼ sit over the middle of the view** and the "Mute audio" button stays visible during play; it is usable, but crowds a 402 pt screen. _Addressed in the touch polish pass:_
    - _▲ / ▼ now sit low in the bottom-right corner, under the thumb._
    - _On phone-width touch screens, Mute and the wordmark are hidden during play (both are on the pause screen), and the quiet line is hidden too._
    - _Measured with no overlapping controls in Chromium emulation (iPhone 17 portrait and landscape, iPad Pro 11 portrait and landscape, Pixel 7). Re-check in the simulator._
    - _Later, ▲ / ▼ were removed altogether: on every device, depth comes only from swimming where you look._

## Coverage notes

- **Chrome 158:** the Claude in Chrome extension was not connected, so Chrome was not automated. The developer ran the full checklist by hand in Chrome and reported every check as passing; those cells are marked "manual". No Chrome screenshots or measurements are attached.
- **Escape key in Safari:** WebDriver's Escape does not release Safari's pointer lock, so pause was triggered with `document.exitPointerLock()`. That fires the same `pointerlockchange` path the game uses, and the developer's manual Safari run covered the real key.
- **Touch pass scope:** the iPad Pro 11-inch (M5) simulator (portrait) and the iPhone 17 simulator were re-tested after PR #301, one at a time. Android emulation and iPad landscape play were not re-run.

## Touch controls (PR #301): iPad Pro 11-inch (M5), iOS 26.5 simulator, production build

| Check                         | Result                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Start screen                  | Pass: touch guide shown, no "needs a mouse" notice; Mute and Settings are opaque and legible                |
| Enter the Office              | Pass: a tap engages play                                                                                    |
| Thumb pad (walking)           | Pass: walks forward; input returns to zero on release                                                       |
| Drag to look                  | Pass: horizontal and vertical, same directions as the mouse (see finding 9)                                 |
| Tap to dive in                | Pass: the prompt appears facing the tank and dives in                                                       |
| ▲ / ▼ rise and sink           | Pass: ▲ for 1.5 s rose 2.7 m; ▼ sank 2.1 m                                                                  |
| Thumb pad (swimming)          | Pass                                                                                                        |
| ❚❚ pause                      | Pass: opens "Stay a little longer"; Photo mode is reachable                                                 |
| Settings by touch             | Pass: toggles work and survive a reload; the slider was labelled "Mouse sensitivity" (now fixed, finding 8) |
| Hidden passages / kelp forest | Pass: swam by touch through the crevice into the outer waters, then through the cleft to the kelp           |

Placement at each passage mouth used the same temporary test hook as the Safari run; turning and swimming through were real touch input.

### iPhone 17 simulator (iOS 26.5, 402×874), production build

| Check               | Result                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Start screen        | Pass: touch guide shown; Settings now fits on the header row                                                              |
| Enter the Office    | Pass: ❚❚ and ▲ / ▼ appear                                                                                                 |
| Thumb pad / drag    | Pass: walks; dragging right turns right                                                                                   |
| Tap to dive in      | Pass: the prompt appears facing the tank and the tap dives in (see finding 10)                                            |
| ❚❚ pause and resume | Pass: "Stay a little longer" with Return to the Water and Photo mode; Return resumes underwater with the depth hint shown |

## How Safari was driven

`safaridriver` with a small WebDriver client. Clicks and held keys were real WebDriver input. For travel only, a temporary line in `src/main.ts` exposed the app as `window.__cozy` (as the Playwright harnesses do) so the swimmer could be placed at the crevice and at the cleft; W was then held for real. That line was reverted and is not in this branch.

## Known limits

Simulators use the Mac's GPU and memory, not a phone's, so they say nothing about mobile performance or thermals. No performance figures are claimed here.
