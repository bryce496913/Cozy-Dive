/* Works out where every place's growth attaches (coral gardens, crusts, sponges, kelp holdfasts and
 * the stones they stand on) and writes the answers its code ships with, so a first visit does not
 * have to. Run it after changing anything growth stands on, or how it is placed; without that the
 * game still works it out correctly by itself, only slower.
 *
 *   node tools/art/lowpoly/bake_placements.mjs [--check] [--only=<place,...>]
 *
 * COZY_PLAYWRIGHT names Playwright's module if it is outside the checkout.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const { chromium } = await import(process.env.COZY_PLAYWRIGHT || 'playwright'),
  check = process.argv.includes('--check'),
  only = process.argv
    .find((a) => a.startsWith('--only='))
    ?.slice(7)
    .split(','),
  /** Each place, the scene that builds it (the tank stands with the game) and its export. */
  PLACES = {
    tank: null,
    outer: 'OuterWaters',
    kelp: 'KelpForest',
    wreck: 'Shipwreck',
    hull: 'Shipwreck',
    cave: 'SeaCave',
    ice: 'UnderIce',
  },
  places = Object.keys(PLACES).filter((p) => !only || only.includes(p)),
  fileOf = (place) => `src/environment/placements/${place}.ts`,
  source = (
    place,
    packed,
  ) => `/** Where the growth stands (see PackedPlacements.ts). Written by bake_placements.mjs. */
// prettier-ignore
export const ${place.toUpperCase()}_PLACEMENTS = '${packed}';
`,
  shipped = (place) => {
    try {
      return readFileSync(fileOf(place), 'utf8');
    } catch {
      return '';
    }
  };
// Its own server: the page must hold one copy of each module, as edited now.
const server = await createServer({
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  }),
  browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  }),
  page = await browser.newPage({ viewport: { width: 320, height: 200 } });
page.setDefaultTimeout(300_000);
// Nothing known beforehand: every place is worked out afresh.
await page.route('**/src/environment/placements/*.ts*', async (route) => {
  const response = await route.fetch(),
    body = await response.text();
  await route.fulfill({
    response,
    body: body.replace(/(_PLACEMENTS = )(['"])[^'"]*\2/, "$1''"),
  });
});
await page.route('**/src/main.ts*', async (route) => {
  const response = await route.fetch();
  await route.fulfill({
    response,
    body: `${await response.text()}\nwindow.__cozy = app;`,
  });
});
await server.listen();
await page.goto(server.resolvedUrls.local[0]);
await page.waitForFunction(() => window.__cozy?.world);
const packed = await page.evaluate(
  async ({ places, scenes }) => {
    const app = window.__cozy,
      tank = app.world;
    cancelAnimationFrame(app.frame);
    await Promise.all([tank.prepared, app.office.prepared]);
    const { placementMemo } =
        await import('/src/environment/shared/PlacementMemo.ts'),
      { packPlacements } = await import('/tools/build/packPlacements.ts'),
      libraries = {
        fish: tank.authored.loader,
        reef: tank.reefLoader,
        plants: tank.aquarium.plants.material,
        soundSpots: 0,
      };
    for (const name of scenes) {
      const Scene = (await import(`/src/rendering/${name}Scene.ts`))[
          `${name}Scene`
        ],
        world = Scene.build
          ? await Scene.build(tank.renderer, libraries)
          : new Scene(tank.renderer, libraries);
      world.begin?.();
      await world.prepared;
      await world.reefPrepared;
      await world.reef?.grown;
      world.dispose();
    }
    return Object.fromEntries(
      places.map((place) => {
        const memo = placementMemo(place);
        if (memo.replayed || !memo.size)
          throw Error(`${place}: not worked out afresh`);
        return [place, [packPlacements(memo.contents()), memo.size]];
      }),
    );
  },
  {
    places,
    scenes: [...new Set(places.map((p) => PLACES[p]).filter(Boolean))],
  },
);
await browser.close();
await server.close();
let stale = 0;
for (const [place, [data, requests]] of Object.entries(packed)) {
  const text = source(place, data),
    same = text === shipped(place);
  if (!same) {
    stale++;
    if (!check) writeFileSync(fileOf(place), text);
  }
  console.log(
    `${place}: ${requests} requests, ${data.length} characters${same ? '' : check ? ' (STALE)' : ' (written)'}`,
  );
}
if (check && stale) process.exitCode = 1;
