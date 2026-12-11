/* Touch pass: the touch scheme with emulated touch in Chromium (not iOS Safari).
 *
 *   COZY_URL=http://127.0.0.1:4173 COZY_DEVICE='iPhone 17 landscape' COZY_OUTPUT=/tmp/cozy-touch \
 *     node validation/touch-controls.mjs
 *
 * Emulates a phone or tablet (touch, coarse pointer, no mouse) and drives the real page with
 * Chrome DevTools touch events: the start screen shows touch onboarding (no mouse notice), Enter
 * the Office and Dive In engage the touch controls, the thumb pad walks and swims, dragging looks,
 * the depth buttons rise and sink, the pause button, a hidden tab, window blur and Escape all pause
 * with held input dropped, and every on-screen control is at least 44 px.
 *
 * Against the dev server (where `src/main.ts` can expose the app), it also swims with the thumb pad
 * through the tank's crevice into the outer waters and through the cleft into the kelp forest,
 * stepping the loop by hand at 30 Hz as the other route scripts do. Against a production preview
 * that part is skipped (the bundle exposes nothing) and the report says so.
 */
import fs from 'node:fs';
import path from 'node:path';
const { chromium, devices } = await import(
  process.env.COZY_PLAYWRIGHT || 'playwright'
);
const output = process.env.COZY_OUTPUT || '/tmp/cozy-touch';
// Phones are played sideways (a portrait phone sees the rotate screen), so the default is landscape.
const deviceName = process.env.COZY_DEVICE || 'iPhone 17 landscape';
fs.mkdirSync(output, { recursive: true });
const base = process.env.COZY_URL || 'http://127.0.0.1:4173';
const report = { base, device: deviceName, checks: [], errors: [] };
const check = (ok, name, detail) => {
  report.checks.push({ ok: !!ok, name, ...(detail ? { detail } : {}) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
};
const browser = await chromium.launch({
  executablePath: process.env.COZY_CHROMIUM || undefined,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
  ],
});
try {
  const context = await browser.newContext({ ...devices[deviceName] });
  const page = await context.newPage();
  page.setDefaultTimeout(240000);
  let exposed = false;
  await page.route('**/src/main.ts*', async (route) => {
    const r = await route.fetch();
    exposed = true;
    await route.fulfill({
      response: r,
      body: (await r.text()) + '\nwindow.__cozy=app;',
    });
  });
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text());
  });
  const cdp = await context.newCDPSession(page);
  /** Touch points, by id, currently down. */
  const down = new Map();
  const send = (type) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [...down.entries()].map(([id, p]) => ({
        id,
        x: p.x,
        y: p.y,
        radiusX: 6,
        radiusY: 6,
        force: 1,
      })),
    });
  const touch = {
    async start(id, x, y) {
      down.set(id, { x, y });
      await send('touchStart');
    },
    async move(id, x, y, steps = 6) {
      const from = down.get(id);
      for (let i = 1; i <= steps; i++) {
        down.set(id, {
          x: from.x + ((x - from.x) * i) / steps,
          y: from.y + ((y - from.y) * i) / steps,
        });
        await send('touchMove');
      }
    },
    async end(id) {
      down.delete(id);
      // touchEnd lists the points still down.
      await send('touchEnd');
    },
    async tap(x, y) {
      await this.start(99, x, y);
      await this.end(99);
    },
  };
  const centre = async (selector) => {
    const b = await page.locator(selector).first().boundingBox();
    return {
      x: b.x + b.width / 2,
      y: b.y + b.height / 2,
      w: b.width,
      h: b.height,
    };
  };
  const tapOn = async (selector) => {
    const c = await centre(selector);
    await touch.tap(c.x, c.y);
  };
  const state = () =>
    page.evaluate(() => ({
      paused: !document.querySelector('#overlay').hidden,
      touchShown: !document.querySelector('.touch-controls')?.hidden,
      depth: parseFloat(
        document.querySelector('#depth').textContent.replace(/[^\d.-]/g, ''),
      ),
      prompt: document.querySelector('#dive-prompt').hidden
        ? null
        : document.querySelector('#dive-prompt').textContent,
    }));
  const wait = (ms) => page.waitForTimeout(ms);
  const view = page.viewportSize();
  const shot = (name) =>
    page.screenshot({ path: path.join(output, `${name}.png`) });

  await page.goto(base);
  await page.evaluate(() => {
    localStorage.removeItem('cozy-diver.journal.v1');
    localStorage.removeItem('cozy-diver.dived.v1');
  });
  await page.reload();
  await page.waitForSelector('#office:not([disabled])');
  const caps = await page.evaluate(() => ({
    coarse: matchMedia('(any-pointer: coarse)').matches,
    fine: matchMedia('(any-pointer: fine)').matches,
  }));
  check(caps.coarse && !caps.fine, 'the emulated device is touch-only', caps);
  const start = await page.evaluate(() => ({
    note: !document.querySelector('#touch-note').hidden,
    noteText: document.querySelector('#touch-note').textContent,
    status: document.querySelector('#status')?.textContent ?? '',
  }));
  check(start.note, 'the start screen shows touch onboarding', start.noteText);
  check(!/mouse or trackpad/.test(start.status), 'no "needs a mouse" notice');
  await shot('1-start');

  // Into the office with a tap.
  await tapOn('#office');
  await page.waitForFunction(() => document.querySelector('#overlay').hidden);
  await wait(400);
  let s = await state();
  check(
    !s.paused && s.touchShown,
    'Enter the Office engages the touch controls',
  );
  // Control sizes on touch (header and on-screen).
  const sizes = await page.evaluate(() =>
    ['.touch-pause', '.audio-toggle'].map((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { sel, w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
  check(
    sizes.every((b) => b.w >= 44 && b.h >= 44),
    'on-screen and header controls are at least 44 px',
    sizes,
  );
  // Depth comes only from swimming where you look: no rise or sink buttons.
  const buttons = await page.evaluate(() =>
    [...document.querySelectorAll('.touch-controls button')].map((b) =>
      b.getAttribute('aria-label'),
    ),
  );
  check(
    buttons.length === 1 && buttons[0] === 'Pause',
    'the only on-screen button is Pause (no rise or sink)',
    buttons,
  );
  await shot('2-office');

  // Walk with the thumb pad (dev only: position is not observable in the bundle).
  const app = exposed && (await page.evaluate(() => !!window.__cozy));
  report.exposed = app;
  const pad = { x: view.width * 0.18, y: view.height * 0.7 };
  if (app) {
    const before = await page.evaluate(() => ({
      ...window.__cozy.walk.position,
    }));
    await touch.start(1, pad.x, pad.y);
    await touch.move(1, pad.x, pad.y - 60);
    await wait(1200);
    await touch.end(1);
    const after = await page.evaluate(() => ({
      ...window.__cozy.walk.position,
    }));
    check(
      Math.hypot(after.x - before.x, after.z - before.z) > 0.2,
      'the thumb pad walks in the office',
      { before, after },
    );
  }
  // Drag to look.
  const look = { x: view.width * 0.7, y: view.height * 0.45 };
  const yaw0 = app ? await page.evaluate(() => window.__cozy.controls.yaw) : 0;
  await touch.start(2, look.x, look.y);
  await touch.move(2, look.x - 80, look.y);
  await touch.end(2);
  await wait(300);
  if (app) {
    const yaw1 = await page.evaluate(() => window.__cozy.controls.yaw);
    check(yaw1 > yaw0 + 0.2, 'dragging left turns left', { yaw0, yaw1 });
  }
  if (app) {
    // Report finding 9: a gesture already in progress must survive the app's clear() (it runs at
    // the end of every dive, switch and passage) instead of being ignored until lifted.
    const input = () =>
      page.evaluate(() => ({ ...window.__cozy.controls.input }));
    await touch.start(1, pad.x, pad.y);
    await touch.move(1, pad.x, pad.y - 60);
    await page.evaluate(() => window.__cozy.controls.clear());
    // (a move already in flight may land just after the clear)
    const cleared = await input();
    await touch.move(1, pad.x, pad.y - 120);
    const kept = await input();
    await touch.end(1);
    check(
      cleared.forward < 0.15 && kept.forward > 0.5,
      'a thumb held through a transition keeps working without lifting',
      { cleared, kept },
    );
    // (A finger already resting on the start screen when play starts is not checked: the start
    // screen can scroll, so the browser takes that touch as a pan and cancels it. See
    // docs/TOUCH_CONTROLS.md, Known limits.)
  }
  // Pause and resume into the water.
  await tapOn('.touch-pause');
  await page.waitForFunction(() => !document.querySelector('#overlay').hidden);
  s = await state();
  check(
    s.paused && !s.touchShown,
    'the pause button pauses and hides the controls',
  );
  await shot('3-paused');
  await tapOn('#enter');
  await page.waitForFunction(() => document.querySelector('#overlay').hidden);
  await wait(4000); // the switch fade
  s = await state();
  check(
    !s.paused && s.touchShown,
    'Dive In from the pause screen engages again',
  );

  // Depth by swimming where you look. The swim glides on after release (calm momentum, and slow
  // software-rendered frames stretch it), so each reading waits until the depth readout settles.
  const settle = async () => {
    let last = (await state()).depth,
      still = 0;
    for (let i = 0; i < 60 && still < 3; i++) {
      await wait(1000);
      const now = (await state()).depth;
      still = Math.abs(now - last) < 0.05 ? still + 1 : 0;
      last = now;
    }
    return last;
  };
  const d0 = await settle();
  // Look up and swim: depth falls.
  await touch.start(2, look.x, look.y);
  await touch.move(2, look.x, look.y - 120);
  await touch.end(2);
  await touch.start(1, pad.x, pad.y);
  await touch.move(1, pad.x, pad.y - 60);
  await wait(3000);
  await touch.end(1);
  const d1 = await settle();
  check(d1 < d0 - 0.2, 'looking up and swimming rises', { d0, d1 });
  // Look down and swim: depth grows (the thumb stays down for the hidden-tab check below).
  await touch.start(2, look.x, look.y);
  await touch.move(2, look.x, look.y + 240);
  await touch.end(2);
  await touch.start(1, pad.x, pad.y);
  await touch.move(1, pad.x, pad.y - 60);
  await wait(4500);
  const swimming = {
    ...(await state()),
    ...(app
      ? await page.evaluate(() => ({
          pitch: window.__cozy.controls.pitch,
          input: { ...window.__cozy.controls.input },
        }))
      : {}),
  };
  await shot('4-swimming');
  // Hidden tab while a finger is down: pause and drop the held thumb.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await touch.end(1);
  check(swimming.depth > d1 + 0.2, 'looking down and swimming sinks', {
    d1,
    ...swimming,
  });
  s = await state();
  check(s.paused && !s.touchShown, 'a hidden tab pauses');
  if (app) {
    const held = await page.evaluate(() => ({
      ...window.__cozy.controls.input,
    }));
    check(!held.forward && !held.right, 'a hidden tab clears held input', held);
  }
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await tapOn('#enter');
  await page.waitForFunction(() => document.querySelector('#overlay').hidden);
  // Blur (another app in front) and Escape (a hardware keyboard) also pause.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  s = await state();
  check(s.paused, 'losing focus pauses');
  await tapOn('#enter');
  await page.waitForFunction(() => document.querySelector('#overlay').hidden);
  await page.keyboard.press('Escape');
  s = await state();
  check(s.paused, 'Escape pauses');
  await tapOn('#enter');
  await page.waitForFunction(() => document.querySelector('#overlay').hidden);

  // Phone pass: turning a phone upright pauses and covers the game; turning back uncovers it.
  const rotateShown = () =>
    page.evaluate(() => !document.querySelector('.rotate-prompt').hidden);
  const phone = Math.min(view.width, view.height) < 500;
  check(!(await rotateShown()), 'no rotate screen in landscape or on a tablet');
  if (phone && view.width > view.height) {
    // Entering on a phone asks for full screen locked to landscape (Android). Chromium grants the
    // full screen here; the orientation lock is not observable in emulation.
    const fullscreen = await page.evaluate(() => !!document.fullscreenElement);
    report.fullscreenOnEnter = fullscreen;
    check(fullscreen, 'entering on a phone goes full screen (Android path)');
    // A full-screen window cannot be resized to simulate turning the phone: leave it first.
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !document.fullscreenElement);
    await page.setViewportSize({ width: view.height, height: view.width });
    await page.waitForFunction(
      () => !document.querySelector('.rotate-prompt').hidden,
    );
    s = await state();
    check(
      s.paused && !s.touchShown,
      'turning the phone upright pauses and asks to turn it back',
    );
    await page.setViewportSize(view);
    await page.waitForFunction(
      () => document.querySelector('.rotate-prompt').hidden,
    );
    s = await state();
    check(s.paused, 'turning it back shows the pause screen, ready to resume');
    await tapOn('#enter');
    await page.waitForFunction(() => document.querySelector('#overlay').hidden);
    const fit = await page.evaluate(() => ({
      app: document.querySelector('#app').getBoundingClientRect().height,
      vh: innerHeight,
    }));
    check(
      Math.abs(fit.app - fit.vh) < 1,
      'the game fills the landscape height exactly',
      fit,
    );
  }

  if (!app) {
    report.route = 'skipped: the production bundle exposes no app handle';
  } else {
    // Through the crevice and the cleft with the thumb pad held, stepping the loop by hand.
    const step = (count = 1) =>
      page.evaluate(async (count) => {
        const a = window.__cozy;
        for (let i = 0; i < count; i++) {
          cancelAnimationFrame(a.frame);
          await new Promise((r) => requestAnimationFrame(r));
          cancelAnimationFrame(a.frame);
          a.__t = (a.__t ?? performance.now()) + 1000 / 30;
          a.tick(a.__t);
          cancelAnimationFrame(a.frame);
        }
        const p = a.state.position;
        return {
          world: a.waterWorld,
          x: p.x,
          y: p.y,
          z: p.z,
          outerReady: !!a.outer?.isReady,
          reefReady: !!a.outer?.isReefReady,
          kelpReady: !!a.kelp?.isReady,
        };
      }, count);
    const place = (p, yaw) =>
      page.evaluate(
        ([p, yaw]) => {
          const a = window.__cozy;
          Object.assign(a.state.position, p);
          a.state.velocity.x = a.state.velocity.y = a.state.velocity.z = 0;
          a.state.neutralDepth = p.y;
          a.controls.yaw = yaw;
          a.controls.pitch = 0;
          a.controls.clear();
        },
        [p, yaw],
      );
    await place({ x: 6.4, y: 1.6, z: -12.1 }, Math.PI / 2);
    let r = await step(1);
    for (let i = 0; i < 600 && !r.outerReady; i++) r = await step(1);
    await touch.start(1, pad.x, pad.y);
    await touch.move(1, pad.x, pad.y - 60);
    for (let i = 0; i < 400 && r.world !== 'outer'; i++) r = await step(1);
    await touch.end(1);
    check(
      r.world === 'outer',
      'the thumb pad swims through the crevice to the outer waters',
    );
    await shot('5-outer');
    for (let i = 0; i < 900 && !r.reefReady; i++) r = await step(2);
    await place({ x: -17.6, y: 1.3, z: -32 }, -Math.PI / 2);
    r = await step(2);
    for (let i = 0; i < 900 && !r.kelpReady; i++) r = await step(2);
    await touch.start(1, pad.x, pad.y);
    await touch.move(1, pad.x, pad.y - 60);
    for (let i = 0; i < 400 && r.world !== 'kelp'; i++) r = await step(1);
    for (let i = 0; i < 300 && r.z > -12; i++) r = await step(1);
    await touch.end(1);
    check(
      r.world === 'kelp',
      'the thumb pad swims through the cleft into the kelp forest',
      {
        x: r.x,
        y: r.y,
        z: r.z,
      },
    );
    await shot('6-kelp');
  }
  check(report.errors.length === 0, 'no page errors', report.errors);
} catch (error) {
  report.failure = String(error?.stack ?? error);
  console.error(error);
} finally {
  await browser.close();
  fs.writeFileSync(
    path.join(output, 'report.json'),
    JSON.stringify(report, null, 2),
  );
  const failed = report.checks.filter((c) => !c.ok).length;
  console.log(
    `${report.checks.length - failed}/${report.checks.length} checks passed` +
      (report.failure ? ' (stopped early)' : ''),
  );
  process.exitCode = failed || report.failure ? 1 : 0;
}
