import type { SwimmingFeel } from '../config/world';
import { FIELD_OF_VIEW } from '../rendering/fieldOfView';
import type { GraphicsDetail } from '../rendering/graphicsDetail';
export interface Settings {
  swimmingFeel: SwimmingFeel;
  sensitivity: number;
  speed: number;
  reducedMotion: boolean;
  audioEnabled: boolean;
  masterVolume: number;
  /** Pass 022: an unobtrusive frame-time readout, for measuring performance (off by default). */
  frameTime: boolean;
  /** v0.6 Pass 057: degrees added to the designed field of view (comfort). */
  fieldOfView: number;
  /** v0.6 Pass 057: moving the mouse up looks down. */
  invertLook: boolean;
  /** v0.6 Pass 059: full detail (default) or lighter (a lower resolution cap). */
  graphics: GraphicsDetail;
}
export interface SettingsStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
/**
 * Pass 019 playtests slowed swimming twice: v3 stores speeds at 60% of the v1 scale. Older saves
 * are migrated on first load, keeping their place on the slider.
 */
export const SETTINGS_KEY = 'cozy-diver.settings.v3';
/** Earlier keys, newest first, with the factor that maps their speed onto the current scale. */
export const LEGACY_SETTINGS = [
  { key: 'cozy-diver.settings.v2', speedScale: 0.75 },
  { key: 'cozy-diver.settings.v1', speedScale: 0.6 },
] as const;
/**
 * Default 2.8 -> 1.68 m/s and maximum 5 -> 3 m/s relative to v1. The slider grid (0.06 m/s
 * steps from 0.6) is exactly the original 0.1 grid from 1 m/s scaled by 0.6.
 */
export const SWIM_SPEED = {
  min: 0.6,
  max: 3,
  step: 0.06,
  default: 1.68,
} as const;
/**
 * Beta playtest defaults: relaxed swimming and 1.40x look sensitivity. Desktop starts at full
 * graphics detail; touch-only devices start lighter (see `defaultSettings`).
 */
export const DEFAULT_SETTINGS: Settings = {
  swimmingFeel: 'relaxed',
  sensitivity: 1.4,
  speed: SWIM_SPEED.default,
  reducedMotion: false,
  audioEnabled: true,
  masterVolume: 0.3,
  frameTime: false,
  fieldOfView: FIELD_OF_VIEW.default,
  invertLook: false,
  graphics: 'full',
};
/**
 * The defaults for this device. Beta playtest: phones ran out of memory on full detail and the
 * page reloaded; on lighter detail every area could be explored, so touch-only devices start
 * there. A saved choice always wins.
 */
export function defaultSettings(touchOnly = false): Settings {
  return touchOnly
    ? { ...DEFAULT_SETTINGS, graphics: 'lighter' }
    : { ...DEFAULT_SETTINGS };
}
const numberInRange = (
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
export function validateSettings(
  value: unknown,
  defaults: Settings = DEFAULT_SETTINGS,
): Settings {
  const data =
    value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : {};
  return {
    swimmingFeel:
      data.swimmingFeel === 'relaxed' ||
      data.swimmingFeel === 'natural' ||
      data.swimmingFeel === 'responsive'
        ? data.swimmingFeel
        : defaults.swimmingFeel,
    sensitivity: numberInRange(
      data.sensitivity,
      0.25,
      2.5,
      defaults.sensitivity,
    ),
    speed: numberInRange(
      data.speed,
      SWIM_SPEED.min,
      SWIM_SPEED.max,
      defaults.speed,
    ),
    audioEnabled:
      typeof data.audioEnabled === 'boolean'
        ? data.audioEnabled
        : defaults.audioEnabled,
    masterVolume: numberInRange(data.masterVolume, 0, 1, defaults.masterVolume),
    reducedMotion:
      typeof data.reducedMotion === 'boolean'
        ? data.reducedMotion
        : defaults.reducedMotion,
    frameTime:
      typeof data.frameTime === 'boolean' ? data.frameTime : defaults.frameTime,
    fieldOfView: Math.round(
      numberInRange(
        data.fieldOfView,
        FIELD_OF_VIEW.min,
        FIELD_OF_VIEW.max,
        defaults.fieldOfView,
      ),
    ),
    invertLook:
      typeof data.invertLook === 'boolean'
        ? data.invertLook
        : defaults.invertLook,
    graphics:
      data.graphics === 'lighter' || data.graphics === 'full'
        ? data.graphics
        : defaults.graphics,
  };
}
export function loadSettings(
  store: SettingsStore,
  prefersReducedMotion = false,
  touchOnly = false,
): Settings {
  const defaults = defaultSettings(touchOnly);
  try {
    const saved = store.getItem(SETTINGS_KEY);
    if (saved) return validateSettings(JSON.parse(saved), defaults);
    for (const { key, speedScale } of LEGACY_SETTINGS) {
      const legacy = store.getItem(key);
      if (legacy)
        return migrateLegacy(JSON.parse(legacy), speedScale, defaults);
    }
    return { ...defaults, reducedMotion: prefersReducedMotion };
  } catch {
    return { ...defaults, reducedMotion: prefersReducedMotion };
  }
}
/** Older settings keep every preference; the swim speed keeps its place on the slower scale. */
function migrateLegacy(
  value: unknown,
  speedScale: number,
  defaults: Settings,
): Settings {
  const data =
    value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : {};
  const speed =
    typeof data.speed === 'number' && Number.isFinite(data.speed)
      ? Number((data.speed * speedScale).toFixed(4))
      : undefined;
  return validateSettings({ ...data, speed }, defaults);
}
export function saveSettings(
  store: SettingsStore,
  settings: Settings,
): boolean {
  try {
    store.setItem(SETTINGS_KEY, JSON.stringify(validateSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Pass 022: the office shows a one-time hint ("walk up to the tank…") until the player has dived
 * once. Stored apart from preferences; unavailable or corrupt storage just shows the hint again.
 */
export const DIVE_HINT_KEY = 'cozy-diver.dived.v1';
export function loadDived(store: SettingsStore): boolean {
  try {
    return store.getItem(DIVE_HINT_KEY) === '1';
  } catch {
    return false;
  }
}
export function saveDived(store: SettingsStore): boolean {
  try {
    store.setItem(DIVE_HINT_KEY, '1');
    return true;
  } catch {
    return false;
  }
}
