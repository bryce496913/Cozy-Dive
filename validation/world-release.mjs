/* Beta playtest: load and release each world three times on the dev server and check that its
 * memory comes back (JS heap, renderer geometries and textures), and list geometries whose
 * `dispose` never fired. Chromium SwiftShader; not an iPhone measurement.
 *
 *   COZY_URL=http://127.0.0.1:5173/ node validation/world-release.mjs wreck kelp ice outer cave
 */
const { chromium } = await import(process.env.COZY_PLAYWRIGHT || 'playwright');
const b = await chromium.launch({
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--enable-precise-memory-info',
    '--js-flags=--expose-gc',
  ],
});
const page = await b.newPage({ viewport: { width: 480, height: 300 } });
page.setDefaultTimeout(1500000);
await page.route('**/src/main.ts*', async (r) => {
  const f = await r.fetch();
  await r.fulfill({
    response: f,
    body: (await f.text()) + '\nwindow.__cozy=app;',
  });
});
await page.goto(process.env.COZY_URL || 'http://127.0.0.1:5173/');
await page.waitForFunction(() => window.__cozy?.office);
await page.evaluate(() =>
  Promise.all([window.__cozy.world.prepared, window.__cozy.office.prepared]),
);
await page.evaluate(() => {
  cancelAnimationFrame(window.__cozy.frame);
  window.__cozy.tick = () => {};
});
const snap = (l) =>
  page.evaluate(async (l) => {
    window.gc();
    await new Promise((r) => setTimeout(r, 300));
    window.gc();
    const i = window.__cozy.world.renderer.info.memory;
    return `${l}: heap ${(performance.memory.usedJSHeapSize / 1e6).toFixed(0)}MB geometries ${i.geometries} textures ${i.textures}`;
  }, l);
console.log(await snap('tank only'));
const plan = {
  outer: ['manageOuter', 'aquarium', null],
  kelp: ['manageKelp', 'cave', 'CAVE_FRAME'],
  cave: ['manageCave', 'ice', 'ICE_FRAME'],
  ice: ['manageIce', 'outer', 'SECRET_OUTER_FRAME'],
  wreck: ['manageWreck', 'cave', 'CAVE_LINK_FRAME'],
};
for (const id of process.argv.length > 2
  ? process.argv.slice(2)
  : Object.keys(plan))
  for (let round = 1; round <= 3; round++) {
    await page.evaluate(
      async ([id, [fn, from, frame]]) => {
        const a = window.__cozy,
          cfg = await import('/src/config/passage.ts');
        a.mode = 'aquarium';
        a.waterWorld = from;
        if (frame) Object.assign(a.state.position, cfg[frame].origin);
        else
          Object.assign(a.state.position, {
            x: cfg.CREVICE.mouthX,
            y: cfg.CREVICE.centre.y,
            z: cfg.CREVICE.centre.z,
          });
        for (
          let i = 0;
          i < 100000 &&
          !(a[id]?.isReady && (id !== 'outer' || a.outer.isReefReady));
          i++
        ) {
          a[fn](0.016);
          await new Promise((r) => setTimeout(r, 5));
        }
        a.world.renderer.render(a[id].scene, a[id].camera);
      },
      [id, plan[id]],
    );
    console.log(await snap(`${id} round ${round} loaded`));
    const left = await page.evaluate((id) => {
      const w = window.__cozy[id],
        pending = new Map(),
        mats = new Map();
      w.scene.traverse((o) => {
        const g = o.geometry;
        if (g && !pending.has(g)) {
          pending.set(
            g,
            `${o.name}<${o.parent?.name}<${o.parent?.parent?.name}`,
          );
          g.addEventListener('dispose', () => pending.delete(g));
        }
        for (const m of [o.material].flat())
          if (m && !mats.has(m)) {
            mats.set(m, `${m.name || m.type}@${o.name}`);
            m.addEventListener('dispose', () => mats.delete(m));
          }
      });
      w.dispose();
      window.__cozy[id] = undefined;
      const names = {};
      for (const n of pending.values()) names[n] = (names[n] || 0) + 1;
      const mn = {};
      for (const n of mats.values()) mn[n] = (mn[n] || 0) + 1;
      return { geos: pending.size, names, mats: mats.size, mn };
    }, id);
    if (round === 1)
      console.log(
        id,
        'undisposed',
        left.geos,
        'geometries',
        left.mats,
        'materials',
        JSON.stringify(left.names).slice(0, 600),
      );
    console.log(await snap(`${id} round ${round} released`));
  }
await b.close();
