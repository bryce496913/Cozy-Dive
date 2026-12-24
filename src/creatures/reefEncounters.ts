import { ENCOUNTERS } from '../config/encounters';
import type { VisitRoll } from './visitRoll';
import type { SolidGround } from './solidGround';
import { OUTER } from '../config/passage';
import type { Vec3 } from '../config/world';
import type { PlayerPresence } from '../fish/FishDiverReaction';
import type { FishPose } from '../environment/outer/PosedFish';

/**
 * v0.6 Pass 043: scripted life on and beyond the outer reef. Pure (no rendering), allocation-free
 * per frame, deterministic for a seed. Each writes `FishPose`s that `PosedFish` (or a single
 * authored creature) draws.
 *
 *   - `ParrotGrazers`: parrotfish going from coral to coral, biting at each (a puff of sand);
 *   - `CuriousWrasse`: a big humphead wrasse that roams and now and then comes for a look;
 *   - `CleaningEncounter`: very rarely, longfin bannerfish gather at one spot beyond the glass (the
 *     sign), an ocean sunfish rises from the deep to be cleaned for a few minutes, then sinks;
 *   - `RarePass`: now and then a great white swims the length of the glass, close by it.
 */

/** A small, seeded random source. */
export class Seeded {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0;
  }
  next(): number {
    this.s = (Math.imul(this.s, 1664525) + 1013904223) >>> 0;
    return this.s / 4294967296;
  }
  between(r: readonly [number, number]): number {
    return r[0] + this.next() * (r[1] - r[0]);
  }
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** A swimmer's motion: its pose, velocity and stroke phase. */
export interface Swim {
  readonly pose: FishPose;
  readonly v: Vec3;
  phase: number;
}
export const createSwim = (pose: FishPose): Swim => ({
  pose,
  v: { x: 0, y: 0, z: 0 },
  phase: 0,
});

/**
 * Steer towards (tx, ty, tz) at up to `speed` m/s (slowing on arrival), face along the motion
 * and beat the tail with it. Returns the distance left.
 */
export function swimTo(
  s: Swim,
  tx: number,
  ty: number,
  tz: number,
  speed: number,
  dt: number,
  strokeHz = 1.6,
  response = 2,
): number {
  const p = s.pose.position;
  let dx = tx - p.x,
    dy = ty - p.y,
    dz = tz - p.z;
  const d = Math.hypot(dx, dy, dz) || 1e-6,
    want = Math.min(speed, d * 0.8),
    k = ease(response, dt);
  dx = (dx / d) * want;
  dy = (dy / d) * want;
  dz = (dz / d) * want;
  s.v.x += (dx - s.v.x) * k;
  s.v.y += (dy - s.v.y) * k;
  s.v.z += (dz - s.v.z) * k;
  p.x += s.v.x * dt;
  p.y += s.v.y * dt;
  p.z += s.v.z * dt;
  face(s, dt, strokeHz);
  return d;
}
/** Face along the velocity (if moving) and beat the tail in proportion to speed. */
export function face(s: Swim, dt: number, strokeHz = 1.6, turn = 3): void {
  const v = s.v,
    h = Math.hypot(v.x, v.z),
    speed = Math.hypot(h, v.y);
  if (h > 0.03) {
    const change = wrap(Math.atan2(-v.z, v.x) - s.pose.yaw);
    s.pose.yaw = wrap(s.pose.yaw + change * ease(turn, dt));
    s.pose.roll += (-change * 0.5 - s.pose.roll) * ease(2, dt);
  }
  s.pose.pitch +=
    (Math.atan2(v.y, Math.max(h, 0.05)) * 0.7 - s.pose.pitch) * ease(turn, dt);
  s.phase =
    (s.phase + Math.PI * 2 * strokeHz * dt * (0.4 + speed)) % (Math.PI * 2);
  s.pose.effort = Math.sin(s.phase) * Math.min(1, 0.25 + speed);
  s.pose.fins = Math.sin(s.phase * 0.7 + 1);
}
/** Turn to face a heading (radians) while hovering. */
export function turnTo(s: Swim, yaw: number, dt: number, rate = 1.5): void {
  s.pose.yaw = wrap(s.pose.yaw + wrap(yaw - s.pose.yaw) * ease(rate, dt));
}

// ------------------------------------------------------------------ parrotfish

