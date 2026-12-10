import { describe, expect, it } from 'vitest';
import { TANK_ITEMS } from '../src/catalog/catalog';
import { SHELF_TABS, shelf, shelfProgress } from '../src/catalog/tankShelf';
import { COLLECTION } from '../src/collection/registry';

describe('the For your tank book', () => {
  it('files every decoration and tank animal under exactly one tab', () => {
    const keys = SHELF_TABS.flatMap((t) => shelf(t.id, []).map((s) => s.key));
    expect(new Set(keys).size).toBe(keys.length);
    const animals = COLLECTION.filter(
      (e) => e.tank && e.tank.slot !== 'decoration',
    );
    expect(keys.length).toBe(TANK_ITEMS.length + animals.length);
    for (const t of SHELF_TABS)
      expect(shelf(t.id, []).length).toBeGreaterThan(0);
  });
  it('shows only seen things, keeping blank spaces for the rest', () => {
    const coral = shelf('coral', []);
    expect(coral.every((s) => !s.found)).toBe(true);
    const seen = [{ id: 'coral:boulder', first: '2026-01-01T00:00:00.000Z' }];
    const after = shelf('coral', seen);
    expect(after.length).toBe(coral.length);
    expect(after.filter((s) => s.found).map((s) => s.found && s.name)).toEqual([
      'Boulder coral',
    ]);
    // The tank's own algae and stones are offered from the start.
    expect(shelfProgress('plant', []).found).toBe(3);
    expect(shelfProgress('decor', []).found).toBe(2);
  });
  it('splits the large animals from the small ones', () => {
    const large = shelf('large', []).map((s) => s.key),
      small = shelf('creature', []).map((s) => s.key);
    expect(large).toContain('species:green-sea-turtle');
    expect(small.some((k) => large.includes(k))).toBe(false);
  });
});

describe('discovery hints', () => {
  it('gives every empty space a hint that never names the creature', async () => {
    const { discoveryHint } = await import('../src/collection/hints');
    for (const e of COLLECTION) {
      const hint = discoveryHint(e);
      expect(hint.length).toBeGreaterThan(20);
      expect(hint.toLowerCase()).not.toContain(e.name.toLowerCase());
      expect(discoveryHint(e)).toBe(hint);
    }
    for (const t of SHELF_TABS)
      for (const s of shelf(t.id, []))
        if (!s.found) expect(s.hint).toBeTruthy();
  });
});
