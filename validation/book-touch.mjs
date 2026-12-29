/* Book taps versus swipes, with real touch input in Chromium (mobile Pass 2).
 *
 *   npm run build:production && npx vite preview --port 4173 &
 *   COZY_URL=http://127.0.0.1:4173 COZY_OUTPUT=/tmp/cozy-book-touch node validation/book-touch.mjs
 *
 * Runs against the production build: the bundle's `new App(#app)` is patched to start in the
 * aquarium and expose `window.__cozy`. For each touch viewport (iPhone landscape, iPad landscape
 * and portrait) it opens "For your tank" from the pause screen and checks:
 *   1. Tap "Add one" / "Add to tank": the creature is added, the page does not move.
 *   2. Tap "Return one" / "Return to sea": it is removed, the page does not move.
 *   3. A scroll of the book (ending in pointercancel), then a tap on "Add one": added, no turn
 *      (the reproduced bug).
 *   4. A swipe on the page background turns exactly one spread.
 *   5. A short sideways drag, and 6. a vertical drag, turn nothing.
 *   7. Rapid taps on "Add one" add exactly that many (within capacity), with no page turn.
 *   8. Close and reopen: the buttons still work. 9. Reload: the additions persist.
 *  10. The field album: a tap on a card opens it (no turn); a swipe across cards turns the page.
 * Every view: part-way through a turn, the turning cards are as wide as the page's own.
 * Desktop: a mouse drag on the page turns once, the arrow keys turn, a click on a button does not.
 * Desktop, in narrowed windows too: nothing in a tank card sticks out of the card, even with its
 * longest label ("Arriving in your tank…"), and no button cuts its text off.
 * Fails on any assertion or page error.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium, devices } = await import(
  process.env.COZY_PLAYWRIGHT || 'playwright'
);
const output = process.env.COZY_OUTPUT || '/tmp/cozy-book-touch';
fs.mkdirSync(output, { recursive: true });
const base = process.env.COZY_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({
  args: [
    '--no-sandbox',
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
const SEEN = [
  'species:blue-green-chromis',
  'species:blue-tang',
  'species:garibaldi',
  'species:green-sea-turtle',
  'coral:plate',
];
const VIEWS = {
  'iPhone 17 landscape': {
    viewport: { width: 874, height: 402 },
    isMobile: true,
    hasTouch: true,
  },
  'iPad landscape': devices['iPad (gen 7) landscape'],
  'iPad portrait': devices['iPad (gen 7)'],
  desktop: { viewport: { width: 1280, height: 800 } },
};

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
  await context.addInitScript((seen) => {
    if (sessionStorage.getItem('book-touch-seeded')) return;
    sessionStorage.setItem('book-touch-seeded', '1');
    localStorage.clear();
    localStorage.setItem('cozy-diver.dived.v1', '1');
    localStorage.setItem(
      'cozy-diver.journal.v1',
      JSON.stringify({
        version: 1,
        seen: seen.map((id) => ({ id, first: '2026-12-01T00:00:00.000Z' })),
      }),
    );
  }, SEEN);
  const page = await context.newPage();
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => report.errors.push(`${name}: ${e.message}`));
  const cdp = options.hasTouch ? await context.newCDPSession(page) : undefined;
  return { context, page, cdp };
}

async function load(page) {
  await page.waitForFunction(
    () => window.__cozy?.tankEditor && window.__cozy.tankBook,
  );
  await page.evaluate(() =>
    Promise.all([window.__cozy.world.prepared, window.__cozy.tankEditor.ready]),
  );
}

/** Into the water, then the pause screen (touch: the pause button; desktop: never locked). */
async function pause(page, touch) {
  await page.evaluate(() => document.querySelector('#enter').click());
  await page.waitForTimeout(1500);
  if (touch) await page.tap('.touch-pause');
  else {
    // Escape does nothing until the pointer is captured, which a slow machine takes a while over.
    await page
      .waitForFunction(() => !!document.pointerLockElement, null, {
        timeout: 30000,
      })
      .catch(() => {});
    await page.keyboard.press('Escape');
  }
  await page.waitForTimeout(500);
}

const book = (page) =>
  page.evaluate(() => ({
    page: window.__cozy.tankBook.page,
    open: window.__cozy.tankBook.isOpen,
    status:
      document.querySelector('.tank-book .album-status')?.textContent ?? '',
  }));
