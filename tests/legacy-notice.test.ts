import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
/** The classic (non-module) inline script that explains an unsupported browser. */
const notice = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

describe('old-browser notice', () => {
  it('exists, runs before the app module, and names the minimum versions', () => {
    expect(notice).toContain('__cozyBooted');
    expect(html.indexOf('<script>')).toBeLessThan(
      html.indexOf('<script type="module"'),
    );
    expect(notice).toContain('Safari 16.4');
  });
  it('uses only old syntax, so iOS before 16.4 can run it', () => {
    for (const modern of ['=>', 'let ', 'const ', '`', '?.', '??', 'class '])
      expect(notice).not.toContain(modern);
  });
  it('is dismissed as soon as the app starts', () => {
    expect(main).toMatch(/__cozyBooted\s*\?*:?[^=]*=\s*true/);
  });
});
