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
  the frame time. The rate is 0.0042 rad/px × the Look sensitivity setting, and "Invert vertical
  look" applies. Pitch has the same limits as the mouse.
- **Depth.** There are no rise or sink controls on any device. As with the mouse and keyboard,
  you change depth by swimming where you look: `movementDirection` tilts the swim by the pitch, so
  looking up and swimming rises and looking down and swimming sinks.
- **Reduced motion.** Look snaps (no smoothing), as with the mouse. The thumb pad has no
  animation.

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
- **Every pause clears held input:** the thumb pad and the look finger. Nothing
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

## Collection links on the pause screen

The **Field album** and **For your tank** links sit together in one row (`.collection-links`). On touch screens each link is a 44 px target, with its underline kept on the text. On a sideways phone the row is right-aligned under the buttons, so the depth readout at the bottom left can't cover it.

## Placing decorations

Touch players place decorations from the "For your tank" book, with no mouse or keyboard:

1. Pause, then open **For your tank**.
2. On a coral, plant, rock or decoration, tap **Place in tank**. The book closes and you are back in your aquarium.
3. A preview of the piece appears in the water and follows the centre of your view. Look around with the touch-look drag to aim it; looking down brings it closer.
4. Tap **Place** to set it down. The tank saves at once.

While a preview is showing, a small group of buttons sits at the bottom right:

- **Place:** the wide, light main action.
- **⟳ Turn:** turns the preview one step.
- **× Cancel:** removes the preview without changing the tank.

After a placement, the group shows only **Undo** for 8 seconds. The book's Undo works at any time.

**Placement rules.** Place uses exactly the rules of F and the mouse click on desktop: the surface and snapping, rock and channel collisions, fish routes and clearance, capacity, the aquarium's bounds, undo history and saving.

- When the piece can't go where you are looking, Place is dashed and does nothing, and the hint at the top says why: too close to rock or a fish route, or wait for a fish to pass.
- Place has to be ready at the moment of the tap, and a placement clears the preview, so quick double taps place one piece.

**Layout.** The group is inside the safe areas, on the look side of the screen: the thumb pad is on the left and the pause button is top left. Each button is at least 52 px. The placing hint moves to the top centre, below the header, so it covers neither the preview nor the group. Presses on the buttons never become look drags, thumb-pad moves, page swipes or clicks on the scene. A tap's compatibility mouse events never place, because the desktop click-to-place needs the mouse captured.

**Ending placement.** Placing ends cleanly, with no preview left in the water, when you:

- pause;
- turn the phone upright;
- switch tabs or apps;
- leave the aquarium.

**How it's wired.** The editor follows the engaged controls (`PlayerControls.locked`: pointer lock on desktop, the touch controls on a touch screen), passed in by `Application`; it no longer checks pointer lock directly. The buttons are in `src/catalog/touchPlacement.ts`.

`validation/touch-placement.mjs` checks all of this on the production build.

## Books: taps versus swipes

In the field album and the "For your tank" book, a sideways swipe on the page turns it, and a tap on a button does what the button says. The rules are in `src/ui/bookSwipe.ts`:

- A gesture that starts on a button, link or tab is never a swipe.
- Only a drag of at least 60 px that is clearly sideways turns the page. A short drag, or a vertical one (scrolling the book on a phone), turns nothing.
- Each new touch starts afresh. A scroll that ends in `pointercancel` and a second finger both clear the gesture.

These rules fix a playtest bug: tapping **Add one** after scrolling the book turned the page and added nothing. `validation/book-touch.mjs` checks the rules on the production build.

## Home-screen icon

Adding Cozy Diver to a phone's home screen shows the wave mark (from the header and favicon) on deep water, labelled "Cozy Diver".