/** "N of M in your tank" (fish) or "In your tank" (others) for a card, by its add key. */
const placed = (page, key) =>
  page.evaluate((key) => {
    const card = document
      .querySelector(`.tank-book [data-key="${key}"]`)
      ?.closest('.tank-card');
    const text = card?.querySelector('.tank-card-state')?.textContent ?? '';
    const n = /^(\d+) of/.exec(text);
    return n
      ? Number(n[1])
      : /^(In your tank|Arriving in your tank|Waiting to arrive)/.test(text)
        ? 1
        : 0;
  }, key);

async function openTankBook(page, touch) {
  const link = page.locator('.seen-toggle', { hasText: 'For your tank' });
  if (touch) await link.tap();
  else await link.click();
  await page.waitForFunction(() => window.__cozy.tankBook.isOpen);
  await page.waitForTimeout(400);
}
/** Turn (with the arrow buttons) to the spread holding `key`: back to the start, then forward. */
async function goTo(page, key, touch) {
  const press = async (which) => {
    const b = page.locator(`.tank-book .album-${which}`);
    if (await b.isDisabled()) return false;
    if (touch) await b.tap();
    else await b.click();
    await page.waitForTimeout(950);
    // A slow machine is still turning: pictures of the old page's cards stay until it lands.
    await page.waitForFunction(
      () => !document.querySelector('.page-turn-leaf'),
    );
    return true;
  };
  const here = async () =>
    (await page.locator(`.tank-book [data-key="${key}"]`).count()) > 0;
  if (await here()) return;
  while (await press('prev'));
  for (let i = 0; i < 30; i++) {
    if (await here()) return;
    if (!(await press('next'))) break;
  }
  throw new Error(`no card ${key}`);
}
async function tapKey(page, key, touch) {
  const b = page.locator(`.tank-book [data-key="${key}"]`);
  await b.scrollIntoViewIfNeeded();
  if (touch) await b.tap();
  else await b.click();
  await page.waitForTimeout(250);
}

/** A visible spot on the spread's background, with room to drag `room` px sideways. */
const background = (page, room = 0) =>
  page.evaluate((room) => {
    const spread = document.querySelector(
      '.tank-book:not([hidden]) .album-spread, .album-backdrop:not([hidden]) .album-spread',
    );
    const r = spread.getBoundingClientRect();
    for (
      let y = Math.max(r.top + 30, 30);
      y < Math.min(r.bottom, innerHeight) - 30;
      y += 12
    )
      for (let x = r.right - 40; x > r.left + 20; x -= 12) {
        if (x - room < Math.max(r.left, 0) + 10) break;
        const e = document.elementFromPoint(x, y);
        if (e && spread.contains(e) && !e.closest('button, a, [role="tab"]'))
          return [x, y];
      }
    return undefined;
  }, room);
/** Turn the page with the arrow and hold it part-way: the turning cards must be the size of the page's own. */
async function midTurn(page, name) {
  for (const which of ['next', 'prev']) {
    const held = await page.evaluate((which) => {
      const book = document.querySelector('.tank-book'),
        spread = book.querySelector('.album-spread'),
        live = (sel) => [...spread.querySelectorAll(sel)],
        scroll = book.scrollWidth;
      book.querySelector(`.album-${which}`).click();
      for (const a of document.getAnimations())
        if (spread.contains(a.effect?.target)) {
          a.pause();
          a.currentTime = 280;
        }
      return {
        leaf: live('.page-turn-leaf').length,
        cards: live(':scope > .album-page .album-card').map(
          (c) => c.offsetWidth,
        ),
        turning: live(':is(.page-turn-leaf, .page-turn-under) .album-card').map(
          (c) => c.offsetWidth,
        ),
        wider: book.scrollWidth - scroll,
      };
    }, which);
    await page.screenshot({
      path: path.join(output, `${name.replace(/ /g, '-')}-turn-${which}.png`),
    });
    const width = Math.max(...held.cards, ...held.turning);
    check(
      `${name}: the page keeps its size while turning (${which})`,
      held.leaf === 1 &&
        held.turning.length > 0 &&
        [...held.cards, ...held.turning].every((w) => width - w <= 2) &&
        held.wider <= 0,
      {
        ...held,
        cards: held.cards.length,
        turning: [...new Set(held.turning)],
      },
    );
    await page.evaluate(() =>
      document.getAnimations().forEach((a) => {
        if (a.effect?.target?.closest?.('.album-spread')) a.finish();
      }),
    );
    await page.waitForFunction(
      () => !document.querySelector('.page-turn-leaf'),
    );
  }
}
async function drag(cdp, page, [x, y], dx, dy, steps = 10) {
  const touch = (type, px, py) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py }],
    });
  await touch('touchStart', x, y);
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', x + (dx * i) / steps, y + (dy * i) / steps);
    await page.waitForTimeout(16);
  }
  await touch('touchEnd');
  await page.waitForTimeout(1000);
}

