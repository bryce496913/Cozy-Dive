import { describe, expect, it } from 'vitest';
import { CRUISE_SPECIES, CRUISING } from '../src/config/creatures';
import { OUTER } from '../src/config/passage';
import { SIGHTING } from '../src/discovery/journal';
import { SIDE_VISITORS } from '../src/environment/outer/SideVisitors';
import { WALL_VISITORS } from '../src/environment/outer/WallVisitors';

describe('Playtest: big animals loop past both side glasses', () => {
  it('has loops on the left and on the right, all outside the glass', () => {
    const sides = SIDE_VISITORS.map((g) => Math.sign(g.waypoints[0].x));
    expect(sides).toContain(-1);
    expect(sides).toContain(1);
    for (const g of SIDE_VISITORS)
      for (const p of g.waypoints)
        expect(Math.abs(p.x)).toBeGreaterThan(OUTER.glass.halfWidth + 2);
  });
  it('stays clear of the wall visitors out in front', () => {
    const front = Math.max(
      ...Object.values(WALL_VISITORS).flatMap((g) =>
        g.waypoints.map((p) => p.z),
      ),
    );
    for (const g of SIDE_VISITORS)
      for (const p of g.waypoints) expect(p.z).toBeGreaterThan(OUTER.glass.z);
    expect(front).toBeLessThan(OUTER.glass.z);
  });
  it('passes near enough to the swimmer at the glass to be noted in the album', () => {
    for (const g of SIDE_VISITORS) {
      const { radius } = CRUISE_SPECIES[g.species],
        // Where swimming eases to a hover beside the glass, a metre above the sand.
        x =
          Math.sign(g.waypoints[0].x) *
          (OUTER.reach.halfWidth + OUTER.reach.side),
        nearest = Math.min(
          ...g.waypoints.map((p) => Math.hypot(p.x - x, p.y - 1)),
        );
      expect(nearest, g.species).toBeLessThan(
        SIGHTING.distance + radius + CRUISING.sightReach,
      );
    }
  });
});