- **iPhone:** `index.html` links `/icons/apple-touch-icon.png` (180 px).
- **Android:** `index.html` links `/manifest.webmanifest`, which lists 192 px and 512 px icons and a 512 px maskable icon. The maskable icon keeps the mark inside the safe zone, so round and squircle masks do not cut it.
- **Behaviour:** the manifest's `display` is `browser`, so the home-screen icon opens the game in the browser, like a bookmark. Saves stay shared with the browser.
- **Rebuilding:** the icons are generated by `tools/icons/make-icons.mjs` (`node tools/icons/make-icons.mjs`).

## Graphics detail

Touch-only devices (phones and tablets) start on **Settings → Graphics detail: Lighter**. On Full, iPhones ran out of memory deep into a tour of the areas and Safari reloaded the page; on Lighter a beta playtest explored every area without a reload. Desktop still starts on Full. A saved choice is kept, so players who already saved Full keep it and can switch in Settings.

## Known limits

- **Not verified on iOS Safari or on real devices.** The checks so far ran in Chromium with
  Playwright's device emulation (touch, coarse pointer, mobile viewport, iOS user agent), driven by
  DevTools touch events. That is not WebKit. These were not run:
  - the iPhone 17 and iPad Pro 11-inch (M5) iOS 26.5 simulators
  - Safari's own gesture handling (edge swipes, double-tap zoom and the bottom-bar overlay)

  See "Validation" below.

- **Moving a placed decoration is desktop-only.** On a keyboard, G picks up the piece you are
  looking at and X removes it. Touch has no move. To change a piece by touch, remove it in the
  "For your tank" book (**Remove one**) and place it again.
- **Turning is one way by touch.** Turn steps one way (Shift+R turns back on a keyboard); keep
  tapping to come round.
- **Photo mode** has no on-screen shortcut (P on a keyboard). It is still reachable from the
  pause screen's Photo mode button.
- **No mobile quality tier.** The renderer, fish counts and far planes are as on desktop.
  MOBILE_FEASIBILITY.md assigns the quality tier to a later pass, so frame rate and heat on phones
  are unmeasured.
- **iOS before 16.4 is not supported.** The build targets Safari/iOS 16.4+. Older versions such as
  iOS 16.1 now see a short "too old" message instead of a blank page (see
  [BROWSER_SUPPORT.md](BROWSER_SUPPORT.md)).
- **A finger resting on the start or pause screen when play starts is not picked up.** The browser may treat that touch as a pan, so it cancels it. Lift the finger and touch again.
- Rotating the device while the thumb pad is down keeps the pad where it was until the thumb is
  lifted.

## Validation

`validation/touch-controls.mjs` drives the real page with Playwright's device emulation and DevTools touch events. It defaults to `iPhone 17 landscape`; set `COZY_DEVICE` to any Playwright device name.

```bash
npm run build
```

```bash
npx vite preview --host 127.0.0.1 --port 4173
```

```bash
COZY_URL=http://127.0.0.1:4173 COZY_DEVICE='iPhone 17 landscape' node validation/touch-controls.mjs
```

Against the production preview it checks:

- the device is touch-only, and the start screen shows the touch guide with no mouse notice;
- entering the office engages, and every on-screen control is at least 44 px;
- the only on-screen button is Pause (there are no rise or sink buttons);
- looking up and swimming rises; looking down and swimming sinks;
- a hidden tab, losing focus and Escape each pause;
- on a phone: no rotate screen in landscape, entering asks for full screen, turning upright shows the rotate screen and pauses, turning back shows the pause screen, and the game fits the landscape height exactly;
- no page errors.

Against the dev server (`npx vite --host 127.0.0.1 --port 5173`) it also checks walking with the pad, turning by dragging, that a hidden tab clears held input, and swimming through the crevice into the outer waters and on into the kelp forest.

Software rendering is slow, so the script reads depth only once the glide has settled. Results are recorded in each pass's PR, not here; the last run (0.8.0-beta.3, Chromium headless) passed iPhone 17 landscape and Pixel 7 landscape 19/19 and iPad Pro 11 15/15 on the production preview.

Beta compatibility results by platform live in [compatibility-testing/BETA_COMPATIBILITY_REPORT.md](compatibility-testing/BETA_COMPATIBILITY_REPORT.md).
