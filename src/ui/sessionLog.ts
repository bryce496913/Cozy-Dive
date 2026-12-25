/**
 * Astra A13: a play session's performance, for judging the game on a real phone or tablet. Kept
 * only while "Show frame time" is on, only on this device, and shown only in the details a player
 * may choose to copy.
 *
 * It answers what a two-second readout cannot: how each place runs, whether a long session slows
 * down (heat), how long each place takes to load the first time and again, and whether the
 * browser threw the page away part way (memory). No allocation per frame.
 */
export const SESSION_LOG = {
  /** Histogram: one bucket a millisecond, the last for anything longer. */
  buckets: 101,
  /** A frame this long is felt as a stutter (ms). */
  stutter: 50,
  /** Longer than this is a pause, not a frame (ms). */
  maxFrame: 5000,
  /** Minutes of play kept apart (two hours); later play joins the last. */
  minutes: 120,
  /** Seconds of play between saves of the summary. */
  save: 20,
  key: 'cozy-diver.session-log.v1',
} as const;

class Frames {
  readonly counts = new Uint32Array(SESSION_LOG.buckets);
  frames = 0;
  total = 0;
  stutters = 0;
  longest = 0;
  add(ms: number): void {
    this.counts[Math.min(SESSION_LOG.buckets - 1, Math.round(ms))]++;
    this.frames++;
    this.total += ms;
    if (ms >= SESSION_LOG.stutter) this.stutters++;
    if (ms > this.longest) this.longest = ms;
  }
  /** The frame time that this share of frames stays within (ms, to the bucket). */
  within(share: number): number {
    let left = Math.ceil(this.frames * share);
    for (let i = 0; i < this.counts.length; i++)
      if ((left -= this.counts[i]) <= 0) return i;
    return this.counts.length - 1;
  }
}
type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class SessionLog {
  private readonly places = new Map<string, Frames>();
  /** Per minute of play: frames and their total time. */
  private readonly minuteFrames = new Uint32Array(SESSION_LOG.minutes);
  private readonly minuteTotal = new Float64Array(SESSION_LOG.minutes);
  private readonly loads: { place: string; ms: number }[] = [];
  private played = 0;
  private sinceSave = 0;
  private readonly before: string | null;

  constructor(private readonly store?: SessionStore) {
    this.before = this.read();
  }
  /** One frame of play in `place` (ms since the last one; paused time is never passed in). */
  frame(place: string, ms: number): void {
    if (!(ms > 0) || ms > SESSION_LOG.maxFrame) return;
    let frames = this.places.get(place);
    if (!frames) this.places.set(place, (frames = new Frames()));
    frames.add(ms);
    const minute = Math.min(
      SESSION_LOG.minutes - 1,
      Math.floor(this.played / 60_000),
    );
    this.minuteFrames[minute]++;
    this.minuteTotal[minute] += ms;
    this.played += ms;
    this.sinceSave += ms;
    if (this.sinceSave < SESSION_LOG.save * 1000) return;
    this.sinceSave = 0;
    this.write();
  }
  /** `place` finished loading, `ms` after it was asked for. */
  loaded(place: string, ms: number): void {
    if (this.loads.length < 200) this.loads.push({ place, ms });
  }
  /** The page is being left on purpose: nothing was lost. */
  left(): void {
    try {
      this.store?.removeItem(SESSION_LOG.key);
    } catch {
      /* Storage unavailable: nothing was kept. */
    }
  }
  /** Back to the page after `left` (it was only set aside). */
  resumed(): void {
    if (this.played) this.write();
  }
  /** The summary, or null before there is anything to say. */
  text(): string | null {
    const lines = this.lines();
    if (this.before)
      lines.push(
        'The page closed unexpectedly last time. What it had recorded:',
        ...this.before.split('\n').map((l) => `  ${l}`),
      );
    return lines.length ? lines.join('\n') : null;
  }
  private lines(): string[] {
    if (!this.played && !this.loads.length) return [];
    const out = [`Played: ${(this.played / 60_000).toFixed(1)} min`];
    for (const [place, f] of this.places)
      out.push(
        `${place}: ${Math.round((1000 * f.frames) / f.total)} fps, half ${bucket(f.within(0.5))}, 95% ${bucket(f.within(0.95))}, ${f.stutters} stutters, longest ${Math.round(f.longest)} ms`,
      );
    const minutes: string[] = [];
    for (let i = 0; i < SESSION_LOG.minutes && this.minuteFrames[i]; i++)
      minutes.push(
        String(Math.round((1000 * this.minuteFrames[i]) / this.minuteTotal[i])),
      );
    if (minutes.length) out.push(`fps by minute: ${minutes.join(' ')}`);
    const byPlace = new Map<string, string[]>();
    for (const { place, ms } of this.loads) {
      const list = byPlace.get(place) ?? [];
      list.push((ms / 1000).toFixed(1));
      byPlace.set(place, list);
    }
    for (const [place, list] of byPlace)
      out.push(`${place} loaded in: ${list.join(', ')} s`);
    return out;
  }
  private read(): string | null {
    try {
      const text = this.store?.getItem(SESSION_LOG.key) ?? null;
      this.store?.removeItem(SESSION_LOG.key);
      return text && text.slice(0, 6000);
    } catch {
      return null;
    }
  }
  private write(): void {
    try {
      this.store?.setItem(SESSION_LOG.key, this.lines().join('\n'));
    } catch {
      /* Storage unavailable: the summary is still there to copy. */
    }
  }
}

/** A bucket as words: the last holds everything longer. */
const bucket = (ms: number): string =>
  ms === SESSION_LOG.buckets - 1 ? `over ${ms - 1} ms` : `within ${ms} ms`;

/** The tab's own storage (it survives the browser reloading the tab), when there is one. */
export function tabStore(): SessionStore | undefined {
  try {
    return sessionStorage;
  } catch {
    return undefined;
  }
}
