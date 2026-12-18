import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('src/style.css');

/** The body of the first `selector {…}` rule after `from` (no nesting inside these rules). */
function rule(selector: string, from = 0): string {
  const start = css.indexOf(`${selector} {`, from);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
}

describe('pause menu collection links (mobile layout fix)', () => {
  it('groups the field album and "For your tank" links in one row container', () => {
    expect(read('src/ui/Interface.ts')).toMatch(
      /<div class="collection-links"><button class="seen-toggle" id="seen-toggle"/,
    );
    expect(read('src/catalog/TankEditor.ts')).toContain(
      "root.querySelector('.collection-links')",
    );
  });
  it('gives touch screens 44 px targets', () => {
    const coarse = css.indexOf(
      '@media (pointer: coarse) {\n  .collection-links',
    );
    expect(coarse).toBeGreaterThanOrEqual(0);
    expect(rule('  .collection-links .seen-toggle', coarse)).toContain(
      'min-height: 44px',
    );
  });
  it('right-aligns the row on sideways phones, clear of the depth readout', () => {
    const phone = css.indexOf(
      '@media (pointer: coarse) and (orientation: landscape) and (max-height: 500px)',
    );
    expect(phone).toBeGreaterThanOrEqual(0);
    expect(rule('  .collection-links', phone)).toContain(
      'justify-content: flex-end',
    );
  });
});