/** How a grazer behaves (the parrotfish's, or v0.6 Pass 044's sheephead at the urchins). */
export interface GrazeConfig {
  readonly count: number;
  readonly speed: number;
  readonly bites: readonly [number, number];
  readonly every: number;
  readonly above: number;
  readonly range: number;
  readonly shy: number;
  /**
   * How far ahead of the body's centre the mouth is (m). The body hovers this far back from the
   * target, so the mouth (not the middle of the fish) meets it while nose-down.
   */
  readonly mouth?: number;
  /** Half its length (m): the room its body needs behind the mouth (with `solid` ground only). */
  readonly half?: number;
}
export const PARROT: GrazeConfig = {
  count: 4,
  speed: 0.55,
  /** Bites per coral, seconds between them, and hovering height above the coral (m). */
  bites: [3, 6] as const,
  every: 1.3,
  // Playtest: the targets are the corals' tops and the mouth (not the body) meets them, so it
  // bites the coral itself rather than open water above it.
  above: 0.3,
  mouth: 0.4,
  /** Moves on to another coral within this distance (m); shies from a swimmer this close. */
  range: 14,
  shy: 2.6,
};

type GrazeState = 'swim' | 'graze';
interface Grazer {
  readonly swim: Swim;
  state: GrazeState;
  coral: number;
  bites: number;
  clock: number;
}

/** Parrotfish grazing on the reef's corals; `bites` lists this frame's bites (sand puffs). */
export class ParrotGrazers {
  readonly poses: FishPose[];
  readonly bites: Vec3[] = [];
  bitCount = 0;
  private readonly grazers: Grazer[] = [];
  /** The heading each target is grazed at (with `solid` only). */
  private readonly facing: number[] = [];
  private readonly rand: Seeded;

