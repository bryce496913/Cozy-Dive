import { describe, expect, it } from 'vitest';
import { GROUND_PROFILES } from '../src/environment/ground/GroundProfile';
import { groundRelief } from '../src/environment/ground/GroundRelief';
import { groundTexels } from '../src/environment/ground/GroundSurface';

describe('the shared ground system', () => {
  it('keeps each area within its relief and is repeatable', () => {
    for (const p of Object.values(GROUND_PROFILES)) {
      // Rounded mound peaks reach about twice the mound height; bumps add their own.
      const limit = p.relief.mound.height * 2.1 + p.relief.bump.height + 1e-9;
      let low = Infinity,
        high = -Infinity;
      for (let x = -30; x <= 30; x += 0.7)
        for (let z = -60; z <= 0; z += 0.7) {
          const h = groundRelief(p.relief, x, z);
          expect(groundRelief(p.relief, x, z)).toBe(h);
          low = Math.min(low, h);
          high = Math.max(high, h);
        }
      expect(high).toBeLessThanOrEqual(limit);
      expect(low).toBeGreaterThanOrEqual(-limit);
      // It really is uneven.
      expect(high - low).toBeGreaterThan(p.relief.mound.height * 0.5);
    }
  });
  it('is flat where an area asks for no relief', () => {
    expect(groundRelief(GROUND_PROFILES.cave.relief, 3, -7, 0)).toBe(0);
  });
  it('makes the outer reef and wreck rougher than the tank, kelp and ice', () => {
    const r = (a: keyof typeof GROUND_PROFILES) =>
      GROUND_PROFILES[a].relief.mound.height;
    for (const rough of ['outer', 'wreck', 'cave'] as const)
      for (const smooth of ['tank', 'kelp', 'ice'] as const)
        expect(r(rough)).toBeGreaterThan(r(smooth));
  });
  it('builds each sand texture with its scatter (pebbles, stones, sea glass)', () => {
    const plain = groundTexels(
        { ...GROUND_PROFILES.ice.surface, seaGlass: undefined },
        67,
        128,
      ),
      glass = groundTexels(GROUND_PROFILES.ice.surface, 67, 128);
    // Sea glass is smoother than sand.
    const smoothest = (t: typeof plain) => Math.min(...t.roughness);
    expect(smoothest(glass)).toBeLessThan(smoothest(plain));
    // Deterministic per seed.
    expect(groundTexels(GROUND_PROFILES.ice.surface, 67, 128).colour).toEqual(
      glass.colour,
    );
  });
});
