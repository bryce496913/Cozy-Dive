import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  LEGACY_SETTINGS,
  SETTINGS_KEY,
  SWIM_SPEED,
  defaultSettings,
  loadSettings,
  saveSettings,
  validateSettings,
  type SettingsStore,
} from '../src/ui/settings';

function memoryStore(): SettingsStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}
describe('settings', () => {
  it('has safe defaults and honors system reduced motion on first visit', () => {
    expect(loadSettings(memoryStore())).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStore(), true).reducedMotion).toBe(true);
  });
  it.each([null, undefined, 'bad', [], 42])(
    'rejects invalid settings %s',
    (value) => {
      expect(validateSettings(value)).toEqual(DEFAULT_SETTINGS);
    },
  );
  it('clamps valid numeric values and rejects non-finite or wrong types', () => {
    expect(
      validateSettings({ speed: 100, sensitivity: -5, reducedMotion: true }),
    ).toEqual({
      speed: 3,
      sensitivity: 0.25,
      reducedMotion: true,
      swimmingFeel: 'relaxed',
      audioEnabled: true,
      masterVolume: 0.3,
      frameTime: false,
      fieldOfView: 0,
      invertLook: false,
      graphics: 'full',
    });
    expect(
      validateSettings({
        speed: NaN,
        sensitivity: Infinity,
        reducedMotion: 'false',
      }),
    ).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings({ speed: '4', sensitivity: null })).toEqual(
      DEFAULT_SETTINGS,
    );
  });
  it('round trips preferences and preserves an explicit reduced-motion choice', () => {
    const store = memoryStore(),
      settings = {
        ...DEFAULT_SETTINGS,
        speed: 2.4,
        sensitivity: 1.25,
        reducedMotion: false,
      };
    expect(saveSettings(store, settings)).toBe(true);
    expect(loadSettings(store, true)).toEqual(settings);
  });
  it('recovers from corrupt JSON', () => {
    const store = memoryStore();
    store.setItem(SETTINGS_KEY, '{broken');
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });
  it('works without storage permission', () => {
    const store: SettingsStore = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
    };
    expect(loadSettings(store, true)).toEqual({
      ...DEFAULT_SETTINGS,
      reducedMotion: true,
    });
    expect(saveSettings(store, DEFAULT_SETTINGS)).toBe(false);
  });
});

