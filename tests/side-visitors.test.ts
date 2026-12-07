import { describe, expect, it } from 'vitest';
import { OUTER } from '../src/config/passage';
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
});
