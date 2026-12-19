/* Placing a decoration by touch (mobile Pass 3), with real touch input in Chromium.
 *
 *   npm run build:production && npx vite preview --port 4173 &
 *   COZY_URL=http://127.0.0.1:4173 COZY_OUTPUT=/tmp/cozy-placement node validation/touch-placement.mjs
 *
 * Runs against the production build: the bundle's `new App(#app)` is patched to start in the
 * aquarium and expose `window.__cozy`. On each touch viewport (iPhone and Android landscape, iPad
 * landscape and portrait) it opens "For your tank", chooses Place in tank, aims by touch-look and:
 *   - the Place group appears only with a preview; it sits inside the viewport, clear of the pause
 *     button, the thumb-pad side and the placing hint;
 *   - Place while blocked places nothing; Turn turns without placing;
 *   - Place places exactly one (also when tapped twice) and saves; Undo takes it back;
 *   - Cancel removes the preview (no ghost left) without changing the tank;
 *   - pausing, turning the phone upright and hiding the tab end placing (group hidden, no ghost);
 *   - the thumb pad still swims afterwards; a reload restores the placed decoration.
 * Desktop: no touch group; with the mouse captured, R turns, F places, Z undoes, and a click
 * places; the touch buttons never appear.
 * COZY_VIEWS=iPhone,desktop runs only the named viewports. Fails on any assertion or page error.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium, devices } = await import(
  process.env.COZY_PLAYWRIGHT || 'playwright'
);
const output = process.env.COZY_OUTPUT || '/tmp/cozy-placement';
fs.mkdirSync(output, { recursive: true });
const base = process.env.COZY_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
  ],
});
const report = { base, errors: [], checks: [], boxes: {} };
const check = (name, ok, detail) => {
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  assert.ok(
    ok,
    `${name}${detail === undefined ? '' : `: ${JSON.stringify(detail)}`}`,
  );
};
const VIEWS = {
  'iPhone 17 landscape': {
    viewport: { width: 874, height: 402 },
    isMobile: true,
    hasTouch: true,
  },
  'Android landscape': devices['Pixel 7 landscape'],
  'iPad landscape': devices['iPad (gen 7) landscape'],
  'iPad portrait': devices['iPad (gen 7)'],
  desktop: { viewport: { width: 1280, height: 800 } },
};
const only = process.env.COZY_VIEWS?.split(',');

async function session(name, options) {
  const context = await browser.newContext(options);
  await context.route(/\/assets\/index-[^/]*\.js$/, async (route) => {
    const r = await route.fetch();
    const body = (await r.text()).replace(
      /new (\w+)\(document\.querySelector\(`#app`\)\)/,
      'window.__cozy=new $1(document.querySelector(`#app`),void 0,{startMode:`aquarium`})',
    );
    await route.fulfill({ response: r, body });
  });
  await context.addInitScript(() => {
    if (sessionStorage.getItem('placement-seeded')) return;
    sessionStorage.setItem('placement-seeded', '1');
    localStorage.clear();
    localStorage.setItem('cozy-diver.dived.v1', '1');
    localStorage.setItem(
      'cozy-diver.journal.v1',
      JSON.stringify({
        version: 1,
        seen: ['coral:plate', 'species:blue-tang'].map((id) => ({
          id,
          first: '2026-12-01T00:00:00.000Z',
        })),
      }),
    );
  });
  const page = await context.newPage();
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => report.errors.push(`${name}: ${e.message}`));
  const cdp = options.hasTouch ? await context.newCDPSession(page) : undefined;
  return { context, page, cdp };
}

const state = (page) =>
  page.evaluate(() => {
    const a = window.__cozy,
      m = a.tankEditor.model,
      group = document.querySelector('.touch-placement'),
      ghost = a.world.scene?.getObjectByName?.('Tank placement preview'),
      hint = document.querySelector('.tank-hint');
    let ghosts = 0;
    a.world.scene?.traverse?.((o) => {
      if (o.name === 'Tank placement preview' && o.visible) ghosts += 1;
    });
    return {
      book: a.tankBook.isOpen,
      swimming: !!document.querySelector('.is-swimming'),
      preview: !!m.preview,
      rotation: m.preview?.rotation ?? null,
      items: m.items.length,
      canUndo: m.canUndo,
      ghostVisible: !!ghost?.visible,
      ghosts,
      group: !!group && !group.hidden,
      buttons: [...(group?.querySelectorAll('button') ?? [])]
        .filter((b) => !b.hidden && !group.hidden)
        .map(
          (b) =>
            b.textContent + (b.classList.contains('is-blocked') ? '!' : ''),
        ),
      hint: hint && !hint.hidden ? hint.textContent : '',
      saved: (() => {
        try {
          return (
            JSON.parse(localStorage.getItem('cozy-diver.tank.v1') ?? '{}')
              .items ?? []
          ).length;
        } catch {
          return -1;
        }
      })(),
    };
  });

async function load(page) {
  await page.waitForFunction(
    () => window.__cozy?.tankEditor && window.__cozy.tankBook,
  );
  await page.evaluate(() =>
    Promise.all([window.__cozy.world.prepared, window.__cozy.tankEditor.ready]),
  );
}
async function enterWater(page, touch) {
  // A real click where the button shows (desktop: it asks for pointer lock).
  const enter = page.locator('#enter');
  if (!touch && (await enter.isVisible())) await enter.click();
  else await page.evaluate(() => document.querySelector('#enter').click());
  await page.waitForTimeout(1500);
}
async function pause(page, touch) {
  if (touch) await page.tap('.touch-pause');
  else await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
}
/** Open the book and choose Place in tank on the first decoration that can be placed. */
async function choosePlacement(page, touch) {
  const link = page.locator('.seen-toggle', { hasText: 'For your tank' });
  if (touch) await link.tap();
  else await link.click();
  await page.waitForFunction(() => window.__cozy.tankBook.isOpen);
  await page.waitForTimeout(500);
  const key = await page.evaluate(
    () =>
      [
        ...document.querySelectorAll(
          '.tank-book [data-key^="item-"][data-key$=":add"]',
        ),
      ].find((b) => !b.disabled)?.dataset.key,
  );
  const b = page.locator(`.tank-book [data-key="${key}"]`);
  await b.scrollIntoViewIfNeeded();
  if (touch) await b.tap();
  else await b.click();
  await page.waitForTimeout(1500);
  return key;
}
function toucher(cdp, page) {
  const send = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  return async (x, y, dx, dy, steps = 8) => {
    await send('touchStart', [{ x, y }]);
    for (let i = 1; i <= steps; i++) {
      await send('touchMove', [
        { x: x + (dx * i) / steps, y: y + (dy * i) / steps },
      ]);
      await page.waitForTimeout(16);
    }
    await send('touchEnd', []);
    await page.waitForTimeout(500);
  };
}
/** Touch-look: down at the sand, then turn in steps until the preview fits (Place ready). */
async function aimByTouch(page, drag, size) {
  const lookX = size.width * 0.7,
    lookY = size.height * 0.35,
    pitch = () => page.evaluate(() => window.__cozy.controls.pitch);
  // Look down at the sand ahead (about 25–45° down), whatever the view was before.
  for (let i = 0; i < 12; i++) {
    const p = await pitch();
    if (p > -0.45) await drag(lookX, lookY, 0, 40, 4);
    else if (p < -0.8) await drag(lookX, lookY + 60, 0, -40, 4);
    else break;
  }
  for (let k = 0; k < 40; k++) {
    let s = await state(page);
    if (s.buttons.includes('Place')) return true;
    // It fits but a fish is passing: wait for it rather than turning away.
    for (let w = 0; w < 6 && /fish to pass/.test(s.hint); w++) {
      await page.waitForTimeout(500);
      s = await state(page);
      if (s.buttons.includes('Place')) return true;
    }
    await drag(lookX, lookY, -60, 0, 6);
  }
  return false;
}
/** Bounding boxes of the controls that must not overlap. */
const boxes = (page) =>
  page.evaluate(() => {
    const box = (sel) => {
      const e = document.querySelector(sel);
      if (!e || e.hidden || e.closest('[hidden]')) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
    };
    return {
      view: { w: innerWidth, h: innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
      group: box('.touch-placement'),
      place: box('.placement-place'),
      turn: box('.placement-turn'),
      cancel: box('.placement-cancel'),
      pause: box('.touch-pause'),
      hint: box('.tank-hint'),
      audio: box('.audio-toggle'),
    };
  });
const overlap = (a, b) =>
  !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

try {
  for (const [name, options] of Object.entries(VIEWS)) {
    if (only && !only.some((v) => name.includes(v))) continue;
    const touch = !!options.hasTouch;
    const { context, page, cdp } = await session(name, options);
    await page.goto(base);
    await load(page);
    await enterWater(page, touch);
    const size = page.viewportSize();

    if (touch) {
      const drag = toucher(cdp, page);
      check(
        `${name}: no Place group while just swimming`,
        !(await state(page)).group,
      );
      await pause(page, touch);
      await choosePlacement(page, touch);
      let s = await state(page);
      check(
        `${name}: Place in tank closes the book and starts a preview`,
        !s.book && s.swimming && s.preview,
        s,
      );
      check(
        `${name}: the Place group appears with the preview`,
        s.group && s.buttons.some((b) => b.startsWith('Place')),
        s,
      );

      // Blocked: Place does nothing. Aim at the rock (look up, at the pillar) if not already blocked.
      if (!s.buttons.includes('Place!'))
        await drag(size.width * 0.7, size.height * 0.5, 0, -120, 8);
      s = await state(page);
      if (s.buttons.includes('Place!')) {
        const before = s.items;
        // A blocked Place is aria-disabled (still tappable: it explains why), so force the tap.
        await page.locator('.placement-place').tap({ force: true });
        await page.waitForTimeout(300);
        s = await state(page);
        check(
          `${name}: Place while blocked places nothing`,
          s.items === before && s.preview,
          s,
        );
        check(
          `${name}: a blocked Place says why`,
          /rock|fish|sand/.test(s.hint),
          s.hint,
        );
      }

      // Aim by touch-look until it fits.
      check(
        `${name}: touch-look finds a spot that fits`,
        await aimByTouch(page, drag, size),
      );
      const layout = await boxes(page);
      report.boxes[name] = layout;
      const inside = (b) =>
        b &&
        b.l >= 0 &&
        b.t >= 0 &&
        b.r <= layout.view.w &&
        b.b <= layout.view.h;
      check(
        `${name}: the group is inside the viewport`,
        inside(layout.group),
        layout,
      );
      check(
        `${name}: Place is at least 52 px tall`,
        layout.place.b - layout.place.t >= 52,
        layout.place,
      );
      check(
        `${name}: Turn and Cancel are at least 52 px`,
        layout.turn.b - layout.turn.t >= 52 &&
          layout.cancel.b - layout.cancel.t >= 52,
      );
      check(
        `${name}: the group is clear of the pause button and the hint`,
        !overlap(layout.group, layout.pause) &&
          !overlap(layout.group, layout.hint),
        layout,
      );
      check(
        `${name}: the hint is clear of Mute`,
        !overlap(layout.hint, layout.audio),
        layout,
      );
      check(
        `${name}: the group is on the look side, not the thumb pad`,
        layout.group.l >= layout.view.w * 0.4,
        layout.group,
      );
      check(
        `${name}: no sideways scrolling`,
        layout.scrollWidth <= layout.view.w,
      );
      await page.screenshot({
        path: path.join(output, `${name.replace(/ /g, '-')}-placing.png`),
      });

      // Turn: rotates, places nothing.
      s = await state(page);
      await page.locator('.placement-turn').tap();
      await page.waitForTimeout(300);
      const turned = await state(page);
      check(
        `${name}: Turn rotates the preview without placing`,
        turned.rotation !== s.rotation &&
          turned.items === s.items &&
          turned.preview,
        { s, turned },
      );

      // Place (twice, quickly): exactly one, saved.
      check(
        `${name}: still fits after turning (or re-aimed)`,
        await aimByTouch(page, drag, size),
      );
      const before = await state(page);
      await page.locator('.placement-place').tap();
      await page
        .locator('.placement-place')
        .tap({ force: true, timeout: 500 })
        .catch(() => {});
      await page.waitForTimeout(600);
      s = await state(page);
      check(
        `${name}: Place places exactly one`,
        s.items === before.items + 1 && !s.preview,
        { before, s },
      );
      check(`${name}: the placement is saved`, s.saved === s.items, s);
      check(`${name}: no ghost left after placing`, s.ghosts === 0, s);
      check(
        `${name}: Undo is offered after placing`,
        s.buttons.join() === 'Undo',
        s,
      );
      await page.screenshot({
        path: path.join(output, `${name.replace(/ /g, '-')}-placed.png`),
      });

      // Undo reverses it (and saves).
      await page.locator('.placement-undo').tap();
      await page.waitForTimeout(500);
      s = await state(page);
      check(
        `${name}: Undo reverses the placement`,
        s.items === before.items && s.saved === before.items,
        s,
      );
      check(`${name}: the group hides after Undo`, !s.group, s);

      // Cancel: preview gone, tank unchanged, no ghost.
      await pause(page, touch);
      await choosePlacement(page, touch);
      await page.waitForTimeout(400);
      const preCancel = await state(page);
      await page.locator('.placement-cancel').tap();
      await page.waitForTimeout(400);
      s = await state(page);
      check(
        `${name}: Cancel removes the preview without changing the tank`,
        !s.preview && s.items === preCancel.items && s.ghosts === 0 && !s.group,
        s,
      );
      check(`${name}: Cancel keeps swimming`, s.swimming, s);

      // Pausing mid-placement ends it cleanly.
      await pause(page, touch);
      await choosePlacement(page, touch);
      await pause(page, touch);
      s = await state(page);
      check(
        `${name}: pausing ends placing (no preview, no ghost, group hidden)`,
        !s.preview && s.ghosts === 0 && !s.group && !s.swimming,
        s,
      );

      // A hidden tab mid-placement ends it too.
      await choosePlacement(page, touch);
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', {
          configurable: true,
          get: () => true,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForTimeout(400);
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', {
          configurable: true,
          get: () => false,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForTimeout(400);
      s = await state(page);
      check(
        `${name}: leaving the tab ends placing`,
        !s.preview && s.ghosts === 0 && !s.group,
        s,
      );

      // Turning a phone upright mid-placement pauses and ends it.
      if (name.includes('landscape') && !name.includes('iPad')) {
        await choosePlacement(page, touch);
        // A mobile-emulated window cannot be resized: turn the emulated screen instead.
        const turnScreen = (width, height, type) =>
          cdp.send('Emulation.setDeviceMetricsOverride', {
            width,
            height,
            deviceScaleFactor: 0,
            mobile: true,
            screenWidth: width,
            screenHeight: height,
            screenOrientation: {
              type,
              angle: type.startsWith('portrait') ? 0 : 90,
            },
          });
        await turnScreen(size.height, size.width, 'portraitPrimary');
        await page.waitForTimeout(800);
        s = await state(page);
        check(
          `${name}: turning the phone upright ends placing`,
          !s.preview && s.ghosts === 0 && !s.group,
          s,
        );
        await turnScreen(size.width, size.height, 'landscapePrimary');
        await page.waitForTimeout(800);
      }

      // The thumb pad still swims afterwards.
      const enter = page.locator('#enter');
      if (await enter.isVisible()) await enter.tap();
      else await page.evaluate(() => document.querySelector('#enter').click());
      await page.waitForTimeout(1200);
      const from = await page.evaluate(() => ({
        ...window.__cozy.state.position,
      }));
      await drag(size.width * 0.15, size.height * 0.7, 0, -50, 30);
      const to = await page.evaluate(() => ({
        ...window.__cozy.state.position,
      }));
      check(
        `${name}: the thumb pad still swims`,
        Math.hypot(to.x - from.x, to.z - from.z, to.y - from.y) > 0.05,
        { from, to },
      );

      // Place one to keep, then reload: it is restored.
      await pause(page, touch);
      await choosePlacement(page, touch);
      check(
        `${name}: aims again for the kept decoration`,
        await aimByTouch(page, drag, size),
      );
      await page.locator('.placement-place').tap();
      await page.waitForTimeout(600);
      const kept = (await state(page)).items;
      await page.reload();
      await load(page);
      s = await state(page);
      check(
        `${name}: a reload restores the placed decoration`,
        s.items === kept && kept > 0,
        { kept, s },
      );
    } else {
      // Desktop: keys and the mouse, unchanged; no touch group.
      const locked = await page.evaluate(() => !!document.pointerLockElement);
      check(
        `${name}: no touch Place group on desktop`,
        (await page.locator('.touch-placement').count()) === 0,
      );
      if (!locked) {
        report.checks.push({
          name: `${name}: pointer lock unavailable here; keys checked by unit tests`,
          ok: true,
        });
      } else {
        await pause(page, false);
        await choosePlacement(page, false);
        await page.waitForTimeout(800);
        let s = await state(page);
        check(`${name}: Place in tank starts a preview`, s.preview, s);
        const r0 = s.rotation;
        await page.keyboard.press('KeyR');
        await page.waitForTimeout(200);
        s = await state(page);
        check(`${name}: R turns the preview`, s.rotation !== r0, s);
        // Aim (the camera, as mouse-look would) until it fits and nothing is passing.
        const aim = async () => {
          for (let k = 0; k < 60; k++) {
            const ok = await page.evaluate((k) => {
              const a = window.__cozy;
              // The controls ease toward a target look: set both.
              const c = a.controls;
              c.pitch = c.targetPitch = -0.6;
              if (k) c.yaw = c.targetYaw = c.yaw + 0.21;
              return a.tankEditor.model.valid;
            }, k);
            await page.waitForTimeout(250);
            const s = await state(page);
            if (ok && /F or click to place/.test(s.hint)) return true;
          }
          return false;
        };
        check(`${name}: aims at a spot that fits`, await aim());
        const before = (await state(page)).items;
        await page.keyboard.press('KeyF');
        await page.waitForTimeout(400);
        s = await state(page);
        check(
          `${name}: F places one and saves`,
          s.items === before + 1 && !s.preview && s.saved === s.items,
          s,
        );
        await page.keyboard.press('KeyZ');
        await page.waitForTimeout(400);
        s = await state(page);
        check(
          `${name}: Z undoes it`,
          s.items === before && s.saved === before,
          s,
        );
        // A left click places too.
        await pause(page, false);
        await choosePlacement(page, false);
        await page.waitForTimeout(600);
        check(`${name}: aims again`, await aim());
        await page.mouse.down();
        await page.mouse.up();
        await page.waitForTimeout(400);
        s = await state(page);
        check(
          `${name}: a click places one`,
          s.items === before + 1 && !s.preview,
          s,
        );
        // Z with a preview cancels it (nothing placed).
        await pause(page, false);
        await choosePlacement(page, false);
        await page.waitForTimeout(600);
        await page.keyboard.press('KeyZ');
        await page.waitForTimeout(300);
        s = await state(page);
        check(
          `${name}: Z with a preview cancels it`,
          !s.preview && s.items === before + 1 && s.ghosts === 0,
          s,
        );
        check(`${name}: still no touch group`, !s.group);
      }
    }
    await context.close();
  }
  check('no page errors', report.errors.length === 0, report.errors);
} finally {
  fs.writeFileSync(
    path.join(output, 'report.json'),
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
console.log(
  `${report.checks.filter((c) => c.ok).length} of ${report.checks.length} checks pass`,
);
