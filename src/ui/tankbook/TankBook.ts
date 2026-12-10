import {
  AlbumPreviews,
  type PreviewLoaders,
} from '../../collection/AlbumPreviews';
import { DESCRIPTIONS } from '../../collection/descriptions';
import type { CollectionEntry } from '../../collection/registry';
import type { TankKind } from '../../catalog/catalog';
import {
  SHELF_TABS,
  shelf,
  shelfProgress,
  type ShelfSlot,
  type ShelfTab,
} from '../../catalog/tankShelf';
import type { Sighting } from '../../discovery/journal';
import type { AlbumTank } from '../album/Album';
import { keepFocusIn } from '../focus';
import { turnPage } from '../pageTurn';
import { addHint } from '../hintBubble';

/**
 * The "For your tank" book: a companion to the field album, bound the same way. One tab for each
 * kind of thing the aquarium can hold (coral, plants, fish, creatures, large creatures, rocks and
 * decor); each card says plainly whether it is in the tank and offers to add or remove it. Only
 * what has been seen is shown; everything else keeps a blank space.
 *
 * Keyboard: Tab stays inside the book; ← → (or Page Up / Down) turn pages; Escape closes.
 */
export interface TankBookActions {
  /** Fish and animals (the same rules as the field album's aquarium actions). */
  readonly tank: AlbumTank;
  /** Decorations of this kind now in the tank. */
  count(kind: TankKind): number;
  /** Whether a decoration may be placed now (and if not, a calm reason). */
  placeable(): { readonly ok: boolean; readonly reason?: string };
  /** Close the book and start placing one in the tank. */
  place(kind: TankKind): void;
  /** Take the most recently placed one of this kind out of the tank. */
  removeOne(kind: TankKind): string;
  canUndo(): boolean;
  undo(): string;
}
export interface TankBookOptions {
  readonly loaders: PreviewLoaders;
  readonly seen: () => readonly Sighting[];
  readonly reducedMotion: () => boolean;
}

const PER_PAGE = 6;
interface Spread {
  readonly tab: ShelfTab;
  readonly part: number;
  readonly parts: number;
}
/** Every spread, tab by tab (the slot count per tab never changes, so neither does this). */
export function tankBookSpreads(): readonly Spread[] {
  return SHELF_TABS.flatMap(({ id }) => {
    const parts = Math.max(1, Math.ceil(shelf(id, []).length / (PER_PAGE * 2)));
    return Array.from({ length: parts }, (_, part) => ({
      tab: id,
      part,
      parts,
    }));
  });
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};
const button = (className: string, text: string, label?: string) => {
  const b = el('button', className, text);
  b.type = 'button';
  if (label) b.setAttribute('aria-label', label);
  return b;
};
const CARD = { w: 200, h: 140 } as const;

export class TankBook {
  readonly root = el('div', 'album-backdrop tank-book');
  private readonly book = el('div', 'album');
  private readonly tabs = el('nav', 'album-tabs');
  private readonly spread = el('div', 'album-spread');
  private readonly prev = button('album-turn album-prev', '‹', 'Previous page');
  private readonly next = button('album-turn album-next', '›', 'Next page');
  private readonly undoer = button(
    'album-close',
    'Undo',
    'Undo the last change',
  );
  private readonly closer = button('album-close', 'Close', 'Close the book');
  private readonly status = el('p', 'album-status');
  private readonly abort = new AbortController();
  private readonly spreads = tankBookSpreads();
  private previews?: AlbumPreviews;
  private actions?: TankBookActions;
  private index = 0;
  private open_ = false;
  private frame = 0;
  private opener?: HTMLElement;
  private swipeX?: number;