  constructor(
    private corals: readonly Readonly<Vec3>[],
    makePose: () => FishPose,
    seed = 43011,
    private readonly config: GrazeConfig = PARROT,
    /**
     * Astra creature baseline: the rocks the targets sit among. With it, each target is approached
     * from its open side (targets with none are left alone), and the fish climbs over what is in
     * its way.
     */
    private readonly solid?: SolidGround,
  ) {
    this.rand = new Seeded(seed);
    this.poses = [];
    if (solid) {
      const reachable: Readonly<Vec3>[] = [];
      for (const c of corals) {
        const yaw = this.openSide(c, solid);
        if (yaw === undefined) continue;
        reachable.push(c);
        this.facing.push(yaw);
      }
      corals = this.corals = reachable;
    }
    for (let i = 0; i < config.count; i++) {
      const pose = makePose(),
        coral = corals.length
          ? Math.floor(this.rand.next() * corals.length)
          : 0,
        c = corals[coral] ?? { x: 0, y: 2, z: -40 };
      pose.position.x = c.x + 1.5;
      pose.position.y = Math.max(
        c.y + 1.2,
        (solid?.top(c.x + 1.5, c.z, config.half ?? 0) ?? -Infinity) + 0.5,
      );
      pose.position.z = c.z;
      this.poses.push(pose);
      this.grazers.push({
        swim: createSwim(pose),
        state: 'swim',
        coral,
        bites: 0,
        clock: this.rand.next() * 2,
      });
    }
    for (let i = 0; i < 8; i++) this.bites.push({ x: 0, y: 0, z: 0 });
  }
  private nextCoral(g: Grazer, avoid?: Readonly<Vec3>): void {
    const here = this.corals[g.coral];
    for (let tries = 0; tries < 12; tries++) {
      const k = Math.floor(this.rand.next() * this.corals.length),
        c = this.corals[k];
      if (k === g.coral) continue;
      if (here && Math.hypot(c.x - here.x, c.z - here.z) > this.config.range)
        continue;
      if (avoid && Math.hypot(c.x - avoid.x, c.z - avoid.z) < 4) continue;
      g.coral = k;
      break;
    }
    g.state = 'swim';
  }
  /** The heading at which a grazer's body has the most room behind its mouth, if any has enough. */
  private openSide(c: Readonly<Vec3>, solid: SolidGround): number | undefined {
    const half = this.config.half ?? 0,
      back = this.mouthReach(),
      belly = c.y + this.config.above - 0.25;
    let best: number | undefined,
      lowest = belly;
    for (let i = 0; i < 16; i++) {
      const yaw = (i / 16) * Math.PI * 2,
        fx = Math.cos(yaw),
        fz = -Math.sin(yaw);
      let top = -Infinity;
      for (const d of [back, back + half * 0.5, back + half])
        top = Math.max(top, solid.top(c.x - fx * d, c.z - fz * d, 0.15));
      if (top < lowest) {
        lowest = top;
        best = yaw;
      }
    }
    return best;
  }
  /** The height to swim at so the body clears the rocks under it and just ahead. */
  private overRocks(g: Grazer, solid: SolidGround): number {
    const p = g.swim.pose.position,
      half = this.config.half ?? 0,
      fx = Math.cos(g.swim.pose.yaw),
      fz = -Math.sin(g.swim.pose.yaw);
    return (
      Math.max(
        solid.top(p.x, p.z, half),
        solid.top(p.x + fx * 2 * half, p.z + fz * 2 * half, half * 0.6),
      ) + 0.4
    );
  }
  /** Horizontal mouth offset with the body pitched nose-down for grazing. */
  private mouthReach(): number {
    return (this.config.mouth ?? 0) * Math.cos(0.55);
  }
  update(dt: number, player?: PlayerPresence): void {
    this.bitCount = 0;
    if (!(dt > 0) || !this.corals.length) return;
    dt = Math.min(dt, 0.1);
    for (const g of this.grazers) {
      const c = this.corals[g.coral],
        p = g.swim.pose.position;
      if (
        player?.active &&
        Math.hypot(
          player.position.x - p.x,
          player.position.y - p.y,
          player.position.z - p.z,
        ) < this.config.shy &&
        g.state === 'graze'
      )
        this.nextCoral(g, player.position);
      if (g.state === 'swim') {
        // Approach so the mouth, pitched nose-down, ends over the target.
        const back = this.mouthReach(),
          yaw = this.facing[g.coral],
          dx = yaw === undefined ? c.x - p.x : Math.cos(yaw),
          dz = yaw === undefined ? c.z - p.z : -Math.sin(yaw),
          h = Math.hypot(dx, dz) || 1,
          tx = c.x - (dx / h) * back,
          tz = c.z - (dz / h) * back,
          left = Math.hypot(tx - p.x, tz - p.z);
        let d: number;
        if (this.solid && left > 0.4) {
          // Over the rocks between: up first where they stand higher than the fish.
          const over = this.overRocks(g, this.solid),
            climb = p.y < over - 0.15;
          swimTo(
            g.swim,
            climb ? p.x : tx,
            Math.max(c.y + this.config.above, over),
            climb ? p.z : tz,
            this.config.speed,
            dt,
            1.4,
          );
          d = left;
        } else if (
          yaw !== undefined &&
          p.y > c.y + this.config.above + 0.3 &&
          Math.abs(wrap(yaw - g.swim.pose.yaw)) > 0.35
        ) {
          // Above its place: round to the open side before sinking, so its tail misses the rock.
          swimTo(g.swim, tx, p.y, tz, this.config.speed, dt, 1.4);
          turnTo(g.swim, yaw, dt, 4);
          d = Infinity;
        } else
          d = swimTo(
            g.swim,
            tx,
            c.y + this.config.above,
            tz,
            this.config.speed,
            dt,
            1.4,
          );
        if (d < 0.35) {
          g.state = 'graze';
          g.bites = Math.round(this.rand.between(this.config.bites));
          g.clock = 0;
        }
      } else {
        // Hovering nose-down over the coral, lunging in to bite now and then.
        g.clock += dt;
        const t = g.clock % this.config.every,
          lunge = Math.sin(Math.min(1, t / 0.35) * Math.PI);
        g.swim.v.x = g.swim.v.y = g.swim.v.z = 0;
        p.y += (c.y + this.config.above - 0.18 * lunge - p.y) * ease(6, dt);
        // Keep the mouth on the target as the heading settles.
        const back = this.mouthReach(),
          open = this.facing[g.coral];
        if (open !== undefined) turnTo(g.swim, open, dt, 1.5);
        const fx = Math.cos(g.swim.pose.yaw),
          fz = -Math.sin(g.swim.pose.yaw);
        p.x += (c.x - fx * back - p.x) * ease(4, dt);
        p.z += (c.z - fz * back - p.z) * ease(4, dt);
        g.swim.pose.pitch += (-0.55 - g.swim.pose.pitch) * ease(3, dt);
        g.swim.pose.effort = 0.25 * Math.sin(g.clock * 5);
        g.swim.pose.fins = Math.sin(g.clock * 4);
        if (t < dt && g.clock > dt) {
          if (this.bitCount < this.bites.length) {
            const b = this.bites[this.bitCount++];
            b.x = c.x;
            b.y = c.y;
            b.z = c.z;
          }
          if (--g.bites <= 0) this.nextCoral(g);
        }
      }
    }
  }
}

