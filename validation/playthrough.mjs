/* The whole game from a first visit: nothing saved, in at the office door, down into the tank and
 * right round (tank → outer reef → kelp forest → shipwreck → sea cave → under the ice → the secret
 * way back to the reef → tank), finding everything in the field album on the way.
 *
 *   COZY_URL=http://127.0.0.1:5173 COZY_OUTPUT=/tmp/cozy-playthrough node validation/playthrough.mjs
 *
 * The swimmer is never placed anywhere: W is held on the real keyboard, a route is found with the
 * game's own collision, and every entry is recorded by the game's own sightings journal from
 * somewhere the swimmer has swum to. Rare visitors come by the game's own odds: the first visit to
 * each place is left as it falls, and for those that did not come the area is entered again on one
 * of its livelier visits, as often as it takes. Game time is stepped (100 ms a step), so nothing
 * here is a frame rate; the load times are this machine's.
 *
 * Afterwards the album is read page by page (every entry shown, no gaps), the game is reloaded and
 * read again, and the saves are written to storage.json for tank-sweep.mjs.
 * COZY_WORLDS=aquarium,outer,… looks for everything only in those places.
 */
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = await import(process.env.COZY_PLAYWRIGHT || 'playwright');
const output = process.env.COZY_OUTPUT || '/tmp/cozy-playthrough';
fs.mkdirSync(output, { recursive: true });
const base = process.env.COZY_URL || 'http://127.0.0.1:5173';
const only = process.env.COZY_WORLDS?.split(',');
/** Seconds of game time before leaving and coming back in, for whoever has not come. */
const VISIT = 420;
const report = { base, errors: [], checks: [], worlds: {}, found: [] };
const began = Date.now();
const log = (m) =>
  console.log(
    `[${String(Math.round((Date.now() - began) / 1000)).padStart(4)}s] ${m}`,
  );
const check = (ok, what, detail) => {
  report.checks.push({ ok: !!ok, what, ...(detail ? { detail } : {}) });
  log(
    `${ok ? 'PASS' : 'FAIL'} ${what}${detail ? ' ' + JSON.stringify(detail) : ''}`,
  );
};
const save = () =>
  fs.writeFileSync(
    path.join(output, 'report.json'),
    JSON.stringify(report, null, 2),
  );
