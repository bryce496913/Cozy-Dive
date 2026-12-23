import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  addStrata,
  bedAt,
  bedHardness,
  bedRelief,
  carveStrata,
  PALETTE_STRATA,
  STRATA,
  STRATA_GLSL,
  strataRelief,
  type StrataName,
  type StrataStyle,
} from '../src/environment/shared/Strata';
import {
  ROCK_PALETTES,
  rockLibraryGeometry,
} from '../src/environment/shared/RockLibrary';
import { smoothNormals } from '../src/environment/shared/TerrainFacets';
import { addCaustics } from '../src/rendering/atmosphere/Caustics';

const NAMES = Object.keys(STRATA) as StrataName[];

/** A stone in place, about 3 m across, as the kelp boulders are. */
function stone(variant: number): THREE.BufferGeometry {
  const g = rockLibraryGeometry({
    family: (['boulder', 'layered', 'rounded', 'shelf'] as const)[variant % 4],
    variant,
    nonIndexed: true,
  });
  g.computeBoundingBox();
  const b = g.boundingBox!;
  g.scale(3 / (b.max.x - b.min.x), 3 / (b.max.x - b.min.x), 2.6);
  g.translate(7 + variant, 2, -12);
  return g;
}

/** The shader's own bedding functions, run here: GLSL this simple is nearly JavaScript. */
function shaderBedding(s: StrataStyle): {
  bed: (p: { x: number; y: number; z: number }) => number;
  relief: (row: number, f: number, hardness: number) => number[];
  hard: (row: number) => number;
} {
  const source = STRATA_GLSL.replace(/^uniform.*$|^varying.*$/gm, '')
    .replace(/^(?:float|vec2) (\w+)\(([^)]*)\)/gm, (_, name, args: string) => {
      const plain = args.replace(/(?:float|vec3) /g, '');
      return `function ${name}(${plain})`;
    })
    .replace(/\b(?:float|vec2) (\w+) =/g, 'let $1 =')
    .replace(/vec2\(/g, 'Array.of(');
  const build = new Function(
    'strataBeds',
    'strataFold',
    `const { sin, floor } = Math,
      fract = (v) => v - Math.floor(v),
      clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
      mix = (a, b, t) => a + (b - a) * t;
    ${source}
    return { bed: strataBed, relief: strataRelief, hard: strataHard01 };`,
  );
  return build(
    { x: 1 / s.bed, y: s.dip[0], z: s.dip[1], w: s.relief },
    { x: s.fold[0], y: (Math.PI * 2) / s.fold[1], z: s.joints[0], w: 1 },
  ) as ReturnType<typeof shaderBedding>;
}