  constructor(
    host: HTMLElement,
    private readonly options: TankBookOptions,
  ) {
    const r = this.root;
    r.hidden = true;
    r.setAttribute('role', 'dialog');
    r.setAttribute('aria-modal', 'true');
    r.setAttribute('aria-labelledby', 'tank-book-title');
    const header = el('header', 'album-header'),
      title = el('h2', 'album-title', 'For Your Tank');
    title.id = 'tank-book-title';
    this.status.setAttribute('role', 'status');
    header.append(title, this.status, this.undoer, this.closer);
    this.tabs.setAttribute('aria-label', 'Kinds');
    const row = el('div', 'album-book');
    this.spread.setAttribute('aria-live', 'polite');
    row.append(this.prev, this.spread, this.next);
    this.book.append(header, this.tabs, row);
    r.append(this.book);
    host.append(r);
    const signal = this.abort.signal;
    this.prev.addEventListener('click', () => this.go(this.index - 1), {
      signal,
    });
    this.next.addEventListener('click', () => this.go(this.index + 1), {
      signal,
    });
    this.closer.addEventListener('click', () => this.close(), { signal });
    this.undoer.addEventListener(
      'click',
      () => {
        if (!this.actions) return;
        this.status.textContent = this.actions.undo();
        this.render();
      },
      { signal },
    );
    document.addEventListener(
      'keydown',
      (e) => {
        if (this.open_) this.key(e);
      },
      { signal, capture: true },
    );
    this.spread.addEventListener(
      'pointerdown',
      (e) => {
        if (!(e.target instanceof HTMLButtonElement)) this.swipeX = e.clientX;
      },
      { signal },
    );
    this.spread.addEventListener(
      'pointerup',
      (e) => {
        if (this.swipeX === undefined) return;
        const dx = e.clientX - this.swipeX;
        this.swipeX = undefined;
        if (Math.abs(dx) > 60) this.go(this.index + (dx < 0 ? 1 : -1));
      },
      { signal },
    );
  }
  get isOpen(): boolean {
    return this.open_;
  }
  /** The spread now shown (for tests and the harness). */
  get page(): number {
    return this.index;
  }
  /** Open where it was last left this visit, with the aquarium's actions. */
  open(actions: TankBookActions, returnFocus?: HTMLElement): void {
    if (this.open_) return;
    this.actions = actions;
    this.opener =
      returnFocus ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : undefined);
    this.previews ??= new AlbumPreviews(this.options.loaders);
    this.open_ = true;
    this.root.hidden = false;
    // Away from the aquarium the book is for looking: say so once, plainly.
    this.status.textContent = actions.placeable().ok
      ? ''
      : (actions.placeable().reason ?? '');
    this.render();
    this.closer.focus();
    const loop = (ms: number) => {
      if (!this.open_) return;
      this.previews?.frame(ms / 1000, this.options.reducedMotion());
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }
  /** Close: every preview model and the preview renderer (its WebGL context) are released. */
  close(): void {
    if (!this.open_) return;
    this.open_ = false;
    cancelAnimationFrame(this.frame);
    this.actions = undefined;
    this.previews?.dispose();
    this.previews = undefined;
    this.root.hidden = true;
    this.spread.replaceChildren();
    this.opener?.focus();
  }
  /** Turn to spread `index` (clamped), with the page turn unless motion is reduced. */
  go(index: number): void {
    const to = Math.max(0, Math.min(this.spreads.length - 1, index));
    if (!this.open_ || to === this.index) return;
    const forward = to > this.index;
    this.index = to;
    turnPage(
      this.spread,
      forward,
      () => this.render(),
      !this.options.reducedMotion(),
    );
  }
  private key(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.stopPropagation();
      this.close();
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      e.preventDefault();
      this.go(this.index + 1);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      this.go(this.index - 1);
      return;
    }
    keepFocusIn(this.book, e);
  }
  private render(): void {
    const actions = this.actions;
    if (!actions) return;
    const seen = this.options.seen(),
      at = this.spreads[this.index],
      focused =
        document.activeElement instanceof HTMLElement &&
        this.spread.contains(document.activeElement)
          ? document.activeElement.dataset.key
          : undefined;
    this.undoer.disabled = !actions.canUndo();
    this.tabs.replaceChildren(
      ...SHELF_TABS.map((t) => {
        const p = shelfProgress(t.id, seen),
          b = button(
            'album-tab',
            `${t.name} ${p.found}/${p.total}`,
            `${t.name}, ${p.found} of ${p.total} found`,
          );
        if (t.id === at.tab) b.setAttribute('aria-current', 'page');
        b.addEventListener('click', () =>
          this.go(this.spreads.findIndex((s) => s.tab === t.id)),
        );
        return b;
      }),
    );
    this.prev.disabled = this.index === 0;
    this.next.disabled = this.index === this.spreads.length - 1;
    const name = SHELF_TABS.find((t) => t.id === at.tab)!.name,
      slots = shelf(at.tab, seen),
      p = shelfProgress(at.tab, seen),
      start = at.part * PER_PAGE * 2,
      cards: { canvas: HTMLCanvasElement; entry: CollectionEntry }[] = [];
    const pages = [0, 1].map((side) => {
      const page = el(
        'section',
        `album-page album-page-${side ? 'right' : 'left'}`,
      );
      page.setAttribute(
        'aria-label',
        `${name}, page ${at.part * 2 + side + 1}`,
      );
      if (side === 0)
        page.append(
          el(
            'h3',
            'album-page-title',
            `${name}${at.parts > 1 ? ` (${at.part + 1} of ${at.parts})` : ''}`,
          ),
          el('p', 'album-count', `${p.found} of ${p.total} found`),
        );
      const grid = el('div', 'album-grid');
      const from = start + side * PER_PAGE;
      for (const slot of slots.slice(from, from + PER_PAGE))
        grid.append(this.card(slot, actions, cards));
      page.append(grid);
      return page;
    });
    this.spread.replaceChildren(...pages);
    this.previews?.show(cards);
    if (focused)
      this.spread
        .querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`)
        ?.focus();
  }
  /** One card: something found (its model, whether it is in the tank, add and remove) or a gap. */
  private card(
    slot: ShelfSlot,
    actions: TankBookActions,
    cards: { canvas: HTMLCanvasElement; entry: CollectionEntry }[],
  ): HTMLElement {
    if (!slot.found) {
      const gap = el('div', 'album-card album-card-mystery');
      gap.setAttribute('aria-label', 'Not yet found');
      gap.append(
        el('span', 'album-mystery-mark', '?'),
        el('span', 'album-mystery-label', 'Not yet found'),
      );
      addHint(gap, slot.hint);
      return gap;
    }
    const card = el('article', 'album-card tank-card');
    card.setAttribute('aria-label', slot.name);
    if (slot.preview) {
      const canvas = el('canvas', 'album-card-model');
      canvas.width = CARD.w;
      canvas.height = CARD.h;
      canvas.setAttribute('aria-hidden', 'true');
      cards.push({ canvas, entry: slot.preview });
      card.append(canvas);
    } else card.append(el('div', 'album-card-model tank-card-blank'));
    card.append(el('h4', 'album-card-name', slot.name));
    const note = DESCRIPTIONS[slot.preview?.id ?? ''];
    if (slot.type === 'entry' && note)
      card.append(el('span', 'album-card-note', note));

    let placed: number,
      label: string,
      canAdd: boolean,
      reason: string | undefined,
      addText: string,
      removeText: string,
      add: () => void,
      remove: () => void;
    if (slot.type === 'item') {
      const room = actions.placeable(),
        kind = slot.kind;
      placed = actions.count(kind);
      label = placed
        ? `In your tank${placed > 1 ? ` · ${placed}` : ''}`
        : 'Not in your tank';
      canAdd = room.ok;
      reason = room.reason;
      addText = placed ? 'Place another' : 'Place in tank';
      removeText = 'Remove one';
      add = () => {
        // Placing happens in the water: the book closes and the swim resumes with the preview.
        this.close();
        actions.place(kind);
      };
      remove = () => (this.status.textContent = actions.removeOne(kind));
    } else {
      const entry = slot.entry,
        state = actions.tank.state(entry),
        fish = entry.tank?.slot === 'fish';
      placed = state?.placed ?? 0;
      label = fish
        ? `${placed} of ${state?.max ?? 0} in your tank`
        : state?.pending
          ? 'Arriving in your tank…'
          : state?.retry
            ? 'Waiting to arrive'
            : placed
              ? 'In your tank'
              : 'Not in your tank';
      canAdd = !!state?.canAdd && (fish || placed === 0 || !!state.retry);
      reason = state?.reason;
      addText = state?.retry ? 'Try again' : fish ? 'Add one' : 'Add to tank';
      removeText = fish ? 'Return one' : 'Return to sea';
      add = () => (this.status.textContent = actions.tank.add(entry));
      remove = () => (this.status.textContent = actions.tank.remove(entry));
    }
    card.classList.toggle('is-in-tank', placed > 0);
    card.append(el('span', `tank-card-state${placed ? ' is-in' : ''}`, label));
    const row = el('div', 'tank-card-actions'),
      addButton = button('album-action', addText, `${addText}: ${slot.name}`),
      removeButton = button(
        'album-action tank-card-remove',
        removeText,
        `${removeText}: ${slot.name}`,
      );
    addButton.dataset.key = `${slot.key}:add`;
    removeButton.dataset.key = `${slot.key}:remove`;
    addButton.disabled = !canAdd;
    removeButton.disabled = placed === 0;
    if (!canAdd && reason && placed === 0) addButton.title = reason;
    addButton.addEventListener('click', () => {
      add();
      if (this.open_) this.render();
    });
    removeButton.addEventListener('click', () => {
      remove();
      this.render();
    });
    row.append(addButton, removeButton);
    card.append(row);
    return card;
  }
  dispose(): void {
    this.close();
    this.abort.abort();
    this.root.remove();
  }
}
