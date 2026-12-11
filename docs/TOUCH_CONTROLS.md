# Touch controls

Cozy Diver plays on phones and tablets that have no mouse or trackpad. This follows the design
proposed in [MOBILE_FEASIBILITY.md](MOBILE_FEASIBILITY.md) (Pass 058). The desktop mouse and
keyboard path is unchanged.

## When touch is used

The capability probe (`src/rendering/capabilities.ts`) reports `touchOnly`. That means the device
matches `(any-pointer: coarse)` and not `(any-pointer: fine)`.

When the device is touch-only, `Application` uses `TouchControls` instead of `SwimControls`. The
start screen shows the touch guide in place of the old "needs a mouse or trackpad" notice. A
tablet with a mouse or trackpad attached reports a fine pointer, so it keeps the desktop scheme.

## The scheme

| Action                   | Touch                                                              |
| ------------------------ | ------------------------------------------------------------------ |
| Walk / swim              | Thumb pad: put a thumb down on the left 40% of the screen and push |
| Look                     | Drag anywhere else (a second finger on the left also looks)        |
| Rise / sink              | Look up or down while swimming (no buttons, as on desktop)         |
| Dive in / back to office | Tap the prompt ("Tap to dive in", "Tap to return to the office")   |
| Pause                    | ❚❚ (top left). Escape also pauses if a keyboard is attached        |
| Resume                   | The pause screen's buttons (Return to the Water / the Office)      |

How input is mapped:

- **Thumb pad.** The pad appears where the thumb lands. Push 56 px for full speed; the first 14%
  is a deadzone. The result never goes beyond length 1, so diagonals are no faster than straight
  ahead.
- **Look.** A drag is treated as a displacement, like mouse movement, and is never multiplied by
  the frame time. The rate is 0.0042 rad/px × the Look sensitivity setting (formerly labelled "Mouse sensitivity"), and "Invert vertical
  look" applies. Pitch has the same limits as the mouse.
- **Depth.** There are no rise or sink controls on any device. As with the mouse and keyboard,
  you change depth by swimming where you look: `movementDirection` tilts the swim by the pitch, so
  looking up and swimming rises and looking down and swimming sinks.
- **Reduced motion.** Look snaps (no smoothing), as with the mouse. The pad and buttons have no
  animations.

All of this mapping is pure logic in `src/controls/touchInput.ts`, tested in
`tests/touch-controls.test.ts`.

## Lifecycle

On touch, "engaged" replaces pointer lock. Both schemes implement `PlayerControls`
(`src/controls/PlayerControls.ts`), and `Application` calls only `engage()` and `release()`.

- **Engages:** only an Enter button (Enter the Office, Dive In, Return to the Water). That tap is
  also the gesture that unlocks audio.
- **Pauses:** the pause button, Escape, a hidden tab (`visibilitychange`), the window losing focus
  (`blur`, e.g. an app switch or notification shade) and `pagehide`.
- **Transitions** (the end of a dive or switch, and passages between worlds) call `clear()`. On touch, this stops movement, and re-centres the thumb pad under the thumb. It keeps following fingers already on the screen, so they work without being lifted. A pause forgets them.
- **A finger whose touch-down was missed** is adopted on its first move. Moves and lifts are heard on the whole document, because a touch's events go to the element it first landed on.
- **Every event clears held input:** the thumb pad and the look finger. Nothing
  keeps swimming after a pause or a return to the page. `pointercancel` and lost pointer capture
  (e.g. a system gesture taking the touch) release that finger.

## Layout

- On touch, every on-screen control is at least 44 px: the pause button is 52 px, and the tappable
  prompt is at least 44 px tall.
- The header buttons (Mute, Settings) keep the existing 44 px coarse-pointer minimum. On touch
  they also get an opaque background, 13 px type and no wrapping, so they stay legible over bright
  water.
- The look layer sits under the header, so Mute stays reachable while swimming.
- Buttons respect the safe-area insets.
- The keyboard legend and the "W A S D … mouse" entry note are hidden on touch.
- On phone-width touch screens (≤ 600 px), Mute and the wordmark are hidden during play; both are on the pause screen.

## Phones are played sideways

A phone is a touch-only screen whose shorter side is under 500 px (`src/ui/phoneOrientation.ts`). Tablets are left alone: they are comfortable either way.

