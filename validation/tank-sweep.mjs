/* Everything that can live in the tank, put there and taken out again, on a desktop, a phone and a
 * tablet: all the decorations (chosen in the "For your tank" book, aimed, turned and placed), one of
 * every fish and every little visitor.
 *
 *   COZY_URL=http://127.0.0.1:5173 COZY_JOURNAL=/tmp/cozy-playthrough/storage.json \
 *     COZY_OUTPUT=/tmp/cozy-tank node validation/tank-sweep.mjs
 *
 * COZY_JOURNAL is what playthrough.mjs saved (a completed field album); without it every sighting
 * is taken as made. Desktop looks with the captured mouse, places with F or a click, and moves,
 * removes and undoes with G, X and Z. Touch looks by dragging, swims with the thumb pad and uses
 * the Place, Turn and Undo buttons. Then, on each: everything is where it should be (decorations on
 * the sand and clear of each other, animals inside the glass and out of the rocks, over a minute of
 * swimming), it is all there after a reload, and the book empties the tank again.
 * COZY_VIEWS=desktop,iPhone runs only those. Emulated touch in Chromium, not a real phone.
 */
import fs from 'node:fs';
import path from 'node:path';
const { chromium, devices } = await import(
  process.env.COZY_PLAYWRIGHT || 'playwright'
);
const output = process.env.COZY_OUTPUT || '/tmp/cozy-tank';
fs.mkdirSync(output, { recursive: true });
const base = process.env.COZY_URL || 'http://127.0.0.1:5173';
const journal =
  process.env.COZY_JOURNAL &&
  JSON.parse(fs.readFileSync(process.env.COZY_JOURNAL, 'utf8'));
const VIEWS = {
  desktop: { viewport: { width: 1100, height: 700 } },
  iPhone: {
    ...devices['iPhone 15 landscape'],
    defaultBrowserType: undefined,
    deviceScaleFactor: 1,
  },
  iPad: {
    ...devices['iPad (gen 7) landscape'],
    defaultBrowserType: undefined,
    deviceScaleFactor: 1,
  },
};
const only = process.env.COZY_VIEWS?.split(',');
const report = { base, errors: [], checks: [], views: {} };
const began = Date.now();
const log = (m) =>
  console.log(
    `[${String(Math.round((Date.now() - began) / 1000)).padStart(4)}s] ${m}`,
  );
