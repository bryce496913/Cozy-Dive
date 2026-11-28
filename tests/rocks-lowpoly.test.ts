import { describe, expect, it } from 'vitest';
import { rockMaterial } from '../src/environment/shared/RockSurface';

/** Pass 024a: the shared faceted rock material. */
describe('Pass 024 rock material', () => {
  it('is flat-shaded, vertex-coloured and matte', () => {
    const m = rockMaterial(0xdfe6ea);
    expect(m.name).toBe('Pass024_rock');
    expect(m.flatShading).toBe(true);
    expect(m.vertexColors).toBe(true);
    expect(m.roughness).toBeCloseTo(0.92);
    expect(m.color.getHex()).toBe(0xdfe6ea);
    m.dispose();
  });
});
