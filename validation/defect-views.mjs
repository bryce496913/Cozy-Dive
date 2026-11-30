/* Pass 027D (visual regression): fixed close views of the confirmed defect sites in the tank,
 * for before/after comparison against the same commit-independent viewpoints.
 *
 *   COZY_URL=http://127.0.0.1:5173 COZY_OUTPUT=/tmp/cozy027d-views node validation/defect-views.mjs
 *
 * Same harness as visual-tour.mjs (real input, the game's own tick, reduced motion).
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.COZY_PLAYWRIGHT || 'playwright');
const output = process.env.COZY_OUTPUT || '/tmp/cozy027d-views';
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.COZY_CHROMIUM || undefined,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
  ],
});
const report = { errors: [], edges: [], wildlife: {} };
try {
  const page = await browser.newPage({
    viewport: { width: 640, height: 400 },
    deviceScaleFactor: Number(process.env.COZY_DPR || 0.5),
  });
  page.setDefaultTimeout(300000);
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text());
  });
  await page.addInitScript(() =>
    localStorage.setItem(
      'cozy-diver.settings.v3',
      JSON.stringify({ reducedMotion: true }),
    ),
  );
  await page.route('**/src/main.ts*', async (route) => {
    const r = await route.fetch();
    await route.fulfill({
      response: r,
      body:
        (await r.text()) +
        '\nwindow.__cozy=app;cancelAnimationFrame(app.frame);',
    });
  });
  await page.goto(process.env.COZY_URL || 'http://127.0.0.1:5173');
  await page.waitForFunction(() => window.__cozy?.tankEditor);
  await page.evaluate(() =>
    Promise.all([window.__cozy.world.prepared, window.__cozy.office.prepared]),
  );
  await page.getByRole('button', { name: 'Dive In', exact: true }).click();
  await page.waitForFunction(
    () =>
      !!document.pointerLockElement &&
      document.querySelector('#overlay').hidden,
  );
  const step = (count = 1) =>
    page.evaluate(async (count) => {
      const a = window.__cozy;
      cancelAnimationFrame(a.frame);
      for (let i = 0; i < count; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        cancelAnimationFrame(a.frame);
        // Steps of 1/15 s: the same distance swum per second, half the frames to draw.
        a.__t = (a.__t ?? performance.now()) + 1000 / 15;
        a.tick(a.__t);
        cancelAnimationFrame(a.frame);
      }
      const p = a.state.position;
      return {
        world: a.waterWorld,
        x: p.x,
        y: p.y,
        z: p.z,
        speed: Math.hypot(
          a.state.velocity.x,
          a.state.velocity.y,
          a.state.velocity.z,
        ),
      };
    }, count);
  const state = () =>
    page.evaluate(() => {
      const a = window.__cozy;
      return {
        world: a.waterWorld,
        outerReady: !!a.outer?.isReady,
        reefReady: !!a.outer?.isReefReady,
        kelpReady: !!a.kelp?.isReady,
        caveReady: !!a.cave?.isReady,
        iceReady: !!a.ice?.isReady,
        wreckReady: !!a.wreck?.isReady,
        shade: a.wreck?.shade ?? 0,
      };
    });
  const until = async (test, max = 900) => {
    let s = await state();
    for (let i = 0; i < max && !test(s); i++) {
      await step(2);
      s = await state();
    }
    return s;
  };
  const place = (p, yaw, pitch = 0) =>
    page.evaluate(
      ([p, yaw, pitch]) => {
        const a = window.__cozy;
        Object.assign(a.state.position, p);
        a.state.velocity.x = a.state.velocity.y = a.state.velocity.z = 0;
        a.state.neutralDepth = p.y;
        a.controls.yaw = yaw;
        a.controls.pitch = pitch;
        a.controls.clear();
      },
      [p, yaw, pitch],
    );
  const swimThrough = async (world) => {
    await page.keyboard.down('w');
    let s = await state();
    for (let i = 0; i < 600 && s.world !== world; i++) {
      await step(1);
      s = await state();
    }
    await page.keyboard.up('w');
    assert.equal(s.world, world, `through the passage into ${world}`);
  };
  const log = (m) =>
    console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
  const shots = [
    // The West Massif's west end, where the crumpled, folded patch was (x -16..-13, z -9..-7).
    ['west-massif-low', { x: -10.5, y: 1.1, z: -3.5 }, 0.75, -0.12],
    ['west-massif-above', { x: -14.5, y: 3.2, z: -5 }, 0, -0.75],
    ['west-massif-behind', { x: -14.5, y: 2.2, z: -11.5 }, Math.PI, -0.35],
    ['west-massif-side', { x: -18.5, y: 1.4, z: -3.2 }, -0.45, -0.15],
    // Low-angle coral bases along both massifs.
    ['east-massif-low', { x: 7, y: 1, z: -4 }, -0.5, -0.1],
    ['terraces-low', { x: 0, y: 1, z: -2 }, 0, -0.08],
  ];
  for (const [name, at, yaw, pitch] of shots) {
    await place(at, yaw, pitch);
    await step(12);
    await page.screenshot({ path: path.join(output, `tank-${name}.png`) });
    log(name);
  }
} finally {
  await browser.close();
}
