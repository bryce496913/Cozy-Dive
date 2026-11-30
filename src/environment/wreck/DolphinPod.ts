import { WRECK } from '../../config/wreck';
import type { Vec3 } from '../../config/world';
import { createPose, type FishPose } from '../outer/PosedFish';

/**
 * A pod of bottlenose dolphins that now and then sweeps the length of the wreck's cavern, clear of
 * the ship, and is gone again (pure: no WebGL). Between passes the pod is away and hidden. Each
 * pass picks a lane beside the hull, a height, and the end farther from the swimmer to start from,
 * so the dolphins come out of the murk rather than appearing in front of them.
 */
export const DOLPHIN_POD = {
  count: 5,
  /** Seconds before the first pass, and between passes (a random time in each range). */
  first: [20, 50] as const,
  every: [70, 160] as const,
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
  private wait: number;
  private seed: number;
  private travelled = 0;
  private time = 0;
  private dir = -1;
  private x = 0;
  private y = 0;
  private readonly phase = new Float32Array(DOLPHIN_POD.count);
  private readonly start: number;
  private readonly end: number;

  constructor(seed = 51077) {
    this.seed = seed >>> 0 || 1;
    this.wait = this.between(DOLPHIN_POD.first);
    for (let i = 0; i < this.phase.length; i++)
      this.phase[i] = this.rand() * Math.PI * 2;
    const b = WRECK.bounds;
    this.start = b.min.z - 6;
    this.end = b.max.z + 6;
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
  /** Start a pass now, from the end of the cavern farther from `from` (for a harness too). */
  begin(from: Readonly<Vec3>): void {
    const mid = (this.start + this.end) / 2;
    // Swim away from the far end: the start is the end farther from the swimmer.
    this.dir = from.z > mid ? 1 : -1;
    const side = this.rand() < 0.5 ? -1 : 1;
    this.x = side * this.between(DOLPHIN_POD.lane);
    this.y = this.between(DOLPHIN_POD.height);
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
    this.travelled += step * DOLPHIN_POD.speed;
    // Done once the last dolphin is past the far end.
    if (this.travelled > this.length + 4) {
      this.state = 'away';
      this.wait = this.between(DOLPHIN_POD.every);
      return;
    }
    this.place(step);
  }
  private place(step: number): void {
    const P = DOLPHIN_POD,
      t = this.time,
      w = Math.PI * 2 * P.bobRate,
      // The leader's distance along the cavern, from the starting end.
      lead =
        this.dir > 0 ? this.start + this.travelled : this.end - this.travelled,
      // Facing along the pass (head +X in the model; yaw π/2 faces -Z).
      yaw = this.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    this.poses.forEach((p, i) => {
      const f = FORMATION[i % FORMATION.length],
        ph = this.phase[i],
        bob = Math.sin(w * t + ph);
      p.position.x = this.x + f.z * this.dir;
      p.position.y = this.y + f.y + P.bob * bob;
      // Behind the leader (f.x < 0) along the way it swims.
      p.position.z = lead + this.dir * f.x;
      p.yaw = yaw;
      // Nose follows the porpoising curve.
      p.pitch = 0.18 * Math.cos(w * t + ph);
      p.roll = 0;
      p.effort = Math.sin(t * 2.2 + ph) * 0.6;
      p.fins = Math.sin(t * 1.4 + ph);
      if (step === 0) p.effort = 0;
    });
  }
}
