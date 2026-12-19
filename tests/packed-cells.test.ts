import { describe, expect, it } from 'vitest';
import { PackedCells } from '../src/environment/shared/PackedCells';

/** A small seeded generator (mulberry32), so the pairs are the same every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** The packed lists, read back as a map. */
function unpack(cells: PackedCells, keys: Iterable<number>) {
  const out = new Map<number, number[]>();
  for (const key of keys) {
    const slot = cells.find(key);
    if (slot < 0) continue;
    out.set(key, [...cells.items.subarray(cells.start(slot), cells.end(slot))]);
  }
  return out;
}

describe('PackedCells: the surface grid in typed arrays', () => {
  it('holds the same cells and item lists, in order, as a Map of arrays (growing as it goes)', () => {
    const random = seeded(29),
      // A pool of keys up to about 2^36 (both halves of the hash in play), drawn with many repeats.
      pool = Array.from({ length: 3000 }, () => Math.floor(random() * 2 ** 36)),
      pairs: [number, number][] = Array.from({ length: 20_000 }, (_, i) => [
        pool[Math.floor(random() * pool.length)],
        i * 9,
      ]),
      reference = new Map<number, number[]>();
    for (const [key, item] of pairs) {
      const list = reference.get(key);
      if (list) list.push(item);
      else reference.set(key, [item]);
    }
    const cells = new PackedCells(4);
    for (const [key] of pairs) cells.count(key);
    cells.seal();
    for (const [key, item] of pairs) cells.put(key, item);
    cells.finish();
    expect(reference.size).toBeGreaterThan(1000);
    expect(pairs.length / reference.size).toBeGreaterThan(5);
    expect(cells.size).toBe(reference.size);
    expect(unpack(cells, reference.keys())).toEqual(reference);
    expect(cells.items.length).toBe(pairs.length);
    // A key never generated is not there.
    let absent = 2 ** 36 + 7;
    while (reference.has(absent)) absent++;
    expect(cells.find(absent)).toBe(-1);
  });

  it('finds nothing when empty, or before it is sealed', () => {
    const empty = new PackedCells();
    empty.seal();
    empty.finish();
    expect(empty.size).toBe(0);
    expect(empty.find(0)).toBe(-1);
    expect(empty.find(12345)).toBe(-1);
    const unsealed = new PackedCells();
    unsealed.count(5);
    expect(unsealed.find(5)).toBe(-1);
  });
});
