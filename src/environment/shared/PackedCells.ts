/**
 * Cell → item lists packed into typed arrays, for the surface-placement grid.
 *
 * Why: `SurfaceQuery` files every support triangle into a 0.25 m grid. Held as
 * `Map<number, number[]>`, under the ice that grid was about 220 MB of live JavaScript objects
 * (a boxed array per cell) while the gardens were attached, which pushed Safari on iPhone towards
 * the memory limit where it reloads the tab. Packed here, the same lists are a few flat arrays.
 *
 * Built in two passes over the same (key, item) sequence:
 * 1. `count(key)` for every pair, then `seal()`;
 * 2. `put(key, item)` for every pair, then `finish()`.
 * Each cell's items keep the order they were put in. Read with `find`, `start`, `end` and `items`.
 *
 * Keys are non-negative integers below 2^53, as made by `cellKey`.
 */
export class PackedCells {
  private keys: Float64Array;
  private counts: Int32Array;
  private mask: number;
  private used = 0;
  private offsets = new Int32Array(1);
  private fill = new Int32Array(0);
  items = new Int32Array(0);
  private sealed = false;

  constructor(capacity = 1024) {
    let size = 16;
    while (size < capacity * 2) size *= 2;
    this.keys = new Float64Array(size).fill(EMPTY);
    this.counts = new Int32Array(size);
    this.mask = size - 1;
  }

  /** The number of distinct cells. */
  get size(): number {
    return this.used;
  }

  /** First pass: note one more item for `key`. */
  count(key: number): void {
    let s = this.slot(key);
    if (this.keys[s] === EMPTY) {
      if ((this.used + 1) * 2 > this.keys.length) {
        this.grow();
        s = this.slot(key);
      }
      this.keys[s] = key;
      this.used++;
    }
    this.counts[s]++;
  }

  /** End the first pass: lay out each cell's run of items. */
  seal(): void {
    const n = this.keys.length,
      offsets = new Int32Array(n + 1);
    for (let s = 0; s < n; s++) offsets[s + 1] = offsets[s] + this.counts[s];
    this.offsets = offsets;
    this.fill = offsets.slice(0, n);
    this.items = new Int32Array(offsets[n]);
    this.sealed = true;
  }

  /** Second pass: file `item` under `key` (counted in the first pass). */
  put(key: number, item: number): void {
    this.items[this.fill[this.slot(key)]++] = item;
  }

  /** End the second pass: drop what only building needed. */
  finish(): void {
    this.fill = new Int32Array(0);
    this.counts = new Int32Array(0);
  }

  /** The slot holding `key`'s items, or -1 when there is no such cell. */
  find(key: number): number {
    if (!this.sealed || this.used === 0) return -1;
    const s = this.slot(key);
    return this.keys[s] === key ? s : -1;
  }

  /** The index in `items` of a slot's first item. */
  start(slot: number): number {
    return this.offsets[slot];
  }

  /** The index in `items` just past a slot's last item. */
  end(slot: number): number {
    return this.offsets[slot + 1];
  }

  /** Open addressing with linear probing: `key`'s slot, or the empty slot where it would go. */
  private slot(key: number): number {
    // `key | 0` is the low 32 bits exactly (a float remainder here was a third of a first load).
    const lo = key | 0,
      hi = (key - (lo >>> 0)) / TWO_32,
      keys = this.keys,
      mask = this.mask;
    // Astra A13: folded, because a product's low bits know nothing of the key's high ones: whole
    // columns of cells shared a slot, and every lookup walked a long run of them.
    let h = Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi | 0, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = (h ^ (h >>> 13)) & mask;
    while (keys[h] !== EMPTY && keys[h] !== key) h = (h + 1) & mask;
    return h;
  }

  /** Double the table and rehash (first pass only). */
  private grow(): void {
    const keys = this.keys,
      counts = this.counts,
      size = keys.length * 2;
    this.keys = new Float64Array(size).fill(EMPTY);
    this.counts = new Int32Array(size);
    this.mask = size - 1;
    for (let s = 0; s < keys.length; s++) {
      if (keys[s] === EMPTY) continue;
      const t = this.slot(keys[s]);
      this.keys[t] = keys[s];
      this.counts[t] = counts[s];
    }
  }
}

/** An empty slot's key (real keys are non-negative). */
const EMPTY = -1;
const TWO_32 = 2 ** 32;
