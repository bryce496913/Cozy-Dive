import { ENCOUNTERS } from '../config/encounters';
import { OUTER } from '../config/passage';
import {
  VISITING,
  WALL_VISITOR_IDS,
  type WallVisitorId,
} from '../config/visitors';
import type { Vec3 } from '../config/world';
import type { CruiseRoute } from './cruising';
import type { VisitRoll } from './visitRoll';

/**
 * v0.6 Pass 033: who comes along the outer reef's wall, and when. Pure (no rendering)
 * and allocation-free per frame, so it is tested without WebGL.
 */

/** A visitor drawn for this visit, and how long at the edge (s) before it comes. */
export interface PlannedVisitor {
  readonly id: WallVisitorId;
  readonly at: number;
}
/** Who comes along the wall this visit, soonest first: often two or three of them, or nobody. */
export function planVisitors(roll: VisitRoll): PlannedVisitor[] {
  return WALL_VISITOR_IDS.map((id) => ({
    id,
    at: roll.first(ENCOUNTERS.outerReef[id]),
  }))
    .filter((p) => p.at < Infinity)
    .sort((a, b) => a.at - b.at);
}

/** Whether the swimmer is at the wall's edge: near the lip, within the reef's swimmable width. */
export function atWallEdge(p: Readonly<Vec3>): boolean {
  const r = OUTER.reach;
  return (
    p.z < OUTER.dropOff.start + VISITING.near &&
    Math.abs(p.x) <= r.halfWidth + r.side
  );
}

/**
 * Where along `route` a visitor should start so that it is out of sight now and soon swims past
 * the eye: `lead` m before the route's closest point to the eye, and further back still until it
 * is at least `hidden` m away. Every point of the route closer than that is skipped, so it never
 * appears within sight.
 */
export function entryDistance(
  route: CruiseRoute,
  eye: Readonly<Vec3>,
  scratch: Vec3,
  lead: number = VISITING.lead,
  hidden: number = VISITING.hidden,
  step = 1,
): number {
  const far = (d: number) => {
    route.at(d, scratch);
    return Math.hypot(scratch.x - eye.x, scratch.y - eye.y, scratch.z - eye.z);
  };
  let closest = 0,
    best = Infinity;
  for (let d = 0; d < route.length; d += step) {
    const e = far(d);
    if (e < best) {
      best = e;
      closest = d;
    }
  }
  let d = closest - lead;
  for (let i = 0; i * step < route.length && far(d) < hidden; i++) d -= step;
  return ((d % route.length) + route.length) % route.length;
}