// ------------------------------------------------------------------ humphead wrasse

export const WRASSE = {
  /** Roams a slow loop (centre, radii, height above the reef), cruising at `speed` m/s. */
  roam: { x: -2, z: -45, rx: 14, rz: 7, y: 4.5, speed: 0.55, rate: 0.03 },
  /** Notices the swimmer within `notice` m; looks from `look` m for a while (s); then rests (s). */
  notice: 12,
  look: 3,
  stay: [10, 16] as const,
  rest: [60, 100] as const,
} as const;
export type WrasseMood = 'roam' | 'approach' | 'look' | 'leave';
/** Where it may swim: inside the tank's glass, above the reef. */
export interface WrasseLimits {
  readonly ground: (x: number, z: number, radius: number) => number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly top: number;
}

export class CuriousWrasse {
  readonly swim: Swim;
  mood: WrasseMood = 'roam';
  private angle = 0;
  private time = 0;
  private moodTime = 0;
  private stay = 0;
  private rest = 0;
  private readonly aim: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly rand: Seeded;
  constructor(
    pose: FishPose,
    private readonly limits: WrasseLimits,
    seed = 43021,
  ) {
    this.rand = new Seeded(seed);
    this.swim = createSwim(pose);
    this.angle = this.rand.next() * Math.PI * 2;
    this.roamAim(this.aim);
    Object.assign(pose.position, this.aim);
    this.rest = 20;
  }
  get pose(): FishPose {
    return this.swim.pose;
  }
  private roamAim(a: Vec3): void {
    const r = WRASSE.roam;
    a.x = r.x + Math.cos(this.angle) * r.rx;
    a.z = r.z + Math.sin(this.angle) * r.rz;
    a.y = r.y;
    this.inside(a);
  }
  private inside(a: Vec3): void {
    const l = this.limits;
    a.x = Math.max(l.minX, Math.min(l.maxX, a.x));
    a.z = Math.max(l.minZ, Math.min(l.maxZ, a.z));
    a.y = Math.min(l.top, Math.max(l.ground(a.x, a.z, 1.4) + 1.2, a.y));
  }
  private setMood(m: WrasseMood): void {
    this.mood = m;
    this.moodTime = 0;
  }
  update(dt: number, player: PlayerPresence): void {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    this.moodTime += dt;
    this.rest = Math.max(0, this.rest - dt);
    const p = this.swim.pose.position,
      e = player.position,
      toEye = Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z),
      a = this.aim;
    if (this.mood === 'roam') {
      if (player.active && this.rest <= 0 && toEye < WRASSE.notice) {
        this.setMood('approach');
        this.stay = this.rand.between(WRASSE.stay);
      }
    } else if (this.mood === 'approach') {
      if (!player.active || this.moodTime > 25) this.setMood('leave');
      else if (
        toEye < WRASSE.look + 1.5 ||
        Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) < 1
      )
        this.setMood('look');
    } else if (this.mood === 'look') {
      if (!player.active || this.moodTime > this.stay) this.setMood('leave');
    } else if (this.moodTime > 8) {
      this.setMood('roam');
      this.rest = this.rand.between(WRASSE.rest);
    }
    let speed: number = WRASSE.roam.speed;
    if (this.mood === 'roam' || this.mood === 'leave') {
      this.angle += WRASSE.roam.rate * dt * (this.mood === 'leave' ? 2 : 1);
      this.roamAim(a);
    } else {
      // A spot `look` m from the swimmer, on its side of them, a little below eye level.
      const dx = p.x - e.x,
        dz = p.z - e.z,
        l = Math.hypot(dx, dz) || 1;
      a.x = e.x + (dx / l) * WRASSE.look;
      a.z = e.z + (dz / l) * WRASSE.look;
      a.y = e.y - 0.3 + 0.2 * Math.sin(this.time * 0.5);
      this.inside(a);
      speed = this.mood === 'approach' ? 0.8 : 0.25;
    }
    swimTo(this.swim, a.x, a.y, a.z, speed, dt, 0.9, 1.2);
    if (this.mood === 'look')
      // Turned side-on, one eye on the swimmer.
      turnTo(this.swim, Math.atan2(-(e.z - p.z), e.x - p.x) + 1.2, dt, 1);
  }
}

