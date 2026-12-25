/**
 * Model and performance pass: how authored meshes ship. They are kept as readable lists of numbers
 * in the source (the art tools write them), but as text they were most of the first download and
 * had to be parsed before the first screen. The build packs each list (`tools/build/packMeshes.ts`)
 * and this reads it back, the same numbers exactly, when a mesh is first asked for.
 */

/**
 * Where a list is in the packed bytes, how many numbers, their decimals, how it is written, and how
 * many of its zeros are negative (where they are follows the numbers).
 */
export type PackedList = readonly [
  offset: number,
  count: number,
  decimals: number,
  coding: number,
  negativeZeros: number,
];
/** Codings: a difference from the number `coding` places back (0: the number itself), or: */
export const PLANES = 10;
export const INDICES = 11;
/** Rows of three listed once, then which row each is: this plus the rows' coding. */
export const ROWS = 20;
/** The same, with the row numbers as differences rather than as `INDICES`. */
export const ROWS_BY_DIFFERENCE = 40;

/** Reads the packed bytes (held as text, a byte a character). */
class Reader {
  private readonly bytes: string;
  private at: number;
  constructor(bytes: string, at: number) {
    this.bytes = bytes;
    this.at = at;
  }
  /** A number of seven bits a byte, lowest first. */
  whole(): number {
    let n = 0,
      place = 1;
    for (;;) {
      const b = this.bytes.charCodeAt(this.at++);
      if (b < 128) return n + b * place;
      n += (b - 128) * place;
      place *= 128;
    }
  }
  signed(): number {
    const n = this.whole();
    return n % 2 ? -(n + 1) / 2 : n / 2;
  }
  list(count: number, coding: number): number[] {
    const out = new Array<number>(count).fill(0);
    if (coding >= ROWS) {
      const different = coding >= ROWS_BY_DIFFERENCE,
        rows = this.list(
          this.whole() * 3,
          coding - (different ? ROWS_BY_DIFFERENCE : ROWS),
        ),
        which = this.list(count / 3, different ? 1 : INDICES);
      for (let i = 0; i < count; i++)
        out[i] = rows[which[Math.floor(i / 3)] * 3 + (i % 3)];
    } else if (coding === INDICES) {
      // Counted back from the first index not used yet: near ones, and new ones, are small.
      let next = 0;
      for (let i = 0; i < count; i++) {
        const v = (out[i] = next - this.whole());
        if (v === next) next++;
      }
    } else if (coding === PLANES) {
      for (let axis = 0; axis < 3; axis++)
        for (let i = axis, last = 0; i < count; i += 3)
          out[i] = last += this.signed();
    } else
      for (let i = 0; i < count; i++)
        out[i] = this.signed() + (coding && i >= coding ? out[i - coding] : 0);
    return out;
  }
}
/** One packed list, as the numbers it was written from. */
export function readList(
  bytes: string,
  [offset, count, decimals, coding, negativeZeros]: PackedList,
): number[] {
  const reader = new Reader(bytes, offset),
    list = reader.list(count, coding);
  // A whole number over a power of ten is exactly the decimal as it was written.
  const unit = 10 ** decimals;
  if (decimals) for (let i = 0; i < count; i++) list[i] /= unit;
  for (let i = 0, at = 0; i < negativeZeros; i++)
    list[(at += reader.whole())] = -0;
  return list;
}

/** A value with its long lists packed: `{ $: PackedList }` stands for each. */
type Packed =
  | string
  | number
  | boolean
  | null
  | readonly Packed[]
  | { readonly [key: string]: Packed };
const isList = (value: object): value is { readonly $: PackedList } =>
  '$' in value;
function unpack(value: Packed, bytes: string): unknown {
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) return value.map((v: Packed) => unpack(v, bytes));
  if (isList(value)) return readList(bytes, value.$);
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, unpack(v, bytes)]),
  );
}
/** A module's packed bytes, and its tables of meshes, each unpacked when first asked for. */
export function meshPack(base64: string) {
  const bytes = atob(base64);
  return (packed: { readonly [key: string]: Packed }): object => {
    const table = {};
    for (const [key, value] of Object.entries(packed))
      Object.defineProperty(table, key, {
        enumerable: true,
        configurable: true,
        get() {
          const mesh = unpack(value, bytes);
          Object.defineProperty(table, key, { enumerable: true, value: mesh });
          return mesh;
        },
      });
    return table;
  };
}
