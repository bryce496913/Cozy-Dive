import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  TOUCH_HINTS,
  UNDO_WINDOW,
  placementView,
  type PlacementInputs,
} from '../src/catalog/touchPlacement';
import {
  TankCatalog,
  TANK_ITEMS,
  loadTank,
  saveTank,
  type PlacementContext,
} from '../src/catalog/catalog';

const base: PlacementInputs = {
  touch: true,
  editing: true,
  previewing: false,
  valid: false,
  ready: false,
  canUndo: false,
  time: 10,
  undoUntil: -Infinity,
};
const context: PlacementContext = {
  keepOut: [],
  routes: [],
  surface: () => 0,
};
const seen = TANK_ITEMS.map((i) => ({
  id: i.sighting,
  first: new Date(0).toISOString(),
}));
const store = () => {
  const values = new Map<string, string>();
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
  };
};
/** A model with a preview of `kind` aimed at open sand (valid in this context). */
function previewing(kind = TANK_ITEMS[0].kind) {
  const model = new TankCatalog([], context);
  expect(model.begin(kind, 'tank-touch')).toBe(true);
  model.aim({ x: 8, y: 0, z: 5 });
  return model;
}

describe('touch placement controls', () => {
  it('show nothing on desktop, while paused, or with no preview', () => {
    expect(
      placementView({ ...base, touch: false, previewing: true }).mode,
    ).toBe('none');
    expect(
      placementView({ ...base, editing: false, previewing: true }).mode,
    ).toBe('none');
    expect(placementView(base).mode).toBe('none');
  });
  it('show Place, Turn and Cancel with a preview, Place ready only when it fits', () => {
    const ready = placementView({
      ...base,
      previewing: true,
      valid: true,
      ready: true,
    });
    expect(ready).toEqual({
      mode: 'placing',
      placeReady: true,
      hint: TOUCH_HINTS.ready,
    });
    expect(
      placementView({ ...base, previewing: true, valid: true, ready: false }),
    ).toEqual({ mode: 'placing', placeReady: false, hint: TOUCH_HINTS.wait });
    expect(placementView({ ...base, previewing: true })).toEqual({
      mode: 'placing',
      placeReady: false,
      hint: TOUCH_HINTS.blocked,
    });
  });
  it('offer Undo for a short while after a placement, then hide', () => {
    const after = { ...base, canUndo: true, undoUntil: 10 + UNDO_WINDOW };
    expect(placementView(after)).toEqual({
      mode: 'undo',
      placeReady: false,
      hint: TOUCH_HINTS.placed,
    });
    expect(placementView({ ...after, time: 10 + UNDO_WINDOW }).mode).toBe(
      'none',
    );
    expect(placementView({ ...after, canUndo: false }).mode).toBe('none');
    // Pausing hides it at once (editing stops).
    expect(placementView({ ...after, editing: false }).mode).toBe('none');
  });
});

describe('the placement the touch buttons drive (same rules as F, R, Z)', () => {
  it('Turn changes the preview without placing', () => {
    const model = previewing();
    model.turn(1);
    expect(model.preview?.rotation).not.toBe(0);
    expect(model.items).toHaveLength(0);
  });
  it('Place places exactly one, however many taps follow', () => {
    const model = previewing();
    expect(model.valid).toBe(true);
    expect(model.place()).toBe(true);
    // The preview is gone: a second tap has nothing to place.
    expect(model.place()).toBe(false);
    expect(model.items).toHaveLength(1);
  });
  it('an invalid preview is never placed', () => {
    const model = new TankCatalog([], {
      ...context,
      // Everything here is kept clear (rock, channel or a fish route).
      keepOut: [
        {
          name: 'rock',
          min: { x: 0, y: -5, z: -3 },
          max: { x: 16, y: 5, z: 13 },
        },
      ],
    });
    model.begin(TANK_ITEMS[0].kind, 'tank-touch');
    model.aim({ x: 8, y: 0, z: 5 });
    expect(model.valid).toBe(false);
    expect(model.place()).toBe(false);
    expect(model.items).toHaveLength(0);
  });
  it('Cancel drops the preview and leaves the tank as it was', () => {
    const model = previewing();
    model.cancel();
    expect(model.preview).toBeNull();
    expect(model.items).toHaveLength(0);
    expect(model.canUndo).toBe(false);
  });
  it('Undo takes the placement back', () => {
    const model = previewing();
    model.place();
    expect(model.undo()).toBe(true);
    expect(model.items).toHaveLength(0);
  });
  it('a placement is saved and restored on reload', () => {
    const model = previewing(),
      s = store();
    model.place();
    expect(saveTank(s, model.items)).toBe(true);
    expect(loadTank(s, seen, context)).toEqual(model.items);
  });
});

describe('editor input rules', () => {
  const editor = readFileSync(
    new URL('../src/catalog/TankEditor.ts', import.meta.url),
    'utf8',
  );
  it('editing follows the engaged controls (touch included), not pointer lock alone', () => {
    expect(editor).toMatch(/this\.input\.engaged\?\.\(\) \?\?/);
    expect(
      readFileSync(
        new URL('../src/app/Application.ts', import.meta.url),
        'utf8',
      ),
    ).toMatch(/engaged: \(\) => this\.controls\?\.locked \?\? false/);
  });
  it('a mouse click places only with the mouse captured (never a tap’s compatibility event)', () => {
    const mousedown = editor.slice(editor.indexOf("'mousedown'"));
    expect(mousedown.slice(0, 400)).toContain(
      'document.pointerLockElement !== this.world.renderer.domElement',
    );
  });
});
