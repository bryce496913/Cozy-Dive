import { ENCOUNTERS } from '../../config/encounters';
import { WRECK } from '../../config/wreck';
import type { Vec3 } from '../../config/world';
import type { VisitRoll } from '../../creatures/visitRoll';
import { createPose, type FishPose } from '../outer/PosedFish';

/**
 * A pod of bottlenose dolphins that now and then sweeps the length of the wreck's cavern, clear of
 * the ship, and is gone again (pure: no WebGL). Between passes the pod is away and hidden. Each
 * pass picks a lane beside the hull, a height, and the end farther from the swimmer to start from,
 * so the dolphins come out of the murk rather than appearing in front of them.
 */
export const DOLPHIN_POD = {
  count: 5,
  odds: ENCOUNTERS.shipwreck['bottlenose-dolphin'],
  /** Swimming speed (m/s), and how far beyond the cavern's ends a pass starts and finishes. */
  speed: 4.2,
  /** Lanes run the cavern's length this far either side of its middle (m), at these heights. */
  lane: [9, 15] as const,
  height: [6, 12] as const,
  /** Porpoising: rise and fall (m) and its rate (Hz), each dolphin on its own phase. */
  bob: 0.45,
  bobRate: 0.32,
  /** Model scale (a 2.5 m model). */
  scale: 1,
  /**
   * Pass 027D: the pod never swims into the rock in view. When the swimmer is within `watched` m
   * of the wall the pod is heading for, it turns `turnBefore` m short of that wall (a level
   * U-turn of radius `turnRadius`, out towards the cavern side) and swims back into the murk
   * along a lane beside its first, leaving by the far end, out of sight.
   */
  watched: 22,
  turnBefore: 8,
  turnRadius: 3,
} as const;

/** Each dolphin's place in the pod: behind the leader (m), beside it, above it. */
const FORMATION: readonly Vec3[] = [
  { x: 0, y: 0, z: 0 },
  { x: -1.6, y: 0.5, z: 1.4 },
  { x: -1.9, y: -0.4, z: -1.5 },
  { x: -3.4, y: 0.2, z: 0.4 },
  // The calf, tucked in close beside its mother.
  { x: -1.5, y: -0.1, z: 0.6 },
];

export type PodState = 'away' | 'passing';

export class DolphinPod {
  readonly poses: FishPose[] = Array.from(
    { length: DOLPHIN_POD.count },
    createPose,
  );
  state: PodState = 'away';
  /** Seconds until the next pass (Infinity: none this visit). */
  private wait = Infinity;
  private roll?: VisitRoll;
  private seed: number;
  private travelled = 0;
  private time = 0;
  private dir = -1;
  private x = 0;
  private y = 0;
  /** Distance along the first leg at which the pod turns (Infinity: no turn this pass). */
  private turnAt = Infinity;
  /** Which way across the cavern the turn swings (±1). */
  private side = 1;
  private readonly phase = new Float32Array(DOLPHIN_POD.count);
  private readonly start: number;
  private readonly end: number;