const check = (ok, what, detail) => {
  report.checks.push({ ok: !!ok, what, ...(detail ? { detail } : {}) });
  log(
    `${ok ? 'PASS' : 'FAIL'} ${what}${detail ? ' ' + JSON.stringify(detail).slice(0, 700) : ''}`,
  );
};
const browser = await chromium.launch({
  executablePath: process.env.COZY_CHROMIUM || undefined,
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
  ],
});
try {
  for (const [name, options] of Object.entries(VIEWS)) {
    if (only && !only.includes(name)) continue;
    const touch = !!options.hasTouch,
      context = await browser.newContext(options),
      page = await context.newPage(),
      cdp = touch ? await context.newCDPSession(page) : undefined,
      size = page.viewportSize(),
      view = (report.views[name] = { placed: [], tries: {} });
    page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => report.errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') report.errors.push(`${name}: ${m.text()}`);
    });
    await page.route('**/src/main.ts*', async (route) => {
      const r = await route.fetch();
      await route.fulfill({
        response: r,
        body:
          (await r.text()) +
          '\nwindow.__cozy=app;cancelAnimationFrame(app.frame);',
      });
    });
    const ready = async () => {
      await page.waitForFunction(() => window.__cozy?.tankEditor);
      await page.evaluate(() =>
        Promise.all([
          window.__cozy.world.prepared,
          window.__cozy.office.prepared,
          window.__cozy.tankEditor.ready,
        ]),
      );
      await page.evaluate(async () => {
        window.__swim = (
          await import('/validation/playthrough-swim.js')
        ).install(window.__cozy);
      });
    };
    const swim = (fn, ...args) =>
      page.evaluate(([fn, args]) => window.__swim[fn](...args), [fn, args]);
    const press = (locator) => (touch ? locator.tap() : locator.click());
    const finger = (type, points) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    /** Look round by (dx, dy) pixels: the captured mouse, or a finger on the right of the screen. */
    let mouse = { x: size.width / 2, y: size.height / 2 };
    const look = async (dx, dy) => {
      if (touch) {
        const x = size.width * (dx < 0 ? 0.85 : 0.55),
          y = size.height * (dy < 0 ? 0.7 : 0.35);
        await finger('touchStart', [{ x, y }]);
        for (let i = 1; i <= 4; i++)
          await finger('touchMove', [
            { x: x + (dx * i) / 4, y: y + (dy * i) / 4 },
          ]);
        // Rest before lifting, as a thumb does: a swipe let go at full speed is a fling to Chromium,
        // and the next tap only stops the fling (on any page, with or without this game).
        await page.waitForTimeout(120);
        await finger('touchEnd', []);
      } else {
        // The pointer is captured: only how far it moves counts. Keep it well inside the page.
        if (
          mouse.x + dx < 20 ||
          mouse.x + dx > size.width - 20 ||
          mouse.y + dy < 20 ||
          mouse.y + dy > size.height - 20
        )
          dx = dy = 0;
        mouse = { x: mouse.x + dx, y: mouse.y + dy };
        await page.mouse.move(mouse.x, mouse.y, { steps: 3 });
      }
      await swim('step', 6);
    };
    /** Swim to a point: W, or the thumb pad pushed forward and held. */
    const swimTo = async (point) => {
      if (!(await swim('planTo', point, 1))) return false;
      if (touch) {
        const x = size.width * 0.15,
          y = size.height * 0.7;
        await finger('touchStart', [{ x, y }]);
        await finger('touchMove', [{ x, y: y - 60 }]);
      } else await page.keyboard.down('w');
      const end = await swim('follow');
      if (touch) await finger('touchEnd', []);
      else await page.keyboard.up('w');
      await swim('step', 12);
      return end === 'there';
    };
    const pause = async () => {
      if (touch) await page.locator('.touch-pause').tap();
      else await page.keyboard.press('Escape');
      await page.waitForFunction(
        () => !document.querySelector('#overlay').hidden,
      );
      await swim('step', 1);
    };
    const openBook = async () => {
      await press(page.locator('.seen-toggle', { hasText: 'For your tank' }));
      await page.waitForFunction(() => window.__cozy.tankBook.isOpen);
    };
    /** The page as it lies: not the pictures of it on a turning leaf. */
    const LIVE = '.tank-book .album-page:not([aria-hidden])';
    const turned = () =>
      page.waitForFunction(() => {
        const spread = document.querySelector('.tank-book .album-spread');
        return !document
          .getAnimations()
          .some((a) => spread.contains(a.effect?.target));
      });
    const next = page.locator('.tank-book .album-next');
    /** Turn the book to the page with this button, by its tabs. */
    const turnTo = async (key) => {
      const target = page.locator(`${LIVE} [data-key="${key}"]`),
        tabs = page.locator('.tank-book .album-tab');
      await turned();
      for (
        let i = 0;
        i < (await tabs.count()) && !(await target.count());
        i++
      ) {
        await press(tabs.nth(i));
        await turned();
      }
      while (!(await target.count()) && !(await next.isDisabled())) {
        await press(next);
        await turned();
      }
      await target.scrollIntoViewIfNeeded();
      return target;
    };
    const resume = async () => {
      await press(page.locator('#enter'));
      await page.waitForFunction(
        () => document.querySelector('#overlay').hidden,
      );
      await swim('step', 4);
    };

    await page.addInitScript((saved) => {
      if (sessionStorage.getItem('sweep')) return;
      sessionStorage.setItem('sweep', '1');
      localStorage.clear();
      // Past the first dive: the pause screen offers the water straight away.
      localStorage.setItem(
        'cozy-diver.onboarding.v1',
        JSON.stringify({ visited: true, last: 'aquarium', swimHint: true }),
      );
      for (const [k, v] of Object.entries(saved ?? {}))
        localStorage.setItem(k, v);
    }, journal);
    await page.goto(base);
    if (!journal) {
      await page.evaluate(async () => {
        const { COLLECTION } = await import('/src/collection/registry.ts'),
          { TANK_ITEMS } = await import('/src/catalog/catalog.ts'),
          ids = new Set([
            ...COLLECTION.filter((e) => e.discovery === 'sighting').map(
              (e) => e.id,
            ),
            // The tank's own moray needs no sighting; a little one joins once seen in the cave.
            'species:moray-eel',
            // Plants are noted too, though they have no page of their own.
            ...TANK_ITEMS.map((i) => i.sighting).filter(Boolean),
          ]);
        localStorage.setItem(
          'cozy-diver.journal.v1',
          JSON.stringify({
            version: 1,
            seen: [...ids].map((id) => ({
              id,
              first: '2026-12-01T00:00:00.000Z',
            })),
          }),
        );
      });
      await page.reload();
    }
    await ready();
    const all = await page.evaluate(async () => {
      const { TANK_ITEMS } = await import('/src/catalog/catalog.ts'),
        { TANK_FISH } = await import('/src/config/tankFish.ts'),
        { COLLECTION } = await import('/src/collection/registry.ts');
      return {
        items: TANK_ITEMS.map((i) => i.kind),
        fish: TANK_FISH.map((f) => f.species),
        young: COLLECTION.filter((e) => e.tank?.slot === 'animal').map(
          (e) => e.tank.key,
        ),
      };
    });
    view.expected = {
      items: all.items.length,
      fish: all.fish.length,
      young: all.young.length,
    };
    await resume();
    check(
      (await swim('status')).mode === 'aquarium',
      `${name}: swimming in the tank`,
    );

    // Decorations, one of every kind.
    const spots = [
      { x: -6.5, y: 3, z: 6 },
      { x: 6.5, y: 3, z: 6 },
      { x: -10, y: 3, z: 9 },
      { x: 10, y: 3, z: 9 },
      { x: 9, y: 3, z: 1 },
      { x: -9, y: 3, z: 1 },
      { x: 12, y: 3, z: -5 },
      { x: -12, y: 3, z: -5 },
    ];
    let spot = 0;
    const down = async () => {
      for (let i = 0; i < 25; i++) {
        const { pitch } = await swim('placing');
        if (pitch > -0.42) await look(0, 40);
        else if (pitch < -0.85) await look(0, -40);
        else break;
      }
    };
    const fits = (p) => /click to place|tap Place/i.test(p.hint);
    /** Look about, and swim on if need be, until the piece fits where it is aimed. */
    const aim = async () => {
      let tries = 0;
      for (let place = 0; place < spots.length + 1; place++) {
        await down();
        for (let turn = 0; turn < 14; turn++) {
          let p = await swim('placing');
          tries++;
          if (await ok(p)) return tries;
          if (p.fits) {
            // It fits, but a fish is passing: wait for it.
            await swim('step', 12);
            p = await swim('placing');
            if (await ok(p)) return tries;
          }
          await look(turn % 2 ? -110 : -110, 0);
          if (!touch && mouse.x < 160) {
            // Lift the mouse and put it back (no movement counts while it is not captured).
            mouse = { x: size.width - 60, y: mouse.y };
            const { yaw, pitch } = await swim('placing');
            await page.mouse.move(mouse.x, mouse.y);
            await page.evaluate(
              ([yaw, pitch]) => {
                const c = window.__cozy.controls;
                c.yaw = c.targetYaw = yaw;
                c.pitch = c.targetPitch = pitch;
              },
              [yaw, pitch],
            );
          }
        }
        while (!(await swimTo(spots[spot++ % spots.length])) && spot < 60);
      }
      return 0;
    };
    const ok = async (p) =>
      touch
        ? (await page.locator('.placement-place').isVisible()) &&
          !(await page
            .locator('.placement-place')
            .evaluate((b) => b.classList.contains('is-blocked')))
        : fits(p);
    /** A tap becomes a click a moment later. */
    const landed = async () => {
      await page
        .waitForFunction(() => !window.__cozy.tankEditor.model.preview, null, {
          timeout: 3000,
        })
        .catch(() => {});
      await swim('step', 2);
    };
    // Every press of Place that reached the button.
    if (touch)
      await page.evaluate(() => {
        window.__presses = 0;
        document
          .querySelector('.placement-place')
          .addEventListener('click', () => window.__presses++, true);
      });
    for (const [i, kind] of all.items.entries()) {
      await swimTo(spots[spot++ % spots.length]);
      await pause();
      await openBook();
      await press(await turnTo(`item-${kind}:add`));
      await page.waitForFunction(
        () => document.querySelector('#overlay').hidden,
      );
      await swim('step', 3);
      const before = await swim('placing');
      if (before.preview !== kind) {
        check(false, `${name}: ${kind} is ready to place`, before);
        continue;
      }
      // Turn it, as people do, then find it a place.
      if (touch) await page.locator('.placement-turn').tap();
      else await page.keyboard.press('r');
      await swim('step', 2);
      const turned = await swim('placing');
      view.tries[kind] = await aim();
      const put = async () => {
        if (touch) await page.locator('.placement-place').tap();
        else if (i % 2) await page.keyboard.press('f');
        else {
          await page.mouse.down();
          await page.mouse.up();
        }
        await landed();
      };
      await put();
      // The game looks once more as the button goes down, and a fish may just have come by: aim
      // again and press again, as anyone would.
      for (
        let again = 0;
        again < 3 && (await swim('placing')).preview;
        again++
      ) {
        (view.pressedAgain ??= []).push(kind);
        await aim();
        await put();
      }
      const after = await swim('placing');
      const done =
        turned.rotation !== before.rotation &&
        after.items === before.items + 1 &&
        !after.preview;
      if (done) view.placed.push(kind);
      else check(false, `${name}: ${kind} placed`, { before, turned, after });
    }
    check(
      view.placed.length === all.items.length,
      `${name}: every decoration placed`,
      {
        placed: view.placed.length,
        of: all.items.length,
        pressedAgain: view.pressedAgain,
        presses: await page.evaluate(() => window.__presses),
      },
    );
    // Taking it back, and putting it back.
    const count = (await swim('placing')).items;
    if (touch) {
      const undo = page.locator('.placement-undo');
      if (await undo.isVisible()) {
        await undo.tap();
        await page.waitForTimeout(500);
        await swim('step', 2);
        check(
          (await swim('placing')).items === count - 1,
          `${name}: Undo takes the last one back`,
        );
        await pause();
        await openBook();
        await press(await turnTo(`item-${all.items.at(-1)}:add`));
        await page.waitForFunction(
          () => document.querySelector('#overlay').hidden,
        );
        await swim('step', 3);
        await aim();
        await page.locator('.placement-place').tap();
        await landed();
      } else check(false, `${name}: Undo offered after placing`);
    } else {
      // Aim at a placed piece: G moves it, Z puts it back; X removes it, Z undoes that.
      const aimed = async () => {
        const items = (await swim('residents')).items;
        for (const item of items) {
          await page.evaluate((p) => {
            const a = window.__cozy,
              at = a.state.position,
              c = a.controls;
            c.yaw = c.targetYaw = -Math.atan2(p.x - at.x, -(p.z - at.z));
            c.pitch = c.targetPitch = Math.atan2(
              p.y + 0.15 - at.y,
              Math.hypot(p.x - at.x, p.z - at.z),
            );
          }, item.position);
          await swim('step', 2);
          if (/G move/.test((await swim('placing')).hint)) return item;
        }
      };
      const piece = await aimed();
      check(piece, `${name}: a placed piece can be picked out by looking`);
      await page.keyboard.press('g');
      await swim('step', 2);
      const moving = await swim('placing');
      await page.keyboard.press('z');
      await swim('step', 2);
      check(
        moving.preview && (await swim('placing')).items === count,
        `${name}: G picks it up, Z puts it back`,
        { moving: moving.preview },
      );
      await aimed();
      await page.keyboard.press('x');
      await swim('step', 2);
      const removed = (await swim('placing')).items;
      await page.keyboard.press('z');
      await swim('step', 2);
      check(
        removed === count - 1 && (await swim('placing')).items === count,
        `${name}: X removes it, Z brings it back`,
      );
    }
    await page.screenshot({ path: path.join(output, `${name}-placed.png`) });

    // Every fish and every little visitor.
    await pause();
    await openBook();
    const pages = async (visit) => {
      await press(page.locator('.tank-book .album-tab').first());
      await turned();
      for (;;) {
        await visit();
        if (await next.isDisabled()) break;
        await press(next);
        await turned();
      }
    };
    const animals = async (action) => {
      const keys = await page.evaluate(
        (action) =>
          [
            ...document.querySelectorAll(
              `.tank-book .album-page:not([aria-hidden]) [data-key$=":${action}"]:not(:disabled)`,
            ),
          ]
            .map((b) => b.dataset.key)
            .filter((k) => action === 'remove' || !k.startsWith('item-')),
        action,
      );
      for (const key of keys) {
        const b = page.locator(`${LIVE} [data-key="${key}"]`);
        // One of each fish; removing goes on until none is left.
        for (let i = 0; i < (action === 'remove' ? 12 : 1); i++) {
          if (await b.isDisabled()) break;
          await b.scrollIntoViewIfNeeded();
          await press(b);
          await page.waitForTimeout(30);
        }
      }
    };
    await pages(() => animals('add'));
    let there = await swim('residents');
    await press(
      page.getByRole('button', { name: 'Close the book', exact: true }),
    );
    await resume();
    const settled = (r) => {
      const short = {
        items: all.items.filter((k) => !r.items.some((i) => i.kind === k)),
        misfits: r.items.filter((i) => !i.fits).map((i) => i.kind),
        fish: all.fish.filter((f) => r.fish[f] !== 1 || r.swimming[f] !== 1),
        young: all.young.filter(
          (y) => !r.young.includes(y) || !r.present.includes(y),
        ),
        astray: r.astray,
        simple: r.simple,
        unseen: r.drawn ? [] : ['no decoration drawn'],
      };
      return Object.fromEntries(
        Object.entries(short).filter(([, l]) => l.length),
      );
    };
    there = await swim('residents');
    check(
      !Object.keys(settled(there)).length,
      `${name}: every decoration, fish and little visitor is in the tank`,
      {
        items: there.items.length,
        fish: Object.keys(there.swimming).length,
        young: there.present.length,
        ...settled(there),
      },
    );
    // A minute with all of them: nobody leaves the water or ends up in a rock.
    const astray = new Set();
    for (let i = 0; i < 12; i++) {
      await swim('step', 50);
      for (const a of (await swim('residents')).astray) astray.add(a);
    }
    check(
      !astray.size,
      `${name}: a minute on, everyone is where they belong`,
      [...astray].slice(0, 6),
    );
    await page.screenshot({ path: path.join(output, `${name}-full.png`) });

    await page.reload();
    await ready();
    await resume();
    const back = await swim('residents'),
      same = (r) =>
        JSON.stringify([
          r.items.map(({ kind, position, rotation }) => [
            kind,
            position,
            rotation,
          ]),
          Object.entries(r.fish).sort(),
          r.young,
        ]);
    check(
      same(back) === same(there) && !Object.keys(settled(back)).length,
      `${name}: the same tank after a reload`,
      settled(back),
    );

    await pause();
    await openBook();
    await pages(() => animals('remove'));
    await press(
      page.getByRole('button', { name: 'Close the book', exact: true }),
    );
    await resume();
    // Visitors fade as they leave.
    await swim('step', 80);
    const empty = await swim('residents');
    check(
      !empty.items.length &&
        !empty.young.length &&
        !empty.present.length &&
        !Object.values(empty.fish).some(Boolean) &&
        !Object.keys(empty.swimming).length,
      `${name}: the book takes everything out again`,
      {
        items: empty.items.length,
        fish: empty.fish,
        young: empty.young,
        present: empty.present,
      },
    );
    view.minutes = +((Date.now() - began) / 60000).toFixed(1);
    await context.close();
  }
  check(!report.errors.length, 'no errors', report.errors.slice(0, 5));
} catch (error) {
  report.failure = String(error?.stack || error);
  log(report.failure);
  process.exitCode = 1;
} finally {
  if (report.checks.some((c) => !c.ok)) process.exitCode = 1;
  fs.writeFileSync(
    path.join(output, 'report.json'),
    JSON.stringify(report, null, 2),
  );
  log(
    `${report.checks.filter((c) => c.ok).length}/${report.checks.length} checks`,
  );
  await browser.close();
}