// ------------------------------------------------------------------ the cleaning encounter

export const CLEANING = {
  /**
   * Where the bannerfish wait: beyond the glass by this much (m), at x and y: in the middle of a
   * pane (posts every 8 m from x -32.5) and above the frame bar at y -1.2, in clear view.
   */
  station: { x: 3.5, y: 2.2, out: 3 },
  /** v0.6 Pass 052 (playtest): twice as many, at half the size. */
  bannerfish: 24,
  /**
   * v0.6 Pass 052: while they wait, pairs spread this far apart along the glass (m), wandering
   * this much about their place (x, y), so the group reads as loose and scattered.
   */
  spread: { pairs: 2.6, wander: 2, rise: 2.4 },
  /**
   * v0.6 Pass 052: the sunfish starts to come up out of sight while the bannerfish pull together
   * (it reaches this depth by the end of the gathering, still far below what can be seen), so
   * they are schooled at the station before it is visible.
   */
  gatherTop: -28,
  /** The sunfish hovers this far beyond the station (m), and rises from (and sinks to) `deep`. */
  sunfishOut: 1.8,
  deep: -42,
  odds: ENCOUNTERS.outerReef['ocean-sunfish'],
  /**
   * Seconds: the sunfish starts up from the deep while the bannerfish gather (the sign), then
   * rises the rest of the way, is cleaned, and sinks.
   */
  gather: 30,
  rise: 35,
  clean: [150, 210] as const,
  sink: 40,
  /** Its tilt while being cleaned (radians), and its size (m long). */
  tilt: 0.35,
} as const;
export type CleaningState =
  'idle' | 'gathering' | 'rising' | 'cleaning' | 'sinking';

export class CleaningEncounter {
  state: CleaningState = 'idle';
  readonly bannerfish: Swim[];
  readonly sunfish: Swim;
  readonly station: Vec3;
  /** Seconds until it comes (Infinity: not this visit). */
  private wait = Infinity;
  private roll?: VisitRoll;
  private clock = 0;
  private time = 0;
  private cleanFor = 0;
  private rand: Seeded;