- **Portrait:** a "Turn your phone sideways" screen covers everything. Turning a phone upright mid-game pauses (held input is dropped); turning it back shows the pause screen, ready to resume. Nothing can be entered while it shows. Its phone icon turns once per cycle, and stays still with reduced motion.
- **Android:** tapping an Enter button also asks for full screen locked to landscape (the Fullscreen and Screen Orientation APIs). That hides the browser's address bar, so the whole height is used. A refusal is quiet; the rotate screen still covers portrait.
- **iPhone:** a web page cannot lock orientation or go full screen on iPhone, so the rotate screen is the only guard. Safari's toolbar keeps some height in landscape; players can hide it from the "aA" menu, or add Cozy Diver to the home screen.
- **Full height:** the game is sized to the space the browser actually leaves (`100dvh`), and touch screens drop the desktop's 600 px minimum height, which used to push the bottom third of a sideways phone off screen.
- **Short landscape layout:** on a sideways phone the start and pause screens fit without scrolling: a smaller headline, tighter spacing, and the captions, tagline and duplicate loading line left out.

## Known limits

- **Not verified on iOS Safari or on real devices.** The checks so far ran in Chromium with
  Playwright's device emulation (touch, coarse pointer, mobile viewport, iOS user agent), driven by
  DevTools touch events. That is not WebKit. These were not run:
  - the iPhone 17 and iPad Pro 11-inch (M5) iOS 26.5 simulators
  - Safari's own gesture handling (edge swipes, double-tap zoom and the bottom-bar overlay)

  See "Validation" below.

- **Tank editing stays mouse-only.** `TankEditor` places, moves and rotates pieces only while the
  mouse is captured. On touch you can swim in the tank and open the books, but you cannot place
  pieces.
- **Photo mode** has no on-screen shortcut (P on a keyboard). It is still reachable from the
  pause screen's Photo mode button.
- **No mobile quality tier.** The renderer, fish counts and far planes are as on desktop.
  MOBILE_FEASIBILITY.md assigns the quality tier to a later pass, so frame rate and heat on phones
  are unmeasured.
- **iOS before 16.4 is not supported.** The build targets Safari/iOS 16.4+. Older versions such as
  iOS 16.1 now see a short "too old" message instead of a blank page (see
  [BROWSER_SUPPORT.md](BROWSER_SUPPORT.md)).
- **A finger resting on the start or pause screen when play starts is not picked up.** That screen scrolls on short screens, so the browser treats the touch as a pan and cancels it. Lift the finger and touch again.
- Rotating the device while the thumb pad is down keeps the pad where it was until the thumb is
  lifted.

## Validation

`validation/touch-controls.mjs` drives the real page with emulated touch.

Against the production preview (`npm run build`, then `npx vite preview --port 4173`) it checks:

- onboarding with no mouse notice;
- entering the office and engaging;
- control sizes of at least 44 px;
- pause and resume into the water;
- that the only on-screen button is Pause (no rise or sink);
- swimming up while looking up, and down while looking down;
- the thumb pad swimming where you look;
- a hidden tab, blur and Escape each pausing.

Against the dev server, it also checks:

- walking with the pad and turning by dragging;
- that a hidden tab clears held input;
- swimming with the thumb pad through the tank's crevice into the outer waters, and through the
  cleft into the kelp forest.

```bash
COZY_URL=http://127.0.0.1:4173 COZY_DEVICE='iPhone 17' node validation/touch-controls.mjs
```

Results for this pass (Chromium 158 headless, SwiftShader):

| Device emulated | Production preview | Dev server, incl. outer waters and kelp forest |
| --------------- | ------------------ | ---------------------------------------------- |
| iPhone 17       | 14/14              | 19/19                                          |
| iPad Pro 11     | 14/14              | 19/19                                          |
| Pixel 7         | 14/14              | not run                                        |

Software rendering is slow, so the script reads depth only once the glide has settled.

## Draft rows for the beta compatibility report

`docs/compatibility-testing/BETA_COMPATIBILITY_REPORT.md` is on the
`codex/beta-compatibility-testing` branch, which was not available to this pass. Suggested
replacement text for its touch rows:

| Platform                | Touch result                                                                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone (iOS Safari)     | Touch controls implemented (thumb pad, drag look, pause, tappable prompts; depth by swimming where you look). Passed in Chromium emulation of iPhone 17; **needs re-test in the iOS 26.5 simulator**. |
| iPad (iPadOS Safari)    | As above; passed in Chromium emulation of iPad Pro 11; **needs re-test in the iPad Pro 11-inch (M5) simulator**. With a trackpad attached, the desktop scheme is used.                                |
| Android Chrome          | As above; passed in Chromium emulation of Pixel 7; real-device test pending.                                                                                                                          |
| Header buttons on touch | 44 px minimum kept; opaque background and 13 px type for contrast. Needs a visual re-check on device.                                                                                                 |
| iOS 16.1                | Not supported (build target is Safari/iOS 16.4+); shows a "too old" message instead of a blank page. Needs a device re-check.                                                                         |
