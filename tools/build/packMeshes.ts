import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { type Plugin, transformWithOxc } from 'vite';
import {
  INDICES,
  PLANES,
  ROWS,
  ROWS_BY_DIFFERENCE,
  readList,
  type PackedList,
} from '../../src/assets/meshPack.ts';

/** The generated meshes that ship packed. Their sources stay as the art tools write them. */
export const PACKED_MESHES = [
  'src/environment/shared/coralMeshes.ts',
  'src/environment/shared/coralSeats.ts',
  'src/environment/shared/distantShapes.ts',
  'src/environment/shared/rockMeshes.ts',
  'src/environment/shared/vegetationMeshes.ts',
  'src/creatures/lowPoly/blender/octopusMeshes.ts',
  'src/creatures/lowPoly/blender/smallMeshes.ts',
  'src/creatures/lowPoly/blender/smallMeshesB7.ts',
  'src/creatures/lowPoly/blender/smallMeshesB8.ts',
  'src/fish/lowPoly/blender/fishMeshes.ts',
] as const;
/** Lists shorter than this stay as they are. */
const SHORTEST = 24;

function whole(to: number[], value: number): void {
  let n = value;
  while (n > 127) {
    to.push((n % 128) + 128);
    n = Math.floor(n / 128);
  }
  to.push(n);
}
const signed = (to: number[], n: number) =>
  whole(to, n < 0 ? -2 * n - 1 : 2 * n);
/** Each number's difference from the one `back` places before it. */
function differences(list: readonly number[], back: number): number[] {
  const out: number[] = [];
  list.forEach((n, i) =>
    signed(out, n - (back && i >= back ? list[i - back] : 0)),
  );
  return out;
}
/** All the xs, then the ys, then the zs, as differences. */
function planes(list: readonly number[]): number[] {
  const out: number[] = [];
  for (let axis = 0; axis < 3; axis++)
    for (let i = axis; i < list.length; i += 3)
      signed(out, list[i] - (i >= 3 ? list[i - 3] : 0));
  return out;
}
/** Triangle indices, counted back from the first not used yet; or undefined if they skip any. */
function indices(list: readonly number[]): number[] | undefined {
  const out: number[] = [];
  let next = 0;
  for (const n of list) {
    if (n < 0 || n > next) return undefined;
    whole(out, next - n);
    if (n === next) next++;
  }
  return out;
}
/** Every way a list can be written. */
function* codings(list: readonly number[]): Generator<[number, number[]]> {
  for (const back of [0, 1, 2, 3, 6, 9]) yield [back, differences(list, back)];
  const asIndices = indices(list);
  if (asIndices) yield [INDICES, asIndices];
  if (list.length % 3) return;
  yield [PLANES, planes(list)];
  const rows: number[] = [],
    which: number[] = [],
    known = new Map<string, number>();
  for (let i = 0; i < list.length; i += 3) {
    const row = list.slice(i, i + 3),
      name = row.join();
    let n = known.get(name);
    if (n === undefined) {
      known.set(name, (n = known.size));
      rows.push(...row);
    }
    which.push(n);
  }
  const head: number[] = [];
  whole(head, known.size);
  for (const [coding, written] of [
    [0, differences(rows, 0)],
    [3, differences(rows, 3)],
    [PLANES, planes(rows)],
  ] as const) {
    yield [ROWS + coding, [...head, ...written, ...(indices(which) ?? [])]];
    yield [
      ROWS_BY_DIFFERENCE + coding,
      [...head, ...written, ...differences(which, 1)],
    ];
  }
}
/** The bytes that download smallest for a list, or undefined if it has more decimals than fit. */
function packList(list: readonly number[]):
  | {
      bytes: number[];
      decimals: number;
      coding: number;
      negativeZeros: number;
    }
  | undefined {
  let decimals = 0;
  const scaled = () => list.map((n) => Math.round(n * 10 ** decimals) + 0);
  while (scaled().some((n, i) => n / 10 ** decimals !== list[i]))
    if (++decimals > 9) return undefined;
  let best: { bytes: number[]; coding: number; size: number } | undefined;
  for (const [coding, bytes] of codings(scaled())) {
    const size = deflateRawSync(Uint8Array.from(bytes)).length;
    if (!best || size < best.size) best = { bytes, coding, size };
  }
  if (!best) return undefined;
  const zeros = list.flatMap((n, i) => (Object.is(n, -0) ? [i] : []));
  zeros.forEach((at, i) => whole(best.bytes, at - (i ? zeros[i - 1] : 0)));
  return {
    bytes: best.bytes,
    decimals,
    coding: best.coding,
    negativeZeros: zeros.length,
  };
}

/** A module's exports, as the code that unpacks them. */
export function packModule(
  exports: Readonly<Record<string, unknown>>,
  runtime: string,
): string {
  const bytes: string[] = [];
  let packedAny = false;
  const pack = (value: unknown): unknown => {
    if (typeof value !== 'object' || value === null) return value;
    if (!Array.isArray(value))
      return Object.fromEntries(
        Object.entries(value).map(([k, v]) => [k, pack(v)]),
      );
    const numbers =
      value.length >= SHORTEST && value.every((n) => typeof n === 'number');
    const list = numbers ? packList(value) : undefined;
    if (!list) return value.map(pack);
    packedAny = true;
    const at: PackedList = [
      bytes.length,
      value.length,
      list.decimals,
      list.coding,
      list.negativeZeros,
    ];
    for (const b of list.bytes) bytes.push(String.fromCharCode(b));
    // Never ship a mesh that does not come back as it was.
    const [start, ...how] = at,
      own = bytes.slice(start).join('');
    if (readList(own, [0, ...how]).some((n, i) => !Object.is(n, value[i])))
      throw Error('A packed mesh does not unpack to itself');
    return { $: at };
  };
  const tables = Object.entries(exports).map(([name, value]) => {
    packedAny = false;
    const json = JSON.stringify(pack(value));
    return packedAny
      ? `export const ${name} = /* @__PURE__ */ read(${json});`
      : `export const ${name} = ${json};`;
  });
  return [
    `import { meshPack } from ${JSON.stringify(runtime)};`,
    `const read = /* @__PURE__ */ meshPack(${JSON.stringify(btoa(bytes.join('')))});`,
    ...tables,
  ].join('\n');
}

/** Ships the generated meshes packed, in the dev server and in every build. */
export function packMeshes(): Plugin {
  let root = '';
  const done = new Map<string, string>();
  return {
    name: 'pack-meshes',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
    },
    async transform(source, id) {
      // `?plain` is the module as written (the tests compare the two).
      if (!PACKED_MESHES.some((f) => id === resolve(root, f))) return;
      const key = createHash('sha256').update(source).digest('hex');
      let code = done.get(key);
      if (!code) {
        const { code: plain } = await transformWithOxc(source, id),
          exports = (await import(
            `data:text/javascript;base64,${Buffer.from(plain).toString('base64')}`
          )) as Record<string, unknown>;
        code = packModule(exports, resolve(root, 'src/assets/meshPack.ts'));
        done.set(key, code);
      }
      return { code, map: null };
    },
  };
}