const browser = await chromium.launch({
  executablePath: process.env.COZY_CHROMIUM || undefined,
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
  ],
});
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text());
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
    const t = Date.now();
    await page.waitForFunction(() => window.__cozy?.tankEditor);
    await page.evaluate(() =>
      Promise.all([
        window.__cozy.world.prepared,
        window.__cozy.office.prepared,
        window.__cozy.tankEditor.ready,
      ]),
    );
    await page.evaluate(async () => {
      window.__swim = (await import('/validation/playthrough-swim.js')).install(
        window.__cozy,
      );
    });
    return Date.now() - t;
  };
  const swim = (name, ...args) =>
    page.evaluate(([name, args]) => window.__swim[name](...args), [name, args]);
  const held = async (key, work) => {
    await page.keyboard.down(key);
    try {
      return await work();
    } finally {
      await page.keyboard.up(key);
    }
  };
  /** Along the planned way, then to a stop. */
  const follow = async (...args) => {
    const end = await held('w', async () => {
      const end = await swim('follow', ...args);
      if (end === 'stuck') await swim('wriggle');
      return end;
    });
    await held('s', () => swim('step', 4));
    return end;
  };
  const picture = async (name) => {
    await page
      .evaluate(() => {
        const a = window.__cozy;
        a.water().render?.(performance.now() / 1000, false, 0, true, {
          position: a.state.position,
          speed: 0,
        });
      })
      .catch(() => {});
    await page.screenshot({ path: path.join(output, `${name}.png`) });
  };

  // 1. A first visit.
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  report.startMs = await ready();
  const first = await page.evaluate(() => ({
    saved: Object.keys(localStorage),
    eyebrow: document.querySelector('#eyebrow').textContent.trim(),
    seen: window.__cozy.sightings.length,
    items: window.__cozy.tankEditor.model.items.length,
  }));
  check(
    first.seen === 0 &&
      first.items === 0 &&
      !/WELCOME BACK/.test(first.eyebrow),
    'starts as a first visit, with nothing saved',
    { ...first, startMs: report.startMs },
  );
  await page
    .getByRole('button', { name: 'Enter the Office', exact: true })
    .click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await swim('step', 3);
  check((await swim('status')).mode === 'office', 'in at the office door');
  await held('w', () => swim('head', { x: 0.2, z: 0.7 }, { near: 0.15 }));
  await page.evaluate(() => {
    const c = window.__cozy.controls;
    c.yaw = c.targetYaw = -Math.PI / 2 + 0.15;
    c.pitch = c.targetPitch = -0.15;
  });
  await swim('step', 3);
  check(
    /Dive in/i.test(await page.locator('#dive-prompt').innerText()),
    'walked to the tank: the dive is offered',
  );
  await page.keyboard.press('e');
  let s = await swim('step', 10);
  for (let i = 0; i < 20 && (s.diving || s.mode !== 'aquarium'); i++)
    s = await swim('step', 5);
  check(s.mode === 'aquarium' && !s.diving, 'dived into the tank');

  /** Swim to `id` and look at it. */
  const find = async (id) => {
    for (let attempt = 0; attempt < 6; attempt++) {
      const plan = await swim('plan', id);
      if (!plan) return 'no way';
      await follow();
      let r = await swim('look', id);
      if (r === 'away') r = await held('w', () => swim('chase', id));
      if (r === 'seen' || r === 'gone') return r;
    }
    return 'kept away';
  };
  const explore = async (world) => {
    const w = (report.worlds[world] = { visits: 1, troubles: {} }),
      t = Date.now(),
      rest = new Map();
    w.expected = (await swim('missing')).length;
    w.map = await swim('survey');
    log(`  ${world}: ${JSON.stringify(w.map)}`);
    let idle = 0,
      entered = (await swim('status')).seconds;
    for (;;) {
      const missing = new Set(await swim('missing')),
        pending = await swim('pending'),
        clock = (await swim('status')).seconds,
        now = pending.filter((id) => (rest.get(id) ?? 0) <= clock);
      if (!missing.size && !pending.some((id) => !w.troubles[id])) break;
      if (!missing.size && idle > 3) break;
      if (now.length) {
        const id = now.find((i) => missing.has(i)) ?? now[0],
          r = await find(id);
        if (r === 'seen') {
          idle = 0;
          delete w.troubles[id];
          report.found.push({ id, world, visit: w.visits });
          log(`  ${world}: ${id} (${(await swim('status')).seen})`);
          save();
        } else {
          w.troubles[id] =
            `${r} ×${parseInt(w.troubles[id]?.split('×')[1] ?? 0, 10) + 1}`;
          // Those gone by are looked for again soon; what cannot be reached, later.
          rest.set(id, clock + (r === 'no way' ? 20 : 4));
        }
        continue;
      }
      // Nothing to look at just now: swim about, as anyone would, until something comes.
      idle++;
      const hoped = [...missing].filter((id) => (rest.get(id) ?? 0) <= clock);
      if (await swim('roam')) await follow(hoped);
      else await swim('step', 40);
      const { seconds, world: water } = await swim('status');
      if (water !== world) {
        check(false, `${world}: stayed to look round`, { water });
        break;
      }
      if (seconds - entered > VISIT) {
        entered = seconds;
        w.visits++;
        log(
          `  ${world}: visit ${w.visits}, still to meet ${[...missing].join(', ')}`,
        );
        await swim('lively');
      }
      if (w.visits > 40) break;
    }
    w.minutes = +((Date.now() - t) / 60000).toFixed(1);
    w.left = await swim('missing');
    w.pending = await swim('pending');
    check(!w.left.length, `${world}: every entry on its page found`, {
      found: w.expected - w.left.length,
      visits: w.visits,
      ...(w.left.length ? { left: w.left } : {}),
      troubles: w.troubles,
    });
    await picture(world);
  };
  const go = async (to) => {
    const from = (await swim('status')).world,
      frame = await page.evaluate(
        (k) => window.__swim.frames[k],
        `${from}>${to}`,
      ),
      near = (k) => ({
        x: frame.at.x + frame.dir.x * k,
        y: frame.at.y + frame.dir.y * k,
        z: frame.at.z + frame.dir.z * k,
      });
    let way;
    const ends = [];
    for (let i = 0; i < 8 && !way; i++) {
      for (const back of [1, 2, 3, 4.5])
        if ((way = await swim('planTo', near(-back), 0.8))) break;
      if (way) {
        const end = await follow();
        ends.push(end);
        if (end === 'stuck') way = undefined;
      }
    }
    const now = await swim('stuck'),
      off = Math.hypot(...['x', 'y', 'z'].map((k) => now.at[k] - frame.at[k])),
      open = !!way && off < 7;
    check(open, `${from} → ${to}: the way to the passage is open`, {
      metresAway: +off.toFixed(1),
      ends,
      ...(open ? {} : now),
    });
    const t = Date.now();
    while (!(await swim('ready', to)) && Date.now() - t < 120000)
      await swim('step', 4);
    const wait = Date.now() - t;
    const through = await held('w', () =>
      swim('head', near(8), { until: to, max: 300 }),
    );
    s = await swim('step', 5);
    check(through && s.world === to, `${from} → ${to}`, {
      loadMs: s.loads[to],
      waitedMs: wait,
    });
    // The reef dresses itself while the swimmer is in the tunnel.
    while (!(await swim('ready', to)) && Date.now() - t < 200000)
      await swim('step', 4);
    (report.loads ??= {})[to] = (await swim('status')).loads[to];
  };
  for (const [world, next] of [
    ['aquarium', 'outer'],
    ['outer', 'kelp'],
    ['kelp', 'wreck'],
    ['wreck', 'cave'],
    ['cave', 'ice'],
    ['ice', 'outer'],
  ]) {
    if (!only || only.includes(world)) await explore(world);
    await go(next);
  }
  await go('aquarium');
  const status = await swim('status'),
    all = await swim('everything'),
    known = await page.evaluate(() => window.__cozy.sightings.map((s) => s.id)),
    left = all.filter((id) => !known.includes(id));
  report.left = left;
  check(status.world === 'aquarium', 'home again, right round');
  if (!only)
    check(!left.length, 'every album entry found', {
      entries: all.length,
      left,
    });

  // 2. The field album, page by page.
  const read = async () => {
    await page.locator('#seen-toggle').click();
    await page.waitForSelector('.album:visible');
    const pages = { names: [], gaps: 0 };
    const turned = (before) =>
      page.waitForFunction((before) => {
        const spread = document.querySelector('.album-backdrop .album-spread'),
          turning = document
            .getAnimations()
            .some((a) => spread.parentElement.contains(a.effect?.target));
        return !turning && spread.textContent !== before;
      }, before);
    // From the contents page (the album opens where it was left).
    await page.locator('.album-backdrop .album-tab').first().click();
    await turned();
    for (;;) {
      const p = await page.evaluate(() => ({
        text: document.querySelector('.album-backdrop .album-spread')
          .textContent,
        names: [
          ...document.querySelectorAll(
            '.album-backdrop .album-page:not([aria-hidden]) .album-card:not(.album-card-mystery) .album-card-name',
          ),
        ].map((e) => e.textContent),
        gaps: document.querySelectorAll(
          '.album-backdrop .album-page:not([aria-hidden]) .album-card-mystery',
        ).length,
        tabs: [
          ...document.querySelectorAll(
            '.album-backdrop:not([hidden]) .album-tab',
          ),
        ].map((e) => e.textContent),
        last: document.querySelector(
          '.album-backdrop:not([hidden]) .album-next',
        ).disabled,
      }));
      pages.names.push(...p.names);
      pages.gaps += p.gaps;
      pages.tabs = p.tabs;
      if (p.last) break;
      await page.locator('.album-backdrop:not([hidden]) .album-next').click();
      await turned(p.text);
    }
    await page.locator('.album-backdrop:not([hidden]) .album-close').click();
    return pages;
  };
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.pointerLockElement);
  await swim('step', 2);
  const album = await read();
  report.album = album;
  const total = await page.evaluate(
    async () => (await import('/src/collection/registry.ts')).COLLECTION.length,
  );
  if (!only)
    check(
      new Set(album.names).size === total && !album.gaps,
      'the field album is complete: every card named, no gaps',
      {
        // An animal of several waters has a card on the page of each.
        entries: new Set(album.names).size,
        of: total,
        cards: album.names.length,
        gaps: album.gaps,
        tabs: album.tabs,
      },
    );
  const storage = await page.evaluate(() =>
    Object.fromEntries(Object.entries(localStorage)),
  );
  fs.writeFileSync(
    path.join(output, 'storage.json'),
    JSON.stringify(storage, null, 1),
  );

  // 3. And after closing the game.
  await page.reload();
  report.returnMs = await ready();
  const back = await page.evaluate(() => ({
    eyebrow: document.querySelector('#eyebrow').textContent.trim(),
    seen: window.__cozy.sightings.length,
  }));
  const again = await read();
  check(
    /WELCOME BACK/.test(back.eyebrow) &&
      back.seen === known.length &&
      again.names.length === album.names.length &&
      again.gaps === album.gaps,
    'welcomed back, with the album as it was left',
    { ...back, cards: again.names.length },
  );
  check(!report.errors.length, 'no errors', report.errors.slice(0, 5));
} catch (error) {
  report.failure = String(error?.stack || error);
  log(report.failure);
  process.exitCode = 1;
} finally {
  if (report.checks.some((c) => !c.ok)) process.exitCode = 1;
  report.minutes = +((Date.now() - began) / 60000).toFixed(1);
  save();
  log(
    `${report.checks.filter((c) => c.ok).length}/${report.checks.length} checks, ${report.found.length} sightings`,
  );
  await browser.close();
}