  constructor(makePose: () => FishPose, seed = 43031) {
    this.rand = new Seeded(seed);
    const s = CLEANING.station;
    this.station = { x: s.x, y: s.y, z: OUTER.glass.z - s.out };
    this.bannerfish = Array.from({ length: CLEANING.bannerfish }, (_, i) => {
      const sw = createSwim(makePose());
      this.home(i, 0, sw.pose.position);
      return sw;
    });
    this.sunfish = createSwim(makePose());
    Object.assign(this.sunfish.pose.position, this.sunfishAt(CLEANING.deep));
  }
  /** The swimmer has entered the outer reef: nothing is happening; this visit decides if it will. */
  arrive(roll: VisitRoll): void {
    this.roll = roll;
    this.rand = new Seeded(roll.seed());
    this.state = 'idle';
    this.wait = roll.first(CLEANING.odds);
    Object.assign(this.sunfish.pose.position, this.sunfishAt(CLEANING.deep));
  }
  get sunfishPresent(): boolean {
    return (
      this.state === 'rising' ||
      this.state === 'cleaning' ||
      this.state === 'sinking'
    );
  }
  /** Begin now (for a harness): the bannerfish start to gather. */
  begin(): void {
    this.state = 'gathering';
    this.clock = 0;
  }
  private sunfishAt(y: number): Vec3 {
    return {
      x: this.station.x + 0.4,
      y,
      z: this.station.z - CLEANING.sunfishOut,
    };
  }
  /**
   * Bannerfish `i`'s loose home while idle: in pairs, spread widely along the glass round the
   * station (v0.6 Pass 052: further apart, and at varied heights).
   */
  private home(i: number, t: number, out: Vec3): Vec3 {
    const pair = Math.floor(i / 2),
      side = i % 2 ? 0.35 : -0.35,
      pairs = Math.ceil(CLEANING.bannerfish / 2),
      { pairs: gap, wander, rise } = CLEANING.spread,
      x0 = this.station.x + (pair - (pairs - 1) / 2) * gap,
      y0 = this.station.y + rise * Math.sin(pair * 2.3);
    out.x = x0 + wander * Math.sin(t * 0.07 + pair * 1.9) + side;
    out.y = y0 + wander * 0.6 * Math.sin(t * 0.05 + pair * 2.7) + side * 0.3;
    out.z = this.station.z - 1.2 + 1.2 * Math.sin(t * 0.06 + pair) + side * 0.2;
    return out;
  }
  /** Bannerfish `i`'s place in the tight, milling school at the station. */
  private schooled(i: number, out: Vec3): Vec3 {
    const st = this.station,
      a = (i / CLEANING.bannerfish) * Math.PI * 2 + this.time * 0.25,
      ring = i % 2 ? 0.75 : 0.45;
    out.x = st.x + Math.cos(a) * ring;
    out.y = st.y + 0.3 * Math.sin(a * 2 + i);
    out.z = st.z + Math.sin(a) * ring * 0.7;
    return out;
  }
  update(dt: number): void {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    this.clock += dt;
    const st = this.station,
      sun = this.sunfish,
      sp = sun.pose.position;
    switch (this.state) {
      case 'idle':
        this.wait -= dt;
        if (this.wait <= 0) this.begin();
        break;
      case 'gathering': {
        // v0.6 Pass 052: the sunfish starts up from the deep (out of sight) as they gather.
        const k = Math.min(1, this.clock / CLEANING.gather),
          to = this.sunfishAt(
            CLEANING.deep + (CLEANING.gatherTop - CLEANING.deep) * k * k,
          );
        sp.x = to.x;
        sp.z = to.z;
        sun.v.y = (to.y - sp.y) / dt;
        sp.y = to.y;
        if (k >= 1) {
          this.state = 'rising';
          this.clock = 0;
        }
        break;
      }
      case 'rising': {
        const k = Math.min(1, this.clock / CLEANING.rise),
          e = k * (2 - k),
          to = this.sunfishAt(
            CLEANING.gatherTop + (st.y - CLEANING.gatherTop) * e,
          );
        sp.x = to.x;
        sp.z = to.z;
        sun.v.y = (to.y - sp.y) / dt;
        sp.y = to.y;
        if (k >= 1) {
          this.state = 'cleaning';
          this.clock = 0;
          this.cleanFor = this.rand.between(CLEANING.clean);
        }
        break;
      }
      case 'cleaning':
        sp.x = st.x + 0.4 + 0.25 * Math.sin(this.time * 0.08);
        sp.y = st.y + 0.15 * Math.sin(this.time * 0.11);
        sun.v.y = 0;
        if (this.clock > this.cleanFor) {
          this.state = 'sinking';
          this.clock = 0;
        }
        break;
      case 'sinking': {
        const k = Math.min(1, this.clock / CLEANING.sink),
          e = k * k * (3 - 2 * k);
        sp.y = st.y + (CLEANING.deep - st.y) * e;
        if (k >= 1) {
          this.state = 'idle';
          this.wait = this.roll?.again(CLEANING.odds) ?? Infinity;
        }
        break;
      }
    }
    // The sunfish: side-on to the glass, tilted while it is cleaned, its tall fins beating slowly.
    const tilt = this.state === 'cleaning' ? CLEANING.tilt : 0.1;
    sun.pose.yaw = 0;
    sun.pose.pitch =
      this.state === 'rising' ? 0.5 : this.state === 'sinking' ? -0.5 : 0;
    sun.pose.roll += (tilt - sun.pose.roll) * ease(0.5, dt);
    sun.phase = (sun.phase + Math.PI * 2 * 0.35 * dt) % (Math.PI * 2);
    sun.pose.effort =
      Math.sin(sun.phase) * (this.state === 'cleaning' ? 0.5 : 0.9);
    // The bannerfish.
    const scratch = this.target;
    this.bannerfish.forEach((b, i) => {
      let speed = 0.35;
      if (this.state === 'idle' || this.state === 'sinking')
        this.home(i, this.time, scratch);
      else if (this.state === 'gathering') {
        // v0.6 Pass 052: from their scattered places to the tight school, as the sunfish starts
        // up: the sign, complete before it can be seen.
        const k = Math.min(1, this.clock / (CLEANING.gather * 0.8)),
          e = k * k * (3 - 2 * k),
          home = this.home(i, this.time, this.spare);
        this.schooled(i, scratch);
        scratch.x = home.x + (scratch.x - home.x) * e;
        scratch.y = home.y + (scratch.y - home.y) * e;
        scratch.z = home.z + (scratch.z - home.z) * e;
        speed = 0.75;
      } else if (this.state === 'rising') {
        // Schooled tight at the station, milling slowly while it comes up.
        this.schooled(i, scratch);
        speed = 0.6;
      } else {
        // Picking at the sunfish's sides: darting in to its skin and out again.
        const a = i * 2.39,
          pick = 0.5 + 0.5 * Math.sin(this.time * 0.9 + i * 1.7),
          r = 0.35 + 0.55 * Math.abs(Math.sin(a)),
          side = i % 2 ? 1 : -1;
        scratch.x = sp.x + Math.cos(a) * r;
        scratch.y = sp.y + Math.sin(a) * r * 1.3;
        scratch.z = sp.z + side * (0.18 + 0.45 * pick);
        speed = 0.7;
      }
      swimTo(b, scratch.x, scratch.y, scratch.z, speed, dt, 1.8, 2.5);
      // Keep them beyond the glass.
      b.pose.position.z = Math.min(b.pose.position.z, OUTER.glass.z - 0.8);
    });
  }
  private readonly target: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly spare: Vec3 = { x: 0, y: 0, z: 0 };
}

