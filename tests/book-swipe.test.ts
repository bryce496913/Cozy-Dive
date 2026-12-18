import { describe, expect, it } from 'vitest';
import {
  SWIPE,
  SwipeGesture,
  swipeTurn,
  type SwipePoint,
} from '../src/ui/bookSwipe';

const at = (id: number, x: number, y = 100): SwipePoint => ({ id, x, y });

describe('book swipes are kept apart from taps', () => {
  it('turns forward on a leftward swipe and back on a rightward one', () => {
    expect(swipeTurn(at(1, 400), at(1, 300))).toBe(1);
    expect(swipeTurn(at(1, 300), at(1, 400))).toBe(-1);
  });
  it('ignores a short sideways drag and a tap', () => {
    expect(swipeTurn(at(1, 300), at(1, 300 - (SWIPE.minDistance - 1)))).toBe(0);
    expect(swipeTurn(at(1, 300), at(1, 302, 101))).toBe(0);
  });
  it('ignores a vertical or diagonal drag (scrolling the book)', () => {
    expect(swipeTurn(at(1, 300, 100), at(1, 305, 400))).toBe(0);
    // 80 px sideways but 70 px down: not clearly horizontal.
    expect(swipeTurn(at(1, 300, 100), at(1, 220, 170))).toBe(0);
    expect(swipeTurn(at(1, 300, 100), at(1, 200, 130))).toBe(1);
  });
  it('a swipe on the page background turns exactly once', () => {
    const g = new SwipeGesture();
    g.down(at(1, 500), false);
    expect(g.up(at(1, 300))).toBe(1);
    // The same release heard again (or a late click) turns nothing more.
    expect(g.up(at(1, 300))).toBe(0);
    expect(g.pending).toBe(false);
  });
  it('a gesture that starts on a button never turns the page', () => {
    const g = new SwipeGesture();
    g.down(at(1, 500), true);
    expect(g.pending).toBe(false);
    expect(g.up(at(1, 100))).toBe(0);
  });
  it('pointercancel (a scroll) leaves nothing stale for the next tap on a button', () => {
    // The reproduced bug: scroll from x 780, then tap "Add one" at x 224.
    const g = new SwipeGesture();
    g.down(at(1, 780, 40), false);
    g.cancel(1);
    expect(g.pending).toBe(false);
    g.down(at(2, 224, 200), true);
    expect(g.up(at(2, 224, 200))).toBe(0);
  });
  it('a pointer that was never released here starts afresh on its next press', () => {
    // A mouse drag let go outside the window: its release never arrived.
    const g = new SwipeGesture();
    g.down(at(1, 700), false);
    g.down(at(1, 224), true);
    expect(g.up(at(1, 224))).toBe(0);
    g.down(at(1, 500), false);
    expect(g.up(at(1, 380))).toBe(1);
  });
  it('a second finger spoils the swipe until both lift', () => {
    const g = new SwipeGesture();
    g.down(at(1, 500), false);
    g.down(at(2, 520), false);
    expect(g.up(at(2, 300))).toBe(0);
    expect(g.up(at(1, 300))).toBe(0);
    // A clean swipe afterwards still works.
    g.down(at(3, 500), false);
    expect(g.up(at(3, 300))).toBe(1);
  });
  it('rapid taps on a button never turn the page or leave state behind', () => {
    const g = new SwipeGesture();
    for (let i = 0; i < 20; i++) {
      g.down(at(10 + i, 224 + (i % 3)), true);
      expect(g.up(at(10 + i, 224 + (i % 3)))).toBe(0);
    }
    expect(g.pending).toBe(false);
  });
  it('a release from another pointer, or after reset, is ignored', () => {
    const g = new SwipeGesture();
    g.down(at(1, 500), false);
    expect(g.up(at(9, 100))).toBe(0);
    expect(g.pending).toBe(true);
    g.reset();
    expect(g.up(at(1, 100))).toBe(0);
  });
});
