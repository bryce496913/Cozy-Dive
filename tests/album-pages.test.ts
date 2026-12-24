import { describe, expect, it } from 'vitest';
import {
  CARDS_PER_PAGE,
  SPREADS,
  firstSpread,
  lastSpread,
  rememberSpread,
  sectionOf,
  turn,
} from '../src/collection/albumPages';
import { DESCRIPTIONS } from '../src/collection/descriptions';
import { ALBUM_SECTIONS, COLLECTION } from '../src/collection/registry';

/** V0.8 Pass 099: the field album's pages. */
describe('album pagination', () => {
  it('opens on a contents spread, then lays out every entry met in each area', () => {
    expect(SPREADS[0].kind).toBe('contents');
    const laid = SPREADS.flatMap((s) =>
      s.kind === 'habitat' ? [...s.left, ...s.right] : [],
    );
    // Each entry on its home page, and again on every other area's page it also lives in.
    expect(laid.length).toBe(
      COLLECTION.reduce((n, e) => n + 1 + e.alsoIn.length, 0),
    );
    expect(new Set(laid.map((e) => e.id))).toEqual(
      new Set(COLLECTION.map((e) => e.id)),
    );
    for (const s of SPREADS)
      if (s.kind === 'habitat') {
        expect(s.left.length).toBeLessThanOrEqual(CARDS_PER_PAGE);
        expect(s.right.length).toBeLessThanOrEqual(CARDS_PER_PAGE);
        // A spread only shows what lives in its area.
        for (const e of [...s.left, ...s.right])
          expect(e.section === s.section || e.alsoIn.includes(s.section)).toBe(
            true,
          );
      }
  });

  it('starts each habitat on its own spread, reachable from its tab', () => {
    for (const section of ALBUM_SECTIONS) {
      const at = firstSpread(section),
        s = SPREADS[at];
      expect(
        s.kind === 'habitat' && s.section === section && s.part === 0,
      ).toBe(true);
      expect(sectionOf(at)).toBe(section);
    }
    // Deterministic (contents, then each area's spreads, shared animals included).
    expect(SPREADS.length).toBeGreaterThan(13);
  });

  it('turns without wrapping, and remembers the last page for the visit', () => {
    expect(turn(0, -1)).toBe(0);
    expect(turn(SPREADS.length - 1, 1)).toBe(SPREADS.length - 1);
    expect(turn(3, 1)).toBe(4);
    expect(lastSpread()).toBe(0);
    rememberSpread(5);
    expect(lastSpread()).toBe(5);
    rememberSpread(99);
    expect(lastSpread()).toBe(SPREADS.length - 1);
    rememberSpread(0);
  });

  it('has a short nature note for every card', () => {
    for (const e of COLLECTION) {
      const d = DESCRIPTIONS[e.id];
      expect(d, e.id).toBeTruthy();
      expect(d.length, e.id).toBeLessThan(140);
      // Astra A14: about the animal, never about why it is in the game.
      expect(d, e.id).not.toMatch(
        /approved|exception|intentional|geographic|artistic|addition to/i,
      );
    }
    expect(Object.keys(DESCRIPTIONS).sort()).toEqual(
      COLLECTION.map((e) => e.id).sort(),
    );
  });
});
