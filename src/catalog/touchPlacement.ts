/**
 * Mobile Pass 3: placing a decoration by touch. On a touch-only screen there is no F key or mouse
 * click, so while a decoration's preview is in the water a small group of buttons appears at the
 * bottom right: Place (the main action), Turn and Cancel. Right after a placement, an Undo button
 * stays for a few seconds. The preview still follows the centre of the view; the player aims it
 * by looking. Every action goes through the editor's own placement rules.
 */

/** Seconds an Undo button stays after a touch placement. */
export const UNDO_WINDOW = 8;

/** What the touch controls reflect, read from the editor each update. */
export interface PlacementInputs {
  /** A touch-only screen (the desktop keeps its keys and mouse). */
  readonly touch: boolean;
  /** Editing input applies: in the home aquarium, swimming, controls engaged. */
  readonly editing: boolean;
  /** A decoration's preview is in the water. */
  readonly previewing: boolean;
  /** The preview fits where it is (surface, rock, channel, capacity). */
  readonly valid: boolean;
  /** It fits and nothing is in the way right now (fish, visitors, the swimmer). */
  readonly ready: boolean;
  readonly canUndo: boolean;
  /** Editor time (s), and until when the Undo button stays after a placement. */
  readonly time: number;
  readonly undoUntil: number;
}

export interface PlacementView {
  /** `placing`: Place, Turn, Cancel. `undo`: just Undo. `none`: hidden. */
  readonly mode: 'placing' | 'undo' | 'none';
  /** Place would put it down now. */
  readonly placeReady: boolean;
  /** A short line for the hint: how to place, or why it cannot go here. */
  readonly hint: string;
}

export const TOUCH_HINTS = {
  ready: 'Look to aim · tap Place to set it down',
  wait: 'Wait for the fish to pass, then tap Place',
  blocked: 'Too close to rock or a fish route — look toward open sand',
  placed: 'Placed · Undo to take it back',
} as const;

const HIDDEN: PlacementView = { mode: 'none', placeReady: false, hint: '' };

/** What the touch placement controls show for this state. */
export function placementView(input: PlacementInputs): PlacementView {
  if (!input.touch || !input.editing) return HIDDEN;
  if (input.previewing)
    return {
      mode: 'placing',
      placeReady: input.ready,
      hint: input.ready
        ? TOUCH_HINTS.ready
        : input.valid
          ? TOUCH_HINTS.wait
          : TOUCH_HINTS.blocked,
    };
  if (input.canUndo && input.time < input.undoUntil)
    return { mode: 'undo', placeReady: false, hint: TOUCH_HINTS.placed };
  return HIDDEN;
}

export interface PlacementActions {
  place(): void;
  turn(): void;
  cancel(): void;
  undo(): void;
}

function control(
  className: string,
  text: string,
  label: string,
): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  // `touch-button`: the touch look and thumb pad never adopt a finger pressing it.
  b.className = `touch-button ${className}`;
  b.textContent = text;
  b.setAttribute('aria-label', label);
  return b;
}

/** The on-screen buttons. Owned by the tank editor; removed with it. */
export class TouchPlacementControls {
  readonly root = document.createElement('div');
  private readonly place = control('placement-place', 'Place', 'Place it here');
  private readonly turn = control('placement-turn', '⟳', 'Turn it');
  private readonly cancel = control('placement-cancel', '×', 'Cancel placing');
  private readonly undo = control(
    'placement-undo',
    'Undo',
    'Undo the last change',
  );
  private shown: PlacementView = HIDDEN;

  constructor(
    host: HTMLElement,
    actions: PlacementActions,
    signal: AbortSignal,
  ) {
    this.root.className = 'touch-placement';
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Placing a decoration');
    this.root.hidden = true;
    const row = document.createElement('div');
    row.className = 'touch-placement-row';
    row.append(this.turn, this.undo, this.cancel);
    this.root.append(row, this.place);
    host.append(this.root);
    // `click` only: a tap sends one, and the compatibility mouse events that follow it are not
    // clicks, so nothing fires twice.
    const on = (b: HTMLButtonElement, act: () => void) =>
      b.addEventListener(
        'click',
        (e) => {
          e.stopPropagation();
          act();
        },
        { signal },
      );
    on(this.place, () => actions.place());
    on(this.turn, () => actions.turn());
    on(this.cancel, () => actions.cancel());
    on(this.undo, () => actions.undo());
    // Presses stay with the buttons: never a look drag, a swipe or a click on the scene.
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation(), {
      signal,
    });
  }

  /** Show the controls for `view` (cheap when nothing changed). */
  render(view: PlacementView): void {
    if (
      view.mode === this.shown.mode &&
      view.placeReady === this.shown.placeReady
    )
      return;
    this.shown = view;
    this.root.hidden = view.mode === 'none';
    const placing = view.mode === 'placing';
    this.place.hidden = !placing;
    this.turn.hidden = !placing;
    this.cancel.hidden = !placing;
    this.undo.hidden = view.mode !== 'undo';
    this.place.setAttribute('aria-disabled', String(!view.placeReady));
    this.place.classList.toggle('is-blocked', !view.placeReady);
  }

  get mode(): PlacementView['mode'] {
    return this.shown.mode;
  }

  dispose(): void {
    this.root.remove();
  }
}