// ------------------------------------------------------------------ a rare close pass

export const GREAT_WHITE = {
  /** Its length (m: the authored 3 m model scaled), body radius, and cruising speed (m/s). */
  scale: 1.9,
  radius: 1.3,
  speed: 1.5,
  /** Its near side passes this far beyond the glass (m), at a height in this range. */
  gap: 1.4,
  heights: [-3, 3] as const,
  /** Starts and ends this far along the glass beyond its side panes (m): out of sight. */
  beyond: 32,
  odds: ENCOUNTERS.outerReef['great-white-shark'],
} as const;

export class RarePass {
  passing = false;
  readonly swim: Swim;
  /** Seconds until it comes (Infinity: not this visit). */
  private wait = Infinity;
  private roll?: VisitRoll;
  private dir = 1;
  private y = 0;
  private time = 0;
  private rand: Seeded;
  constructor(pose: FishPose, seed = 43041) {
    this.rand = new Seeded(seed);
    this.swim = createSwim(pose);
    this.away();
  }
  get end(): number {
    return OUTER.glass.halfWidth + GREAT_WHITE.beyond;
  }
  laneZ(): number {
    return OUTER.glass.z - GREAT_WHITE.gap - GREAT_WHITE.radius;
  }
  /** The swimmer has entered the outer reef: it is away; this visit decides if it passes. */
  arrive(roll: VisitRoll): void {
    this.roll = roll;
    this.rand = new Seeded(roll.seed());
    this.away();
    this.wait = roll.first(GREAT_WHITE.odds);
  }
  private away(): void {
    this.passing = false;
    this.swim.pose.position.x = -this.end;
    this.swim.pose.position.z = this.laneZ() - 20;
  }
  /** Start a pass now (for a harness). */
  begin(): void {
    this.passing = true;
    this.dir = this.rand.next() < 0.5 ? 1 : -1;
    this.y = this.rand.between(GREAT_WHITE.heights);
    const p = this.swim.pose.position;
    p.x = -this.dir * this.end;
    p.y = this.y;
    p.z = this.laneZ();
    this.swim.pose.yaw = this.dir > 0 ? 0 : Math.PI;
    this.swim.v.x = this.dir * GREAT_WHITE.speed;
    this.swim.v.y = this.swim.v.z = 0;
  }
  update(dt: number): void {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (!this.passing) {
      this.wait -= dt;
      if (this.wait <= 0) this.begin();
      return;
    }
    const p = this.swim.pose.position,
      // A slow, sinuous line along the glass, never closer than its lane.
      tz = this.laneZ() - 0.8 * (0.5 + 0.5 * Math.sin(p.x * 0.07)),
      ty = this.y + 0.6 * Math.sin(p.x * 0.05);
    swimTo(
      this.swim,
      p.x + this.dir * 6,
      ty,
      tz,
      GREAT_WHITE.speed,
      dt,
      0.55,
      1,
    );
    if (Math.abs(p.x) > this.end && Math.sign(p.x) === this.dir) {
      this.passing = false;
      this.wait = this.roll?.again(GREAT_WHITE.odds) ?? Infinity;
    }
  }
}
