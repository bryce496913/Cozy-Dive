import { TANK_KEY } from '../catalog/catalog';
import { VISITING } from '../config/visitors';
import { JOURNAL_KEY } from '../discovery/journal';
import { DIVE_HINT_KEY } from '../ui/settings';
import { ONBOARDING_KEY } from '../ui/onboarding';

/**
 * Start a new game: every sighting, the tank's additions and visitors, and the first-visit hints
 * are wiped; settings (volume, sensitivity, motion) stay. The wipe is requested, then done on the
 * next load before anything reads or writes progress, so nothing still running on this page (a
 * sighting saved, a tank saved on the way out) can write the old game back.
 */
export const NEW_GAME_FLAG = 'cozy-diver.new-game';

/** Everything a new game forgets; settings keys are deliberately absent. */
export const PROGRESS_KEYS: readonly string[] = [
  JOURNAL_KEY,
  TANK_KEY,
  VISITING.storageKey,
  DIVE_HINT_KEY,
  ONBOARDING_KEY,
];

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Marks a new game to start on the next load. Returns false if storage is unavailable. */
export function requestNewGame(session: Store): boolean {
  try {
    session.setItem(NEW_GAME_FLAG, '1');
    return true;
  } catch {
    return false;
  }
}

/** On load: if a new game was requested, wipe the progress. Returns whether it did. */
export function startNewGameIfRequested(session: Store, local: Store): boolean {
  try {
    if (session.getItem(NEW_GAME_FLAG) !== '1') return false;
    // The request stays pending until every key is gone: if a removal fails partway, the next
    // load tries the whole wipe again rather than leaving a half-reset save.
    for (const key of PROGRESS_KEYS) local.removeItem(key);
    session.removeItem(NEW_GAME_FLAG);
    return true;
  } catch {
    return false;
  }
}

/** The "Start a new game" control and its confirmation, in the settings panel. */
export class NewGameControl {
  private readonly abort = new AbortController();
  private readonly button = document.createElement('button');
  private readonly confirmation = document.createElement('div');
  private readonly note = document.createElement('p');
  constructor(
    panel: HTMLElement,
    private readonly reload: () => void = () => location.reload(),
  ) {
    this.button.type = 'button';
    this.button.textContent = 'Start a new game';
    this.confirmation.hidden = true;
    this.confirmation.innerHTML =
      '<p>Forget every creature you have seen and restore the original tank? Your settings stay. This cannot be undone.</p><button type="button" data-confirm>Start again</button><button type="button" data-cancel>Keep my game</button><p class="status" role="status"></p>';
    // Beta: say plainly where progress lives, and that nothing backs it up.
    this.note.className = 'save-note';
    this.note.textContent =
      'Your sightings, tank and settings are saved only in this browser on this device. Clearing browser data, a private window or another browser starts afresh, and there is no backup.';
    panel.append(this.note, this.button, this.confirmation);
    const signal = this.abort.signal,
      cancel =
        this.confirmation.querySelector<HTMLButtonElement>('[data-cancel]')!,
      status = this.confirmation.querySelector<HTMLElement>('.status')!;
    this.button.addEventListener(
      'click',
      () => {
        this.confirmation.hidden = false;
        cancel.focus();
      },
      { signal },
    );
    cancel.addEventListener(
      'click',
      () => {
        this.confirmation.hidden = true;
        this.button.focus();
      },
      { signal },
    );
    this.confirmation.querySelector('[data-confirm]')!.addEventListener(
      'click',
      () => {
        if (requestNewGame(sessionStorage)) this.reload();
        else
          status.textContent =
            'Browser storage is unavailable, so there is no saved game to reset.';
      },
      { signal },
    );
  }
  dispose(): void {
    this.abort.abort();
    this.note.remove();
    this.button.remove();
    this.confirmation.remove();
  }
}
