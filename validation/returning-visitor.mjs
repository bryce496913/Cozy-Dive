/* Playwright for the older browser checks, arriving as a returning visitor.
 *
 *   COZY_PLAYWRIGHT=$PWD/validation/returning-visitor.mjs node validation/passage.mjs
 *
 * A first visit now offers only the office, so checks that begin with "Dive In" need a browser that
 * has been here before. This hands them the usual `chromium` whose pages start with that one
 * remembered fact; anything a check stores itself is left alone. COZY_PLAYWRIGHT_BASE names
 * Playwright's own module if it is outside the checkout. `onboarding.mjs` and `keyboard.mjs` test
 * the first visit itself: run those with Playwright directly.
 */
const base = await import(process.env.COZY_PLAYWRIGHT_BASE || 'playwright');
const visited = () => {
  try {
    if (!localStorage.getItem('cozy-diver.onboarding.v1'))
      localStorage.setItem(
        'cozy-diver.onboarding.v1',
        JSON.stringify({ visited: true, last: 'aquarium', swimHint: true }),
      );
  } catch {
    // Storage is blocked on purpose in some checks.
  }
};
/** Every page this browser or context opens begins with that. */
function returning(owner) {
  for (const make of ['newPage', 'newContext']) {
    const open = owner[make]?.bind(owner);
    if (!open) continue;
    owner[make] = async (...args) => {
      const opened = await open(...args);
      await opened.addInitScript(visited);
      return opened;
    };
  }
  return owner;
}
export const chromium = {
  executablePath: () => base.chromium.executablePath(),
  launch: async (options) => returning(await base.chromium.launch(options)),
  launchPersistentContext: async (...args) => {
    const context = await base.chromium.launchPersistentContext(...args);
    await context.addInitScript(visited);
    return context;
  },
};
export const { devices, webkit, firefox } = base;
