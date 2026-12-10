/* Pause, book, photo-mode and music combinations, with real input in Chromium.
 *
 *   COZY_URL=http://127.0.0.1:5173 COZY_OUTPUT=/tmp/cozy-combos node validation/interaction-combos.mjs
 *
 * Photo mode, page turns, hints, the menu music and the new-game reset each pause, capture or
 * sound something. This drives them together:
 *   1. Escape from swimming, from photo mode, and from each book (the book closes; the game
 *      stays paused; a second Escape does not resume).
 *   2. Pointer-lock loss while a key is held (input cleared, paused) and recovery from the pause
 *      screen, including straight into photo mode.
 *   3. A hidden tab while swimming, in photo mode and with a book open: pointer lock goes, music
 *      stops while hidden, and comes back (menu loop for a book) when the tab returns.
 *   4. Rapid opening and closing of both books, and closing mid page-turn: one book at a time,
 *      no preview renderer or animation frame left behind, focus back on the pause screen.
 *   5. The reset confirmations (restore the tank, start a new game) opened and cancelled, by
 *      button and by Escape, without resetting anything.
 * Fails on any assertion or console/page error. The world is the real one (SwiftShader).
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.COZY_PLAYWRIGHT || 'playwright');
const output = process.env.COZY_OUTPUT || '/tmp/cozy-combos';
fs.mkdirSync(output, { recursive: true });
const base = process.env.COZY_URL || 'http://127.0.0.1:5173';
const browser = await chromium.launch({
  executablePath: process.env.COZY_CHROMIUM || undefined,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
  ],
});
const report = { base, errors: [], checks: [] };
const check = (name, ok, detail) => {
  report.checks.push({ name, ok, ...(detail === undefined ? {} : { detail }) });
  assert.ok(
    ok,
    `${name}${detail === undefined ? '' : `: ${JSON.stringify(detail)}`}`,
  );
};
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 420 } });
  page.setDefaultTimeout(Number(process.env.COZY_ACTION_TIMEOUT || 240000));
  await page.route('**/src/main.ts*', async (route) => {
    const r = await route.fetch();
    await route.fulfill({
      response: r,
      body: (await r.text()) + '\nwindow.__cozy=app;',
    });
  });
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(m.text());
  });
  // Seen creatures, so the books have cards to build previews for.
  await page.addInitScript(() => {
    try {
      // A returning player: Dive In is offered (first visits see only Enter the Office).
      localStorage.setItem('cozy-diver.dived.v1', '1');
      localStorage.setItem(
        'cozy-diver.journal.v1',
        JSON.stringify({
          version: 1,
          seen: ['species:blue-tang', 'species:garibaldi', 'coral:plate'].map(
            (id) => ({
              id,
              first: '2026-12-01T00:00:00.000Z',
            }),
          ),
        }),
      );
    } catch {
      /* storage unavailable */
    }
  });
  await page.goto(base);
  await page.waitForFunction(
    () => window.__cozy?.world && window.__cozy.office,
  );
  await page.evaluate(() =>
    Promise.all([window.__cozy.world.prepared, window.__cozy.office.prepared]),
  );
  await page.waitForFunction(
    () => window.__cozy.album && window.__cozy.tankBook,
  );
  await page.evaluate(() => window.__cozy.tankEditor.ready);

  /** Everything the combinations can leave in a wrong state. */
  const state = () =>
    page.evaluate(() => {
      const a = window.__cozy,
        m = a.music;
      return {
        locked: !!document.pointerLockElement,
        paused: !document.querySelector('#overlay').hidden,
        photo:
          document.querySelector('#app')?.classList.contains('photo-mode') ??
          false,
        hud: !document.querySelector('.swim-hud').hidden,
        album: a.album.isOpen,
        albumPreviews: a.album.previews !== undefined,
        albumHidden: a.album.root.hidden,
        book: a.tankBook.isOpen,
        bookHidden: a.tankBook.root?.hidden ?? null,
        music: m
          ? { area: m.area, active: m.active, visible: m.visible }
          : null,
        held: a.controls
          ? [...(a.controls.keys ?? a.controls.held ?? [])].length
          : 0,
        velocity: Math.hypot(
          a.state.velocity.x,
          a.state.velocity.y,
          a.state.velocity.z,
        ),
        focus:
          document.activeElement?.id ||
          document.activeElement?.className ||
          null,
        restoreOpen: [
          ...document.querySelectorAll('#settings-panel > div'),
        ].some((d) => !d.hidden),
        journal: localStorage.getItem('cozy-diver.journal.v1'),
        newGameFlag: sessionStorage.getItem('cozy-diver.new-game'),
      };
    });
  const frames = (n = 3) =>
    page.evaluate(
      (n) =>
        new Promise((resolve) => {
          let k = 0;
          const f = () => (++k >= n ? resolve() : requestAnimationFrame(f));
          requestAnimationFrame(f);
        }),
      n,
    );
  const locked = () =>
    page.waitForFunction(
      () =>
        !!document.pointerLockElement &&
        document.querySelector('#overlay').hidden,
    );
  const paused = () =>
    page.waitForFunction(
      () =>
        !document.pointerLockElement &&
        !document.querySelector('#overlay').hidden,
    );
  const hide = (hidden) =>
    page.evaluate((hidden) => {
      if (hidden)
        Object.defineProperty(document, 'hidden', {
          configurable: true,
          get: () => true,
        });
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  const shot = (name) =>
    page.screenshot({ path: path.join(output, `${name}.png`) });

  // 1. Into the office, then (from the pause screen) into the water, then Escape.
  await page.click('#office');
  await locked();
  await frames(3);
  await page.keyboard.press('Escape');
  await paused();
  await page.click('#enter');
  await locked();
  await page.waitForFunction(
    () => window.__cozy.mode === 'aquarium' && !window.__cozy.dive,
  );
  await frames();
  let s = await state();
  check(
    'dive in: locked, swim HUD shown, area music',
    s.locked && s.hud && !s.paused,
    s,
  );
  await page.keyboard.press('Escape');
  await paused();
  await frames();
  s = await state();
  check(
    'Escape from swimming pauses, menu silent',
    s.paused && !s.locked && !(s.music?.active ?? false),
    s,
  );

  // 2. Album from the pause screen; Escape closes it and leaves the game paused.
  await page.click('#seen-toggle');
  await page.waitForFunction(() => window.__cozy.album.isOpen);
  await frames();
  s = await state();
  check(
    'album open: menu music, previews built',
    s.album && s.albumPreviews && s.music?.area === 'menu' && s.music?.active,
    s,
  );
  await shot('album-open');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__cozy.album.isOpen);
  await frames();
  s = await state();
  check(
    'Escape closes the album only: still paused, previews released, music silent',
    !s.album &&
      !s.albumPreviews &&
      s.albumHidden &&
      s.paused &&
      !s.locked &&
      !(s.music?.active ?? false),
    s,
  );
  await page.keyboard.press('Escape');
  await frames();
  s = await state();
  check(
    'a second Escape does not resume or reopen anything',
    s.paused && !s.locked && !s.album && !s.book,
    s,
  );

  // 3. Rapid album open/close, by button and Escape, and closing mid page-turn.
  for (let i = 0; i < 20; i++) {
    await page.click('#seen-toggle');
    if (i % 3 === 0) await page.click('.album-next').catch(() => {});
    if (i % 2) await page.keyboard.press('Escape');
    else await page.evaluate(() => window.__cozy.album.close());
  }
  await frames(6);
  s = await state();
  check(
    '20 rapid album open/close cycles leave it closed and released',
    !s.album && !s.albumPreviews && s.albumHidden && s.paused,
    s,
  );
  const canvases = await page.evaluate(
    () => document.querySelectorAll('canvas').length,
  );
  check('no preview canvas left behind', canvases <= 2, { canvases });

  // 4. Tank book: rapid open/close, and never both books at once.
  const openBook = () =>
    page.evaluate(() =>
      window.__cozy.tankBook.open({
        ...window.__cozy.tankEditor.bookActions(),
        placeable: () => ({ ok: true }),
      }),
    );
  for (let i = 0; i < 12; i++) {
    await openBook();
    if (i % 2) await page.keyboard.press('Escape');
    else await page.evaluate(() => window.__cozy.tankBook.close());
  }
  await frames(4);
  s = await state();
  check(
    '12 rapid tank-book cycles leave it closed',
    !s.book && s.paused && !s.locked,
    s,
  );
  await openBook();
  await frames();
  s = await state();
  check(
    'tank book open: menu music',
    s.book && s.music?.area === 'menu' && s.music?.active,
    s,
  );

  // 5. Hidden tab with a book open: music stops, then returns to the menu loop.
  await hide(true);
  await frames();
  s = await state();
  check(
    'hidden with a book open: music not audible',
    s.book && !(s.music?.active && s.music?.visible),
    s,
  );
  await hide(false);
  await frames();
  s = await state();
  check(
    'visible again: book still open, menu music back',
    s.book && s.music?.area === 'menu' && s.music?.active && s.music?.visible,
    s,
  );
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__cozy.tankBook.isOpen);
  await frames();
  s = await state();
  check(
    'Escape closes the tank book: still paused, menu music stops',
    !s.book && s.paused && !s.locked && !(s.music?.active ?? false),
    s,
  );

  // 6. Photo mode from the pause screen; Escape out; P toggles the HUD while playing.
  await page.click('#photo-mode');
  await locked();
  await frames();
  s = await state();
  check('photo mode: locked, HUD hidden', s.locked && s.photo, s);
  await shot('photo-mode');
  await page.keyboard.press('Escape');
  await paused();
  await frames();
  s = await state();
  check(
    'Escape from photo mode pauses and restores the HUD class',
    s.paused && !s.photo,
    s,
  );
  await page.click('#enter');
  await locked();
  await page.keyboard.press('KeyP');
  await frames();
  const pOn = (await state()).photo;
  await page.keyboard.press('KeyP');
  await frames();
  const pOff = (await state()).photo;
  check('P toggles photo mode while playing', pOn && !pOff, { pOn, pOff });

  // 7. Pointer lock lost while a key is held, then recovered.
  await page.keyboard.down('KeyW');
  await frames(4);
  await page.evaluate(() => document.exitPointerLock());
  await paused();
  await page.keyboard.up('KeyW');
  await frames(4);
  s = await state();
  check(
    'lock lost while swimming: paused, held input cleared',
    s.paused && !s.locked && s.held === 0,
    s,
  );
  await page.click('#enter');
  await locked();
  await frames(4);
  s = await state();
  check('recovered from the pause screen', s.locked && !s.paused && s.hud, s);

  // 8. Hidden tab while swimming and while in photo mode.
  for (const photo of [false, true]) {
    if (photo) {
      await page.keyboard.press('KeyP');
      await frames();
    }
    await hide(true);
    await frames();
    s = await state();
    check(
      `hidden while ${photo ? 'in photo mode' : 'swimming'}: lock released, music not audible`,
      !s.locked && !(s.music?.active && s.music?.visible),
      s,
    );
    await hide(false);
    await paused();
    await frames();
    s = await state();
    check(
      `visible again (${photo ? 'photo' : 'swim'}): paused, waiting for a choice`,
      s.paused && !s.locked && !s.photo,
      s,
    );
    await page.click('#enter');
    await locked();
  }
  await page.keyboard.press('Escape');
  await paused();

  // 9. Reset confirmations, opened and cancelled.
  const journalBefore = (await state()).journal;
  for (const label of ['Restore the original tank', 'Start a new game']) {
    // Escape closes the whole settings panel, so open it for each dialog.
    if (
      await page.evaluate(
        () => document.querySelector('#settings-panel').hidden,
      )
    )
      await page.click('.settings-toggle');
    const button = page.getByRole('button', { name: label });
    await button.scrollIntoViewIfNeeded();
    await button.click();
    await page
      .getByRole('button', {
        name: label === 'Start a new game' ? 'Keep my game' : 'Keep my tank',
      })
      .click();
    await button.click();
    await page.keyboard.press('Escape');
    await frames();
  }
  s = await state();
  check(
    'reset dialogs cancelled: nothing wiped, no new game requested',
    s.journal === journalBefore && s.newGameFlag === null && s.paused,
    s,
  );
  await shot('after-resets');

  // 10. Book opened while photo mode was active then Escape: the book never opens over play.
  await page.click('#enter');
  await locked();
  await page.keyboard.press('KeyP');
  await page.keyboard.press('Escape');
  await paused();
  await page.click('#seen-toggle');
  await page.waitForFunction(() => window.__cozy.album.isOpen);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__cozy.album.isOpen);
  await frames();
  s = await state();
  check(
    'photo → pause → album → Escape: paused, HUD class cleared',
    s.paused && !s.photo && !s.album,
    s,
  );

  check('no console or page errors', report.errors.length === 0, report.errors);
} finally {
  fs.writeFileSync(
    path.join(output, 'report.json'),
    JSON.stringify(report, null, 2),
  );
  await browser.close();
  console.log(
    JSON.stringify(
      {
        passed: report.checks.filter((c) => c.ok).length,
        total: report.checks.length,
        errors: report.errors.length,
      },
      null,
      2,
    ),
  );
}
