import type { Vec3 } from '../config/world';
import type { FishPose } from '../environment/outer/PosedFish';
import type { PlayerPresence } from '../fish/FishDiverReaction';

/**
 * The outer reef's pufferfish (pure: no WebGL). It potters slowly between points over its patch of
 * reef, sculling with its tail. When the swimmer comes close it stops, swells into a round, spiny
 * ball and turns to face them; once they have backed off (and it has stayed puffed a while) it
 * slowly lets the water out and carries on. Nothing chases and nothing is lost.
 */
export const PUFFER = {
  /** Cruising speed (m/s) and how quickly it turns (rad/s). */
  speed: 0.32,
  turn: 0.9,
  /** How far from its home it wanders (m), and its height band above the reef top (m). */
  range: 5,
  above: [0.6, 1.8] as const,
  /** Puffs when the swimmer is nearer than `near` m; may deflate once they are beyond `clear`. */
  near: 2.2,
  clear: 3.4,
  /** Seconds to inflate fully, to deflate, and the least time it stays puffed. */
  inflate: 0.7,
  deflate: 3.5,
  hold: 4,
  /** How far ahead it watches for rising reef (m), and how fast it climbs over it (m/s). */
  look: 0.6,
  climb: 0.45,
  /** Tail beats (Hz) cruising, and how hard. */
  strokeHz: 1.6,
  stroke: 0.55,
} as const;

/** Height of the reef top (or seabed) under (x, z). */
export type Ground = (x: number, z: number) => number;

export class Pufferfish {
  /** 0 normal … 1 fully puffed: drives the model's `Puff` morph. */
  puff = 0;
  private held = 0;
  private time = 0;
  private seed: number;
  private readonly aim: Vec3 = { x: 0, y: 0, z: 0 };
  constructor(
    readonly pose: FishPose,
    private readonly home: Readonly<Vec3>,
    private readonly ground: Ground,
    seed = 61237,
  ) {
    this.seed = seed >>> 0 || 1;
    const p = pose.position;
    p.x = home.x;
    p.z = home.z;
    p.y = ground(home.x, home.z) + PUFFER.above[0] + 0.4;
    this.pick();
  }
  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  /** A new point to potter to, in its patch and its height band. */
  private pick(): void {
    const a = this.rand() * Math.PI * 2,
      r = Math.sqrt(this.rand()) * PUFFER.range,
      [lo, hi] = PUFFER.above;
    this.aim.x = this.home.x + Math.cos(a) * r;
    this.aim.z = this.home.z + Math.sin(a) * r;
    this.aim.y =
      this.ground(this.aim.x, this.aim.z) + lo + this.rand() * (hi - lo);
  }
  /** Whether it is puffed up (more than half). */
  get puffed(): boolean {
    return this.puff > 0.5;
  }
  update(dt: number, player: PlayerPresence, reducedMotion = false): void {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const p = this.pose.position,
      e = player.position,
      d = Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z),
      alarmed = player.active && d < PUFFER.near;
    // Puffing: quick to swell, slow to let go, and only once the swimmer has backed off.
    if (alarmed) {
      this.puff = Math.min(1, this.puff + dt / PUFFER.inflate);
      this.held = 0;
    } else if (this.puff > 0) {
      // The hold counts only once the swimmer is clear away.
      const away = !player.active || d > PUFFER.clear;
      this.held = away ? this.held + dt : 0;
      if (this.held > PUFFER.hold)
        this.puff = Math.max(0, this.puff - dt / PUFFER.deflate);
    }
    // Puffed, it all but stops and turns to face the swimmer; otherwise it potters on.
    const above = PUFFER.above[0] * 0.7,
      ahead =
        this.ground(
          p.x + Math.cos(this.pose.yaw) * PUFFER.look,
          p.z - Math.sin(this.pose.yaw) * PUFFER.look,
        ) + above,
      // Where the reef rises ahead it climbs, waiting for its height rather than being lifted.
      climb = Math.max(0, ahead - p.y),
      pace =
        PUFFER.speed * (1 - 0.9 * this.puff) * Math.max(0, 1 - climb / 0.25),
      tx = this.puff > 0.2 ? e.x : this.aim.x,
      tz = this.puff > 0.2 ? e.z : this.aim.z,
      want = Math.atan2(-(tz - p.z), tx - p.x),
      yaw = this.pose.yaw,
      turn = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)),
      maxTurn = PUFFER.turn * dt;
    this.pose.yaw = yaw + Math.max(-maxTurn, Math.min(maxTurn, turn));
    // Forward is +X in the model; yaw turns it about +Y.
    const nx = p.x + Math.cos(this.pose.yaw) * pace * dt,
      nz = p.z - Math.sin(this.pose.yaw) * pace * dt;
    // Brushing past a ledge it was not facing: it waits there too, rising, until it is clear.
    const under = this.ground(nx, nz) + above - p.y,
      rise = Math.max(climb, under);
    if (under < 0.2) {
      p.x = nx;
      p.z = nz;
    }
    const most = PUFFER.climb * dt,
      drift = (this.aim.y - p.y) * Math.min(1, dt * 0.4);
    p.y +=
      rise > 0
        ? Math.min(rise + 0.02, most)
        : Math.max(-most, Math.min(most, drift));
    if (Math.hypot(this.aim.x - p.x, this.aim.z - p.z) < 0.4) this.pick();
    // Drifted too far from home (it was busy watching the swimmer): head back.
    if (Math.hypot(p.x - this.home.x, p.z - this.home.z) > PUFFER.range * 1.4)
      this.pick();
    const beat = reducedMotion ? 0.5 : 1;
    this.pose.effort =
      PUFFER.stroke *
      (1 - 0.7 * this.puff) *
      Math.sin(this.time * PUFFER.strokeHz * Math.PI * 2 * beat);
    this.pose.pitch = 0.04 * Math.sin(this.time * 0.7);
    this.pose.roll = -0.2 * turn * (1 - this.puff);
    this.pose.fins = Math.sin(this.time * 5);
  }
}
