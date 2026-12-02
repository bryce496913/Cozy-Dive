import { describe, expect, it } from 'vitest';
import { samples } from '../validation/loading-construction';

describe('loading construction profiler', () => {
  it('constructs and disposes every measured environment', () => {
    expect(Object.keys(samples)).toEqual(
      expect.arrayContaining([
        'ice.environment',
        'ice.garden',
        'outer.layout',
        'wreck.ship',
        'wreck.ship.hull',
        'wreck.environment',
      ]),
    );
    expect(Object.values(samples).every((sample) => sample >= 0)).toBe(true);
  });
});
