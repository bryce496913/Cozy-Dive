import { describe, expect, it } from 'vitest';
import {
  NEW_GAME_FLAG,
  PROGRESS_KEYS,
  requestNewGame,
  startNewGameIfRequested,
} from '../src/progress/NewGame';
import { JOURNAL_KEY } from '../src/discovery/journal';
import { TANK_KEY } from '../src/catalog/catalog';

class Memory {
  readonly map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

describe('Start a new game', () => {
  it('wipes sightings and the tank on the next load, keeping settings', () => {
    const session = new Memory(),
      local = new Memory();
    local.setItem(JOURNAL_KEY, '{"version":1,"seen":[]}');
    local.setItem(TANK_KEY, '{}');
    local.setItem('cozy-diver.settings.v3', '{"volume":0.4}');
    expect(startNewGameIfRequested(session, local)).toBe(false);
    expect(local.getItem(JOURNAL_KEY)).not.toBeNull();
    expect(requestNewGame(session)).toBe(true);
    expect(session.getItem(NEW_GAME_FLAG)).toBe('1');
    expect(startNewGameIfRequested(session, local)).toBe(true);
    for (const key of PROGRESS_KEYS) expect(local.getItem(key)).toBeNull();
    expect(local.getItem('cozy-diver.settings.v3')).not.toBeNull();
    // Only once: the flag is consumed.
    local.setItem(JOURNAL_KEY, 'x');
    expect(startNewGameIfRequested(session, local)).toBe(false);
    expect(local.getItem(JOURNAL_KEY)).toBe('x');
  });
  it('keeps the request pending when the wipe fails partway, and finishes it next load', () => {
    const session = new Memory(),
      local = new Memory();
    for (const key of PROGRESS_KEYS) local.setItem(key, 'x');
    requestNewGame(session);
    const failing = PROGRESS_KEYS[2];
    const flaky = {
      getItem: (k: string) => local.getItem(k),
      setItem: (k: string, v: string) => local.setItem(k, v),
      removeItem: (k: string) => {
        if (k === failing) throw Error('quota');
        local.removeItem(k);
      },
    };
    expect(startNewGameIfRequested(session, flaky)).toBe(false);
    expect(session.getItem(NEW_GAME_FLAG)).toBe('1');
    expect(local.getItem(failing)).toBe('x');
    // Next load, storage works again: the whole wipe completes and only then is the flag cleared.
    expect(startNewGameIfRequested(session, local)).toBe(true);
    for (const key of PROGRESS_KEYS) expect(local.getItem(key)).toBeNull();
    expect(session.getItem(NEW_GAME_FLAG)).toBeNull();
  });
  it('tolerates unavailable storage', () => {
    const broken = {
      getItem: () => {
        throw Error('no');
      },
      setItem: () => {
        throw Error('no');
      },
      removeItem: () => {
        throw Error('no');
      },
    };
    expect(requestNewGame(broken)).toBe(false);
    expect(startNewGameIfRequested(broken, broken)).toBe(false);
  });
});
