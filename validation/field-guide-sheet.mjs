/* Pass 027D (visual regression): the field guide's real preview builder, every entry.
 *
 *   COZY_URL=http://127.0.0.1:5173 COZY_OUTPUT=/tmp/cozy027d-guide node validation/field-guide-sheet.mjs
 *
 * Loads the game (so the album's real loaders are warm), then draws every catalog entry with the
 * production `AlbumPreviews` into card-sized canvases (not turning: `spin: false`, so a change
 * between frames is the creature's own motion, not the turntable). For each entry it records
 * whether the model loaded, how much of the card it covers, whether it touches the card's edges
 * (clipped), and how much of it changes across three moments of its animation cycle. Writes a
 * contact sheet per moment, and report.json.
 */
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = await import(process.env.COZY_PLAYWRIGHT || 'playwright');
const output = process.env.COZY_OUTPUT || '/tmp/cozy027d-guide';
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
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
  });
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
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
  await page.waitForFunction(() => window.__cozy?.album);
  const result = await page.evaluate(async () => {
    const { AlbumPreviews } = await import('/src/collection/AlbumPreviews.ts');
    const { COLLECTION } = await import('/src/collection/registry.ts');
    const app = window.__cozy;
    const loaders = {
      creatures: app.world.authored.loader,
      reef: app.world.reefLoader,
    };
    // The album's own card size.
    const W = 200,
      H = 140,
      cards = COLLECTION.map((entry) => {
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        return { canvas, entry, spin: false };
      }),
      previews = new AlbumPreviews(loaders);
    previews.show(cards);
    // The cards are not in the page: mark them visible (the album does this as they scroll in).
    for (const slot of previews.slots) slot.visible = true;
    for (let i = 0; i < 1200 && previews.loaded < cards.length; i++)
      await new Promise((r) => setTimeout(r, 100));
    const times = [0.4, 1.7, 3.1],
      frames = times.map((t) => {
        // (The album's observer reports detached canvases as hidden; these are all on the sheet.)
        for (const slot of previews.slots) slot.visible = true;
        previews.frame(t, false);
        return cards.map((c) =>
          c.canvas.getContext('2d').getImageData(0, 0, W, H),
        );
      }),
      sheets = frames.map((images) => {
        const cols = 10,
          sheet = document.createElement('canvas');
        sheet.width = cols * W;
        sheet.height = Math.ceil(images.length / cols) * (H + 14);
        const ctx = sheet.getContext('2d');
        ctx.fillStyle = '#20405a';
        ctx.fillRect(0, 0, sheet.width, sheet.height);
        ctx.font = '10px sans-serif';
        images.forEach((img, i) => {
          const x = (i % cols) * W,
            y = Math.floor(i / cols) * (H + 14);
          ctx.putImageData(img, x, y);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(cards[i].entry.name.slice(0, 28), x + 3, y + H + 11);
        });
        return sheet.toDataURL('image/png');
      });
    const report = cards.map((c, i) => {
      const a = frames[0][i].data;
      let cover = 0,
        minX = W,
        minY = H,
        maxX = -1,
        maxY = -1,
        changed = 0;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const k = (y * W + x) * 4;
          if (a[k + 3] > 8) {
            cover++;
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
          }
          for (const f of [frames[1][i].data, frames[2][i].data])
            if (
              Math.abs(f[k] - a[k]) +
                Math.abs(f[k + 1] - a[k + 1]) +
                Math.abs(f[k + 2] - a[k + 2]) +
                Math.abs(f[k + 3] - a[k + 3]) >
              24
            ) {
              changed++;
              break;
            }
        }
      return {
        id: c.entry.id,
        name: c.entry.name,
        model: `${c.entry.model.type}:${c.entry.model.asset ?? ''}`,
        motion: c.entry.motion,
        coverage: +(cover / (W * H)).toFixed(3),
        clipped:
          cover > 0 &&
          (minX <= 0 || minY <= 0 || maxX >= W - 1 || maxY >= H - 1),
        moving: cover ? +(changed / cover).toFixed(3) : 0,
      };
    });
    const loaded = previews.loaded;
    previews.dispose();
    return { loaded, total: cards.length, report, sheets };
  });
  result.sheets.forEach((url, i) =>
    fs.writeFileSync(
      path.join(output, `guide-sheet-${i}.png`),
      Buffer.from(url.split(',')[1], 'base64'),
    ),
  );
  delete result.sheets;
  result.errors = errors;
  fs.writeFileSync(
    path.join(output, 'report.json'),
    JSON.stringify(result, null, 1),
  );
  const empty = result.report.filter((r) => r.coverage === 0),
    clipped = result.report.filter((r) => r.clipped),
    tiny = result.report.filter((r) => r.coverage > 0 && r.coverage < 0.04);
  console.log(
    JSON.stringify({
      loaded: result.loaded,
      total: result.total,
      empty: empty.map((r) => r.name),
      clipped: clipped.map((r) => r.name),
      tiny: tiny.map((r) => r.name),
      errors: errors.length,
    }),
  );
} finally {
  await browser.close();
}
