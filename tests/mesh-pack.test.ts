import { describe, expect, it } from 'vitest';
import { meshPack, readList } from '../src/assets/meshPack';
import { PACKED_MESHES, packModule } from '../tools/build/packMeshes';

/**
 * Model and performance pass: the generated meshes ship packed (`packMeshes`), and every number has
 * to come back as the art tool wrote it. The build itself refuses a mesh that does not.
 */
const load = (file: string, query = '') =>
  import(/* @vite-ignore */ `../${file}${query}`) as Promise<
    Record<string, unknown>
  >;
/** Read a packed module back without a bundler. */
function unpacked(code: string): Record<string, unknown> {
  const names: string[] = [],
    body = code
      .replace(/^import .*$/m, '')
      .replace(/^export const (\S+)/gm, (_, name: string) => {
        names.push(name);
        return `const ${name}`;
      });
  return Function(
    'meshPack',
    `${body}; return { ${names.join()} };`,
  )(meshPack) as Record<string, unknown>;
}

describe('generated meshes as shipped', () => {
  it.each(PACKED_MESHES)(
    '%s comes back number for number',
    async (file) => {
      const shipped = await load(file),
        plain = await load(file, '?plain');
      expect(Object.keys(shipped).sort()).toEqual(Object.keys(plain).sort());
      // Not the module as written, by accident.
      const packed = Object.keys(shipped).filter((name) => {
        const table = shipped[name];
        return (
          typeof table === 'object' &&
          table !== null &&
          Object.values(Object.getOwnPropertyDescriptors(table)).some(
            (d) => d.get,
          )
        );
      });
      expect(packed.length).toBeGreaterThan(0);
      // `toEqual` tells a negative zero from a zero.
      expect({ ...shipped }).toEqual({ ...plain });
      for (const name of packed)
        expect(Object.keys(shipped[name] as object)).toEqual(
          Object.keys(plain[name] as object),
        );
    },
    60000,
  );
  it('packs every kind of list exactly', () => {
    const wave = Array.from({ length: 90 }, (_, i) => Math.sin(i * 1.7)),
      lists = {
        whole: wave.map((n) => Math.round(n * 4000)),
        decimals: wave.map((n) => Math.round(n * 1e5) / 1e5),
        indices: Array.from(
          { length: 90 },
          (_, i) => (i % 3) + Math.floor(i / 9),
        ),
        rows: Array.from({ length: 90 }, (_, i) => [-7, 0.25, 9][i % 3]),
        zeros: wave.map((n, i) => (i % 4 ? Math.round(n * 9) : -0)),
        // Too fine to hold as whole numbers: left as it was written.
        fine: wave,
        short: [1, 2, 3],
      },
      source = {
        TABLE: { a: lists, b: { unit: 10, of: [0.5, -1] } },
        SIZES: { a: 3 },
      };
    const back = unpacked(packModule(source, 'runtime'));
    expect(back).toEqual(source);
    expect(Object.is((back.TABLE as typeof source.TABLE).a.zeros[0], -0)).toBe(
      true,
    );
  });
  it('unpacks a mesh once, when it is first asked for', () => {
    const read = meshPack(btoa('\x02\x04')),
      table = read({ mesh: { v: { $: [0, 2, 1, 0, 0] } } }) as {
        mesh: { v: number[] };
      };
    expect(Object.getOwnPropertyDescriptor(table, 'mesh')?.get).toBeDefined();
    expect(table.mesh.v).toEqual([0.1, 0.2]);
    expect(table.mesh).toBe(table.mesh);
    expect(Object.getOwnPropertyDescriptor(table, 'mesh')?.get).toBeUndefined();
    expect(readList('\x03', [0, 1, 0, 0, 0])).toEqual([-2]);
  });
});