describe('Astra A10: bedded stone', () => {
  it('only ever recedes, without a step between beds', () => {
    let last = bedRelief(-20);
    for (let b = -20; b < 20; b += 0.002) {
      const r = bedRelief(b);
      expect(r).toBeLessThanOrEqual(0);
      expect(r).toBeGreaterThanOrEqual(-1);
      expect(Math.abs(r - last)).toBeLessThan(0.05);
      last = r;
    }
  });

  it('has beds that differ, and that always climb with height', () => {
    const hard = Array.from({ length: 40 }, (_, k) => bedHardness(k - 20));
    expect(Math.min(...hard)).toBeLessThan(0.15);
    expect(Math.max(...hard)).toBeGreaterThan(0.85);
    for (const name of NAMES)
      for (let y = -10; y < 20; y += 0.05)
        expect(bedAt(STRATA[name], 3, y + 0.05, -20)).toBeGreaterThan(
          bedAt(STRATA[name], 3, y, -20),
        );
  });

  it('is the same bedding on the CPU as in the shader', () => {
    for (const name of NAMES) {
      const s = STRATA[name],
        gl = shaderBedding(s);
      for (let i = 0; i < 200; i++) {
        const p = {
            x: Math.sin(i * 1.7) * 25,
            y: Math.sin(i * 2.9) * 12,
            z: -30 + Math.cos(i * 1.3) * 28,
          },
          beds = gl.bed(p),
          row = Math.floor(beds),
          [relief, slope] = gl.relief(row, beds - row, gl.hard(row));
        expect(beds).toBeCloseTo(bedAt(s, p.x, p.y, p.z), 3);
        expect(relief).toBeCloseTo(strataRelief(s, p.x, p.y, p.z), 2);
        // The slope that lights the ledges is the profile's own.
        const e = 1e-5;
        if (beds - row > e && beds - row < 1 - e)
          expect(slope).toBeCloseTo(
            (bedRelief(beds + e) - bedRelief(beds - e)) / (2 * e),
            1,
          );
      }
    }
  });

  it('carves stone inward only, so nothing that swims past it loses room', () => {
    for (let variant = 0; variant < 8; variant++) {
      const before = stone(variant);
      smoothNormals(before);
      const cut = carveStrata(stone(variant), 'coast', 0.16),
        a = before.getAttribute('position'),
        n = before.getAttribute('normal'),
        b = cut.getAttribute('position'),
        from = new THREE.Vector3(),
        move = new THREE.Vector3(),
        normal = new THREE.Vector3(),
        welded = new Map<string, string>();
      let deepest = 0;
      for (let i = 0; i < a.count; i++) {
        from.fromBufferAttribute(a, i);
        move.fromBufferAttribute(b, i).sub(from);
        normal.fromBufferAttribute(n, i);
        const out = move.dot(normal);
        expect(out).toBeLessThanOrEqual(1e-5);
        expect(move.length()).toBeLessThanOrEqual(0.1601);
        // Straight along the normal: it never slides sideways into something else.
        expect(move.addScaledVector(normal, -out).length()).toBeLessThan(1e-4);
        deepest = Math.min(deepest, out);
        // Corners that met still meet (no cracks).
        const key = from
            .toArray()
            .map((v) => v.toFixed(4))
            .join(),
          to = [b.getX(i), b.getY(i), b.getZ(i)]
            .map((v) => v.toFixed(3))
            .join(),
          first = welded.get(key);
        if (first === undefined) welded.set(key, to);
        else {
          const f = first.split(',').map(Number),
            t = to.split(',').map(Number);
          expect(
            Math.hypot(f[0] - t[0], f[1] - t[1], f[2] - t[2]),
          ).toBeLessThan(0.003);
        }
      }
      expect(deepest).toBeLessThan(-0.05);
      expect(cut.getAttribute('position').count).toBe(a.count);
    }
  });

  it('gives every stone palette a geology', () => {
    for (const p of Object.keys(
      ROCK_PALETTES,
    ) as (keyof typeof ROCK_PALETTES)[])
      expect(STRATA[PALETTE_STRATA[p]]).toBeDefined();
  });

  it('shares one program between worlds, keeps other effects, and is added once', () => {
    const shader = () => ({
        uniforms: {} as Record<string, THREE.IUniform>,
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader,
      }),
      compile = (m: THREE.MeshStandardMaterial) => {
        const s = shader();
        m.onBeforeCompile(
          s as THREE.WebGLProgramParametersWithUniforms,
          undefined as unknown as THREE.WebGLRenderer,
        );
        return s;
      },
      reef = addStrata(new THREE.MeshStandardMaterial(), 'reef'),
      cave = addStrata(new THREE.MeshStandardMaterial(), 'cave');
    expect(reef.customProgramCacheKey()).toBe(cave.customProgramCacheKey());
    const a = compile(reef),
      b = compile(cave);
    expect(a.fragmentShader).toBe(b.fragmentShader);
    expect(a.uniforms.strataBeds.value).not.toEqual(
      b.uniforms.strataBeds.value,
    );

    const hook = reef.onBeforeCompile;
    addStrata(reef, 'cave');
    expect(reef.onBeforeCompile).toBe(hook);

    addCaustics(reef, {
      strength: 1,
      scale: 1,
      speed: 1,
      fullAbove: 1,
      noneBelow: 0,
      fadeDistance: 10,
      color: 0xffffff,
    });
    const lit = compile(reef);
    expect(lit.uniforms.causticTime).toBeDefined();
    expect(lit.uniforms.strataBeds).toBeDefined();
    expect(lit.fragmentShader).toContain('strataProfile');
    expect(lit.vertexShader.match(/vStrataPosition = /g)).toHaveLength(1);

    // A clone does not carry the shader, so it is given it anew.
    const clone = cave.clone();
    expect(clone.customProgramCacheKey()).not.toContain('strata');
    addStrata(clone, 'cave');
    expect(clone.customProgramCacheKey()).toContain('strata');
  });
});
