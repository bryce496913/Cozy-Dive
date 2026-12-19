/**
 * Page-turn swipes for the books (the field album and "For your tank"), kept apart from taps.
 *
 * Mobile playtest: tapping "Add one" could turn the page instead. Scrolling a book on a phone ends
 * in `pointercancel`, which left the scroll's starting point recorded; the next tap began on a
 * button (not recorded, but not cleared either), so its `pointerup` measured a long "swipe" from
 * the old point, turned the page, and the re-rendered page swallowed the button's click.
 *
 * The rules now:
 * - Every `pointerdown` starts afresh, so nothing stale survives into the next touch.
 * - A gesture that starts on a control (button, link, field, tab) is never a swipe.
 *   Elements marked `data-swipe="through"` (the album's large cards, which only open a detail
 *   view) still let a swipe start on them: a tap has no travel, so it stays a tap.
 * - Only a deliberate sideways drag turns the page: far enough, and mostly horizontal.
 * - `pointercancel` (a scroll took over) or a second finger clears the gesture.
 * - After a swipe turns the page, the click the browser may send at the end of it is dropped.
 */
export const SWIPE = {
  /** CSS px of sideways travel before a drag counts as a page turn. */
  minDistance: 60,
  /** The drag must be this much more horizontal than vertical. */
  dominance: 1.5,
} as const;

export interface SwipePoint {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/** +1 for the next spread (dragged leftwards), -1 for the previous one, 0 for no turn. */
export type SwipeTurn = -1 | 0 | 1;

/** The page turn a finished drag from `start` to `end` asks for. */
export function swipeTurn(start: SwipePoint, end: SwipePoint): SwipeTurn {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  if (Math.abs(dx) < SWIPE.minDistance) return 0;
  if (Math.abs(dx) < Math.abs(dy) * SWIPE.dominance) return 0;
  return dx < 0 ? 1 : -1;
}

/** One book's swipe state: pure, so it can be tested without a DOM. */
export class SwipeGesture {
  private start?: SwipePoint;
  /** Pointers now down that began on this book. */
  private readonly down_ = new Set<number>();
  /** A second pointer came down: this gesture is a pinch or a stray, never a swipe. */
  private spoiled = false;

  /** A pointer went down on the book; `fromControl` when it landed on an interactive element. */
  down(point: SwipePoint, fromControl: boolean): void {
    // A pointer id seen again was never released to us (a mouse let go elsewhere): start afresh.
    this.down_.delete(point.id);
    if (this.down_.size > 0) {
      this.down_.add(point.id);
      this.start = undefined;
      this.spoiled = true;
      return;
    }
    this.down_.add(point.id);
    this.spoiled = false;
    this.start = fromControl ? undefined : point;
  }

  /** A pointer lifted: the page turn it completes (0 when it was not a swipe). */
  up(point: SwipePoint): SwipeTurn {
    if (!this.down_.delete(point.id)) return 0;
    const start = this.start,
      spoiled = this.spoiled;
    if (this.down_.size === 0) this.reset();
    if (!start || spoiled || start.id !== point.id) return 0;
    return swipeTurn(start, point);
  }

  /** The browser took the pointer (a scroll began): forget the gesture. */
  cancel(id: number): void {
    if (!this.down_.delete(id)) return;
    this.start = undefined;
    if (this.down_.size === 0) this.spoiled = false;
  }

  /** The book closed under the gesture. */
  reset(): void {
    this.start = undefined;
    this.spoiled = false;
    this.down_.clear();
  }

  /** Whether a swipe is being tracked (for tests). */
  get pending(): boolean {
    return this.start !== undefined;
  }
}

/** Elements a gesture may not start a swipe on: they have their own tap or drag. */
const CONTROLS =
  'button, a[href], input, select, textarea, summary, label, [role="button"], [role="tab"], [contenteditable="true"]';

/** Whether `target` is (inside) a control of `root` that should keep its taps. */
export function startsOnControl(
  target: EventTarget | null,
  root: Element,
): boolean {
  if (!(target instanceof Element) || !root.contains(target)) return false;
  const control = target.closest(CONTROLS);
  if (!control || !root.contains(control)) return false;
  return control.closest('[data-swipe="through"]') === null;
}

/** Wire swipe page turns onto a book's spread; listeners end with `signal`. */
export function attachBookSwipe(
  spread: HTMLElement,
  turn: (direction: 1 | -1) => void,
  signal: AbortSignal,
): SwipeGesture {
  const gesture = new SwipeGesture(),
    options = { signal },
    point = (e: PointerEvent): SwipePoint => ({
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
    });
  let swallowClick = false;
  spread.addEventListener(
    'pointerdown',
    (e) => {
      swallowClick = false;
      gesture.down(point(e), startsOnControl(e.target, spread));
    },
    options,
  );
  // Releases are heard on the whole document: a finger or mouse may let go off the spread.
  document.addEventListener(
    'pointerup',
    (e) => {
      const direction = gesture.up(point(e));
      if (!direction) return;
      // The browser may follow a mouse drag with a click: it is part of the swipe, not a tap.
      swallowClick = true;
      setTimeout(() => (swallowClick = false), 0);
      turn(direction);
    },
    options,
  );
  document.addEventListener(
    'pointercancel',
    (e) => gesture.cancel(e.pointerId),
    options,
  );
  spread.addEventListener(
    'click',
    (e) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    },
    { signal, capture: true },
  );
  return gesture;
}