  constructor(seed = 51077) {
    this.seed = seed >>> 0 || 1;
    for (let i = 0; i < this.phase.length; i++)
      this.phase[i] = this.rand() * Math.PI * 2;
    const b = WRECK.bounds;
    this.start = b.min.z - 6;
    this.end = b.max.z + 6;
  }
  /** The swimmer has entered the wreck: the pod is away; this visit decides if it passes. */
  arrive(roll: VisitRoll): void {
    this.roll = roll;
    this.seed = roll.seed() || 1;
    this.state = 'away';
    this.wait = roll.first(DOLPHIN_POD.odds);
  }
  /** The leg towards the exit wall, as distance from the starting end to the turn. */
  private get turnDistance(): number {
    const b = WRECK.bounds;
    return b.max.z - DOLPHIN_POD.turnBefore - this.start;
  }
  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private between(r: readonly [number, number]): number {
    return r[0] + this.rand() * (r[1] - r[0]);
  }
  get present(): boolean {
    return this.state === 'passing';
  }
  /** The pass's length, end to end (m). */
  get length(): number {
    return this.end - this.start;
  }
  /** This pass's path length (m): one crossing, or out, a U-turn and back when watched. */
  get passLength(): number {
    return this.turnAt === Infinity
      ? this.length
      : 2 * this.turnAt + Math.PI * DOLPHIN_POD.turnRadius;
  }
  /** True when this pass turned back short of the far wall. */
  get turned(): boolean {
    return this.turnAt !== Infinity;
  }
  /**
   * A point `s` m along this pass's path (from the starting end) and its heading: x, z, and the
   * travel direction (dx, dz). Before the turn (or with none) it is the straight first leg.
   */
  private along(
    s: number,
    out: { x: number; z: number; dx: number; dz: number },
  ): void {
    const d = this.dir,
      r = DOLPHIN_POD.turnRadius,
      z0 = d > 0 ? this.start : this.end,
      turn = this.turnAt,
      arc = Math.PI * r;
    if (s <= turn) {
      out.x = this.x;
      out.z = z0 + d * s;
      out.dx = 0;
      out.dz = d;
      return;
    }
    const cx = this.x + this.side * r,
      cz = z0 + d * turn;
    if (s <= turn + arc) {
      // Swinging from the first lane (angle π from the turn's centre) to the second (0).
      const a = (s - turn) / r,
        ux = -Math.cos(a) * this.side,
        uz = Math.sin(a) * d;
      out.x = cx + ux * r;
      out.z = cz + uz * r;
      out.dx = Math.sin(a) * this.side;
      out.dz = Math.cos(a) * d;
      return;
    }
    out.x = cx + this.side * r;
    out.z = cz - d * (s - turn - arc);
    out.dx = 0;
    out.dz = -d;
  }
  /** Start a pass now, from the end of the cavern farther from `from` (for a harness too). */
  begin(from: Readonly<Vec3>): void {
    const mid = (this.start + this.end) / 2;
    // Swim away from the far end: the start is the end farther from the swimmer.
    this.dir = from.z > mid ? 1 : -1;
    const side = this.rand() < 0.5 ? -1 : 1;
    this.x = side * this.between(DOLPHIN_POD.lane);
    this.y = this.between(DOLPHIN_POD.height);
    this.side = side;
    this.turnAt = Infinity;
    this.travelled = 0;
    this.state = 'passing';
    this.place(0);
  }
  update(dt: number, reducedMotion: boolean, swimmer: Readonly<Vec3>): void {
    if (!(dt > 0)) return;
    const step = Math.min(dt, 0.1) * (reducedMotion ? 0.5 : 1);
    this.time += step;
    if (this.state === 'away') {
      this.wait -= step;
      if (this.wait <= 0) this.begin(swimmer);
      return;
    }
    const before = this.travelled;
    this.travelled += step * DOLPHIN_POD.speed;
    // Reaching the turn point: turn back if the swimmer is near enough to watch the exit wall.
    const at = this.turnDistance;
    if (before < at && this.travelled >= at && this.turnAt === Infinity) {
      const wall = this.dir > 0 ? WRECK.walls.nearZ : WRECK.walls.farZ;
      if (Math.abs(swimmer.z - wall) < DOLPHIN_POD.watched) this.turnAt = at;
    }
    // Done once the last dolphin is past the far end (of the cavern, or back where it began).
    if (this.travelled > this.passLength + 4) {
      this.state = 'away';
      this.wait = this.roll?.again(DOLPHIN_POD.odds) ?? Infinity;
      return;
    }
    this.place(step);
  }
  private readonly point = { x: 0, z: 0, dx: 0, dz: 0 };
  private place(step: number): void {
    const P = DOLPHIN_POD,
      t = this.time,
      w = Math.PI * 2 * P.bobRate,
      q = this.point;
    this.poses.forEach((p, i) => {
      const f = FORMATION[i % FORMATION.length],
        ph = this.phase[i],
        bob = Math.sin(w * t + ph);
      // Behind the leader (f.x < 0) along the path, beside it (f.z) across its heading.
      this.along(this.travelled + f.x, q);
      // Across the heading: the first leg's +x side keeps the formation as it was authored.
      const sx = q.dz * this.dir,
        sz = -q.dx * this.dir;
      p.position.x = q.x + f.z * this.dir * sx;
      p.position.y = this.y + f.y + P.bob * bob;
      p.position.z = q.z + f.z * this.dir * sz;
      // Head +X in the model: face the travel direction.
      p.yaw = Math.atan2(-q.dz, q.dx);
      // Nose follows the porpoising curve.
      p.pitch = 0.18 * Math.cos(w * t + ph);
      p.roll = 0;
      p.effort = Math.sin(t * 2.2 + ph) * 0.6;
      p.fins = Math.sin(t * 1.4 + ph);
      if (step === 0) p.effort = 0;
    });
  }
}