try {
  // COZY_VIEWS=desktop (comma-separated, by name) runs only those viewports.
  const only = process.env.COZY_VIEWS?.split(',');
  for (const [name, options] of Object.entries(VIEWS)) {
    if (only && !only.some((v) => name.includes(v))) continue;
    const touch = !!options.hasTouch;
    const { context, page, cdp } = await session(name, options);
    await page.goto(base);
    await load(page);
    await pause(page, touch);
    await openTankBook(page, touch);
    const fish = 'species:blue-green-chromis:add',
      single = 'species:green-sea-turtle:add';

    // 1. Add one (fish), and Add to tank (a single animal).
    await goTo(page, fish, touch);
    let before = await book(page),
      n0 = await placed(page, fish);
    await tapKey(page, fish, touch);
    let after = await book(page);
    check(
      `${name}: Add one adds the fish`,
      (await placed(page, fish)) === n0 + 1,
      after.status,
    );
    check(`${name}: Add one keeps the page`, after.page === before.page, {
      before,
      after,
    });
    await goTo(page, single, touch);
    before = await book(page);
    await tapKey(page, single, touch);
    after = await book(page);
    check(
      `${name}: Add to tank adds it`,
      (await placed(page, single)) === 1,
      after.status,
    );
    check(`${name}: Add to tank keeps the page`, after.page === before.page, {
      before,
      after,
    });

    // 2. Return to sea.
    await tapKey(page, 'species:green-sea-turtle:remove', touch);
    after = await book(page);
    check(
      `${name}: Return to sea removes it`,
      (await placed(page, single)) === 0,
      after.status,
    );
    check(`${name}: Return to sea keeps the page`, after.page === before.page);
    await goTo(page, fish, touch);

    if (touch) {
      // 3. The reproduced bug: scroll the book (pointercancel), then tap Add one.
      before = await book(page);
      n0 = await placed(page, fish);
      const spot = await background(page);
      if (spot) await drag(cdp, page, spot, 0, -90);
      await tapKey(page, fish, touch);
      after = await book(page);
      check(
        `${name}: after a scroll, Add one still adds`,
        (await placed(page, fish)) === n0 + 1,
      );
      check(
        `${name}: after a scroll, Add one keeps the page`,
        after.page === before.page,
        { before, after },
      );

      // 5 and 6. Short sideways and vertical drags turn nothing.
      before = await book(page);
      await drag(cdp, page, await background(page, 40), -40, 0);
      check(
        `${name}: a short drag does not turn`,
        (await book(page)).page === before.page,
      );
      await drag(cdp, page, await background(page), 8, -100);
      check(
        `${name}: a vertical drag does not turn`,
        (await book(page)).page === before.page,
      );

      // 4. A real swipe on the background turns exactly once.
      await drag(cdp, page, await background(page, 220), -200, 6);
      after = await book(page);
      check(
        `${name}: a swipe turns exactly one spread`,
        after.page === before.page + 1,
        { before, after },
      );
      await drag(cdp, page, await background(page), 200, -6);
      check(
        `${name}: a swipe back returns`,
        (await book(page)).page === before.page,
      );

      // 7. Rapid taps add exactly that many.
      n0 = await placed(page, fish);
      const b = page.locator(`.tank-book [data-key="${fish}"]`);
      await b.scrollIntoViewIfNeeded();
      for (let i = 0; i < 4; i++) await b.tap({ delay: 10 });
      await page.waitForTimeout(300);
      check(
        `${name}: four rapid taps add four`,
        (await placed(page, fish)) === n0 + 4,
      );
      check(
        `${name}: rapid taps keep the page`,
        (await book(page)).page === before.page,
      );
    } else {
      // Desktop: a mouse drag on the page turns once; the keys turn; a button click does not.
      before = await book(page);
      const [x, y] = await background(page, 220);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 200, y + 4, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(1000);
      check(
        `${name}: a mouse drag turns exactly once`,
        (await book(page)).page === before.page + 1,
      );
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(1000);
      check(
        `${name}: the left arrow key turns back`,
        (await book(page)).page === before.page,
      );
      n0 = await placed(page, fish);
      await tapKey(page, fish, false);
      check(
        `${name}: a button click adds and keeps the page`,
        (await placed(page, fish)) === n0 + 1 &&
          (await book(page)).page === before.page,
      );
    }

    // Part-way through a turn, forward and back.
    await midTurn(page, name);

    // 8. Close and reopen: still works.
    const count = await placed(page, fish);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await openTankBook(page, touch);
    await goTo(page, fish, touch);
    await tapKey(page, fish, touch);
    check(
      `${name}: after reopening, Add one works`,
      (await placed(page, fish)) === count + 1,
    );
    const saved = count + 1;
    await page.screenshot({
      path: path.join(output, `${name.replace(/ /g, '-')}-book.png`),
    });

    // 9. Reload: the additions persist.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
    await page.reload();
    await load(page);
    await pause(page, touch);
    await openTankBook(page, touch);
    await goTo(page, fish, touch);
    check(
      `${name}: additions survive a reload`,
      (await placed(page, fish)) === saved,
      {
        saved,
        now: await placed(page, fish),
      },
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);

    // 10. Field album: a card tap opens it; a swipe across the cards turns.
    if (touch) {
      await page.evaluate(() => {
        const t = document.querySelector('#seen-toggle');
        t.hidden = false;
      });
      await page.locator('#seen-toggle').tap();
      await page.waitForFunction(() => window.__cozy.album.isOpen);
      await page.waitForTimeout(500);
      const albumPage = () => page.evaluate(() => window.__cozy.album.page);
      const cards = page.locator('.album-backdrop:not(.tank-book) .album-card');
      for (let i = 0; i < 40 && !(await cards.count()); i++) {
        await page.locator('.album-backdrop:not(.tank-book) .album-next').tap();
        await page.waitForTimeout(950);
      }
      const start = await albumPage();
      const card = page
        .locator('.album-backdrop:not(.tank-book) .album-card')
        .first();
      await card.scrollIntoViewIfNeeded();
      const box = await card.boundingBox();
      await drag(
        cdp,
        page,
        [box.x + box.width - 10, box.y + box.height / 2],
        -220,
        4,
      );
      const turned = await albumPage();
      check(
        `${name}: album swipe from a card turns once`,
        turned === start + 1,
        { start, turned },
      );
      await drag(cdp, page, [box.x + 10, box.y + box.height / 2], 220, -4);
      check(`${name}: album swipe back`, (await albumPage()) === start);
      await page
        .locator('.album-backdrop:not(.tank-book) .album-card')
        .first()
        .tap();
      await page.waitForTimeout(500);
      check(
        `${name}: album card tap opens the card, no turn`,
        (await albumPage()) === start &&
          (await page.locator('.album-detail:not([hidden])').count()) === 1,
      );
    }
    // Desktop: every tank card keeps its contents inside it, however narrow the window.
    if (!touch) {
      await openTankBook(page, touch);
      await goTo(page, fish, touch);
      for (const width of [1280, 1024, 621, 500]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(500);
        const spills = await page.evaluate(() => {
          const out = [];
          for (const state of document.querySelectorAll('.tank-card-state'))
            state.textContent = 'Arriving in your tank…';
          for (const card of document.querySelectorAll('.tank-card')) {
            const edge = card.getBoundingClientRect().right;
            for (const part of card.querySelectorAll('*'))
              if (
                part.getBoundingClientRect().right > edge + 1 ||
                (part.matches('.album-action') &&
                  part.scrollWidth > part.clientWidth + 1)
              )
                out.push(`${card.ariaLabel}: ${part.className}`);
          }
          return out;
        });
        check(
          `${name}: tank cards hold their contents at ${width} px`,
          spills.length === 0,
          spills.slice(0, 5),
        );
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
