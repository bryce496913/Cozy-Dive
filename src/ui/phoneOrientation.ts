/**
 * Phone pass: Cozy Diver is played sideways on phones. A web page cannot lock orientation on
 * iPhone (and only in full screen on Android), so portrait phones see a "turn your phone" screen
 * that covers the game and keeps it paused; on Android, entering also asks for full screen
 * locked to landscape. Tablets are comfortable either way and are left alone.
 */

/** A screen whose shorter side is below this (CSS px) is a phone, not a tablet. */
export const PHONE_SHORT_SIDE = 500;

/** Whether a touch-only screen of this size is a phone. */
export function isPhone(
  touchOnly: boolean,
  width: number,
  height: number,
): boolean {
  return touchOnly && Math.min(width, height) < PHONE_SHORT_SIDE;
}

/** Whether to ask the player to turn the phone sideways. */
export function needsRotate(
  touchOnly: boolean,
  width: number,
  height: number,
): boolean {
  return isPhone(touchOnly, width, height) && height > width;
}

/** The parts of the browser the landscape request needs (absent ones are skipped). */
export interface LandscapeApi {
  requestFullscreen?: (options?: { navigationUI?: 'hide' }) => Promise<void>;
  lock?: (orientation: 'landscape') => Promise<void>;
}

/**
 * Ask for full screen, then lock to landscape (Android Chrome). Must be called from a tap. Every
 * failure is quiet: iPhone has neither, and the rotate screen still covers portrait.
 */
export async function requestLandscape(api: LandscapeApi): Promise<boolean> {
  try {
    if (!api.requestFullscreen || !api.lock) return false;
    await api.requestFullscreen({ navigationUI: 'hide' });
    await api.lock('landscape');
    return true;
  } catch {
    return false;
  }
}

/** The real browser's landscape API. */
export function browserLandscapeApi(): LandscapeApi {
  const root = document.documentElement,
    orientation = screen.orientation as
      | (ScreenOrientation & { lock?: (o: 'landscape') => Promise<void> })
      | undefined;
  return {
    requestFullscreen:
      typeof root.requestFullscreen === 'function'
        ? (options) => root.requestFullscreen(options)
        : undefined,
    lock:
      typeof orientation?.lock === 'function'
        ? (o) => orientation.lock!(o)
        : undefined,
  };
}

/**
 * The "turn your phone" screen. Shown over everything while a touch-only phone is in portrait;
 * `onPortrait` fires each time it appears (the application pauses). Owns its DOM and listeners.
 */
export class RotatePrompt {
  private readonly root: HTMLElement;
  private readonly abort = new AbortController();
  private shown = false;
  constructor(
    host: HTMLElement,
    private readonly touchOnly: boolean,
    private readonly onPortrait: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'rotate-prompt';
    this.root.setAttribute('role', 'alert');
    this.root.hidden = true;
    this.root.innerHTML =
      '<span class="rotate-phone" aria-hidden="true"></span><p class="rotate-title">Turn your phone sideways</p><p class="rotate-note">Cozy Diver is played in landscape. The water will be waiting.</p>';
    host.append(this.root);
    const options = { signal: this.abort.signal };
    window.addEventListener('resize', this.update, options);
    screen.orientation?.addEventListener?.('change', this.update, options);
    this.update();
  }
  /** Whether the rotate screen is showing (the game should not be entered). */
  get showing(): boolean {
    return this.shown;
  }
  private update = (): void => {
    const show = needsRotate(this.touchOnly, innerWidth, innerHeight);
    if (show === this.shown) return;
    this.shown = show;
    this.root.hidden = !show;
    if (show) this.onPortrait();
  };
  dispose(): void {
    this.abort.abort();
    this.root.remove();
  }
}