it('migrates old preferences and validates swimming feel', () => {
  const store = memoryStore();
  store.setItem(
    SETTINGS_KEY,
    JSON.stringify({ speed: 2.4, sensitivity: 1.4, reducedMotion: true }),
  );
  expect(loadSettings(store)).toEqual({
    speed: 2.4,
    sensitivity: 1.4,
    reducedMotion: true,
    swimmingFeel: 'relaxed',
    audioEnabled: true,
    masterVolume: 0.3,
    frameTime: false,
    fieldOfView: 0,
    invertLook: false,
    graphics: 'full',
  });
  for (const swimmingFeel of ['relaxed', 'natural', 'responsive'] as const) {
    expect(saveSettings(store, { ...DEFAULT_SETTINGS, swimmingFeel })).toBe(
      true,
    );
    expect(loadSettings(store).swimmingFeel).toBe(swimmingFeel);
  }
  for (const swimmingFeel of [null, 3, 'fast', {}, true])
    expect(validateSettings({ swimmingFeel }).swimmingFeel).toBe('relaxed');
});
describe('beta playtest defaults', () => {
  it('starts relaxed at 1.40x look sensitivity on every device', () => {
    for (const touchOnly of [false, true]) {
      const first = loadSettings(memoryStore(), false, touchOnly);
      expect(first.swimmingFeel).toBe('relaxed');
      expect(first.sensitivity).toBe(1.4);
    }
  });
  it('starts touch-only devices on lighter graphics and desktops on full', () => {
    expect(loadSettings(memoryStore()).graphics).toBe('full');
    expect(loadSettings(memoryStore(), false, true).graphics).toBe('lighter');
    expect(defaultSettings(true)).toEqual({
      ...DEFAULT_SETTINGS,
      graphics: 'lighter',
    });
    const denied: SettingsStore = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {},
    };
    expect(loadSettings(denied, false, true).graphics).toBe('lighter');
  });
  it('keeps a saved choice over the device default', () => {
    const store = memoryStore();
    saveSettings(store, {
      ...DEFAULT_SETTINGS,
      graphics: 'full',
      swimmingFeel: 'natural',
      sensitivity: 1,
    });
    expect(loadSettings(store, false, true)).toMatchObject({
      graphics: 'full',
      swimmingFeel: 'natural',
      sensitivity: 1,
    });
    // A save without a graphics choice takes the device default.
    store.setItem(SETTINGS_KEY, JSON.stringify({ speed: 1.2 }));
    expect(loadSettings(store, false, true).graphics).toBe('lighter');
    expect(loadSettings(store, false, false).graphics).toBe('full');
  });
});
it('swims at 60% of the v1 scale and migrates v1 and v2 saves onto it', () => {
  expect(DEFAULT_SETTINGS.speed).toBeCloseTo(2.8 * 0.6, 10);
  expect(SWIM_SPEED.max).toBeCloseTo(5 * 0.6, 10);
  const [v2, v1] = LEGACY_SETTINGS;
  // v1 (0.1 grid from 1 m/s) and v2 (0.08 grid from 0.8) land exactly on the 0.06 grid.
  for (const [legacy, old, expected] of [
    [v1, 1, 0.6],
    [v1, 2.8, 1.68],
    [v1, 5, 3],
    [v2, 0.8, 0.6],
    [v2, 2.24, 1.68],
    [v2, 4, 3],
  ] as const) {
    const store = memoryStore();
    store.setItem(
      legacy.key,
      JSON.stringify({ speed: old, sensitivity: 1.5, audioEnabled: false }),
    );
    const migrated = loadSettings(store);
    expect(migrated.speed).toBeCloseTo(expected, 10);
    const steps = (migrated.speed - SWIM_SPEED.min) / SWIM_SPEED.step;
    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-9);
    expect(migrated.sensitivity).toBe(1.5);
    expect(migrated.audioEnabled).toBe(false);
  }
  // The newest legacy key wins, and a current save is never scaled again.
  const both = memoryStore();
  both.setItem(v1.key, JSON.stringify({ speed: 5 }));
  both.setItem(v2.key, JSON.stringify({ speed: 2 }));
  expect(loadSettings(both).speed).toBeCloseTo(1.5, 10);
  saveSettings(both, { ...DEFAULT_SETTINGS, speed: 2.4 });
  expect(loadSettings(both).speed).toBe(2.4);
  expect(both.getItem(SETTINGS_KEY)).not.toBeNull();
});

describe('comfort settings (Pass 057)', () => {
  it('clamps the field of view to whole degrees within its range', () => {
    expect(validateSettings({ fieldOfView: 40 }).fieldOfView).toBe(16);
    expect(validateSettings({ fieldOfView: -40 }).fieldOfView).toBe(-8);
    expect(validateSettings({ fieldOfView: 5.6 }).fieldOfView).toBe(6);
    expect(validateSettings({ fieldOfView: 'wide' }).fieldOfView).toBe(0);
    expect(validateSettings({ fieldOfView: NaN }).fieldOfView).toBe(0);
  });
  it('keeps invert look only when it is a real boolean', () => {
    expect(validateSettings({ invertLook: true }).invertLook).toBe(true);
    expect(validateSettings({ invertLook: 'true' }).invertLook).toBe(false);
    expect(validateSettings({}).invertLook).toBe(false);
  });
  it('round-trips both through storage', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const s = { ...DEFAULT_SETTINGS, fieldOfView: 10, invertLook: true };
    expect(saveSettings(store, s)).toBe(true);
    expect(loadSettings(store)).toEqual(s);
  });
});
