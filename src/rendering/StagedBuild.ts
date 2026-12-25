/**
 * v0.6 Pass 046 review: building a world a piece at a time. A world's environment, kelp, dressing and so
 * on each take tens to a hundred milliseconds or more to generate; built together in one frame
 * they stall the swimmer for several hundred milliseconds as they near a passage. Built one piece
 * per frame (`Staging.step`), each frame carries only one piece. The time each piece took is kept
 * (`BuildStats`) so the cost can be measured, and building stops early if the world is no longer
 * wanted.
 */
export interface BuildStats {
  /** Milliseconds each piece took to build, by name, and the longest of them. */
  readonly pieces: Record<string, number>;
  longest: number;
  total: number;
}
/** Wait for the next frame (or, without one, the next turn of the event loop). */
export type FrameWait = () => Promise<void>;
export const nextFrame: FrameWait = () =>
  new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function')
      requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });
/** How long after a frame begins small pieces of building may still join it (ms). */
export const SPARE_MS = 5;
let frameBegan = -Infinity;
/**
 * The next frame, or this one while it has hardly been used. Model and performance pass: half of a
 * place's load was spent waiting, a whole frame after every piece, however small. The long pieces
 * still get a frame each.
 */
export const spareFrame: FrameWait = async () => {
  if (performance.now() - frameBegan < SPARE_MS) return;
  await nextFrame();
  frameBegan = performance.now();
};
/** Builds right away, without waiting (the synchronous default). */
export const noWait: FrameWait = () => Promise.resolve();

export class Staging {
  readonly stats: BuildStats = { pieces: {}, longest: 0, total: 0 };
  private readonly built: { dispose(): void }[] = [];
  constructor(
    private readonly frame: FrameWait,
    private readonly wanted: () => boolean,
  ) {}
  /** Record work performed by an async sub-builder between its own frame yields. */
  record(name: string, milliseconds: number): void {
    this.stats.pieces[name] = milliseconds;
    this.stats.longest = Math.max(this.stats.longest, milliseconds);
    this.stats.total += milliseconds;
  }
  /**
   * Wait a frame, then build one piece and time it. Throws `Staging.cancelled` (disposing every
   * piece built so far) if the world is no longer wanted.
   */
  async step<T extends { dispose(): void }>(
    name: string,
    make: () => T,
  ): Promise<T> {
    await this.frame();
    if (!this.wanted()) this.cancel();
    const t0 = performance.now(),
      piece = make(),
      ms = performance.now() - t0;
    this.built.push(piece);
    this.record(name, ms);
    return piece;
  }
  /** Built synchronously (for a plain value without disposal). */
  async value<T>(name: string, make: () => T): Promise<T> {
    await this.frame();
    if (!this.wanted()) this.cancel();
    const t0 = performance.now(),
      v = make(),
      ms = performance.now() - t0;
    this.record(name, ms);
    return v;
  }
  /**
   * Build one piece from steps that yield (see `attachEnvironmentSteps`), waiting a frame at each
   * `yield`, so a long placement spreads over many frames instead of holding one. Its total time
   * is recorded under `name`, and `longest` takes its longest slice (what one frame carried).
   * Stopped (its `finally` run) if the world is no longer wanted.
   */
  async run<T extends { dispose(): void }>(
    name: string,
    steps: Generator<void, T>,
  ): Promise<T> {
    let total = 0,
      longest = 0;
    for (;;) {
      await this.frame();
      if (!this.wanted()) {
        // Thrown into the steps so their `finally` frees what they made.
        try {
          steps.throw(Staging.cancelled);
        } catch (error) {
          if (error !== Staging.cancelled) throw error;
        }
        this.cancel();
      }
      const t0 = performance.now(),
        next = steps.next(),
        ms = performance.now() - t0;
      total += ms;
      longest = Math.max(longest, ms);
      if (next.done) {
        if (!this.built.includes(next.value)) this.built.push(next.value);
        this.stats.pieces[name] = total;
        this.stats.longest = Math.max(this.stats.longest, longest);
        this.stats.total += total;
        return next.value;
      }
    }
  }
  private cancel(): never {
    for (const b of this.built.splice(0)) b.dispose();
    throw Staging.cancelled;
  }
  /** The world was let go while it was being built. */
  static readonly cancelled = new Error('World build cancelled');
}
