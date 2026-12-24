import { describe, expect, it } from 'vitest';
import { SESSION_LOG, SessionLog } from '../src/ui/sessionLog';

const store = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  };
};
const play = (log: SessionLog, place: string, ms: number, seconds: number) => {
  for (let t = 0; t < seconds * 1000; t += ms) log.frame(place, ms);
};

describe('Astra A13 session log', () => {
  it('says nothing before there is anything to say', () => {
    expect(new SessionLog(store()).text()).toBeNull();
  });
  it('sums up each place, stutters included, and ignores pauses', () => {
    const log = new SessionLog();
    play(log, 'kelp', 20, 10);
    log.frame('kelp', 180);
    log.frame('kelp', SESSION_LOG.maxFrame + 1);
    log.frame('kelp', NaN);
    const line = log.text()!.split('\n')[1];
    expect(line).toBe(
      'kelp: 49 fps, half within 20 ms, 95% within 20 ms, 1 stutters, longest 180 ms',
    );
  });
  it('shows a session slowing down, minute by minute', () => {
    const log = new SessionLog();
    play(log, 'outer', 10, 60);
    play(log, 'outer', 20, 60);
    play(log, 'outer', 40, 60);
    expect(log.text()).toContain('fps by minute: 100 50 25');
  });
  it('lists first and repeat loads side by side', () => {
    const log = new SessionLog();
    log.loaded('ice', 9000);
    log.loaded('wreck', 8000);
    log.loaded('ice', 3100);
    expect(log.text()).toContain('ice loaded in: 9.0, 3.1 s');
  });
  it('keeps what it had if the browser throws the page away, but not if it is left', () => {
    const tab = store(),
      lost = new SessionLog(tab);
    play(lost, 'ice', 25, SESSION_LOG.save + 1);
    const next = new SessionLog(tab).text()!;
    expect(next).toContain('closed unexpectedly');
    expect(next).toContain('ice: 40 fps');
    // Reported once only.
    expect(new SessionLog(tab).text()).toBeNull();
    const left = new SessionLog(tab);
    play(left, 'ice', 25, SESSION_LOG.save + 1);
    left.left();
    expect(new SessionLog(tab).text()).toBeNull();
  });
  it('works with storage that refuses', () => {
    const no = () => {
      throw Error('denied');
    };
    const log = new SessionLog({ getItem: no, setItem: no, removeItem: no });
    play(log, 'cave', 25, SESSION_LOG.save + 1);
    log.left();
    expect(log.text()).toContain('cave: 40 fps');
  });
});
