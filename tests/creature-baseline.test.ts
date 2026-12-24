import { describe, expect, it } from 'vitest';
import { ICE } from '../src/config/passage';
import { CirclingVisit } from '../src/creatures/barracuda';
import { CleaningVisit } from '../src/creatures/caveEncounters';
import {
  EmperorDives,
  IcefishRest,
  iceLimits,
  SealPup,
  WeddellSeal,
} from '../src/creatures/iceLife';
import { PUFFER, Pufferfish } from '../src/creatures/pufferfish';
import { ParrotGrazers } from '../src/creatures/reefEncounters';
import { solidGround } from '../src/creatures/solidGround';
import { iceFloor } from '../src/environment/ice/IceTerrain';
import { SHEEPHEAD } from '../src/environment/kelp/KelpVisitors';
import { createPose } from '../src/environment/outer/PosedFish';
import { TREVALLY } from '../src/environment/outer/ReefLife';
import { boxCollider } from '../src/environment/passage/Crevice';
import type { PlayerPresence } from '../src/fish/FishDiverReaction';

const DT = 1 / 30;
const away: PlayerPresence = {
  position: { x: 0, y: 5, z: 40 },
  velocity: { x: 0, y: 0, z: 0 },
  active: false,
};
const flat = () => 0;

describe('solid ground', () => {
  const post = boxCollider([4, -1, 4], [6, 2, 6]),
    onTop = boxCollider([4, 1.5, 4], [6, 9, 6]),
    overhead = boxCollider([-6, 7, -6], [-4, 9, -4]),
    ground = solidGround(flat, [overhead, onTop, post]);
  it('knows what stands on the seabed, stacked or not, and ignores what hangs above it', () => {
    expect(ground.top(5, 5, 0.1)).toBeCloseTo(9);
    expect(solidGround(flat, [post]).top(5, 5, 0.1)).toBeCloseTo(2);
    expect(ground.top(-5, -5, 0.5)).toBe(0);
    expect(ground.top(0, 0, 1)).toBe(0);
  });
  it('is open only with room all round', () => {
    expect(ground.open(0, 0, 1)).toBe(true);
    expect(ground.open(3.2, 5, 0.1)).toBe(true);
    expect(ground.open(3.2, 5, 1)).toBe(false);
  });
});

describe('animals keep out of the rock around them', () => {
  // A stone on each side of the hole, and one the icefish are asked to start inside.
  const stones = [
      boxCollider([-13, -2, -29], [-9, 8, -20]),
      boxCollider([-3, -2, -36], [1, 8, -27]),
      boxCollider([4, -2, -30], [6, 3, -28]),
    ],
    solid = solidGround(iceFloor, stones),
    limits = iceLimits(iceFloor, solid),
    inside = (p: { x: number; y: number; z: number }) =>
      stones.some(
        ({ min, max }) =>
          p.x > min.x &&
          p.x < max.x &&
          p.y > min.y &&
          p.y < max.y &&
          p.z > min.z &&
          p.z < max.z,
      );
  it('the emperors dive between the icebergs and leave through their holes', () => {
    const e = new EmperorDives(createPose, limits);
    let dives = 0;
    for (let i = 0; i < 240 / DT; i++) {
      e.update(DT, away);
      e.divers.forEach((d, k) => {
        if (!e.present(k)) return;
        const p = d.swim.pose.position,
          h = ICE.holes[d.hole];
        dives++;
        expect(inside(p)).toBe(false);
        // Through the hole itself, not the ice beside it.
        if (p.y > ICE.ceiling)
          expect(Math.hypot(p.x - h.x, p.z - h.z)).toBeLessThan(h.r * 0.75);
      });
    }
    expect(dives).toBeGreaterThan(1000);
  });
  it('the icefish rest and hop on open sand, never popping up over a stone', () => {
    const f = new IcefishRest(createPose, limits, [{ x: 5, y: 0, z: -29 }]);
    const was = f.fish.map((g) => ({ ...g.swim.pose.position }));
    let hopped = false;
    for (let i = 0; i < 300 / DT; i++) {
      f.update(DT, away);
      f.fish.forEach((g, k) => {
        const p = g.swim.pose.position,
          q = was[k];
        expect(inside(p)).toBe(false);
        expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).toBeLessThan(0.1);
        hopped ||= g.moving;
        Object.assign(q, p);
      });
    }
    expect(hopped).toBe(true);
  });
  it('the sheephead graze from the open side and climb over the rocks between', () => {
    const rock = boxCollider([-2, -1, -2], [2, 2.5, 2]),
      ground = solidGround(flat, [rock]),
      urchins = [
        { x: 2.3, y: 0, z: 0 },
        { x: -2.3, y: 0, z: 0 },
        // Walled in by the rock on every side: left alone.
        { x: 0, y: 0, z: 0 },
      ],
      g = new ParrotGrazers(urchins, createPose, 7, SHEEPHEAD, ground);
    let grazed = 0;
    for (let i = 0; i < 180 / DT; i++) {
      g.update(DT);
      for (const { position: p, yaw } of g.poses) {
        // The body from its middle to its tail, as well as the middle itself.
        for (const back of [0, 0.4]) {
          const x = p.x - Math.cos(yaw) * back,
            z = p.z + Math.sin(yaw) * back;
          expect(Math.abs(x) < 1.95 && Math.abs(z) < 1.95 && p.y < 2.45).toBe(
            false,
          );
        }
      }
      for (let k = 0; k < g.bitCount; k++) {
        grazed++;
        expect(Math.abs(g.bites[k].x)).toBeCloseTo(2.3);
      }
    }
    expect(grazed).toBeGreaterThan(20);
  });
});

describe('animals move, they are not moved', () => {
  it('the Weddell seal and her pup sink back out of the hole a little at a time', () => {
    const limits = iceLimits(iceFloor),
      seal = new WeddellSeal(createPose(), limits),
      pup = new SealPup(createPose(), seal.pose, limits);
    seal.breatheNow();
    let was = [seal.pose.position.y, pup.pose.position.y],
      breathed = false,
      highest = 0;
    for (let i = 0; i < 90 / DT; i++) {
      seal.update(DT, away);
      pup.update(DT);
      const now = [seal.pose.position.y, pup.pose.position.y];
      now.forEach((y, k) => {
        expect(Math.abs(y - was[k])).toBeLessThan(0.08);
      });
      highest = Math.max(highest, now[0]);
      breathed ||= seal.mood === 'breathe';
      was = now;
    }
    expect(breathed).toBe(true);
    expect(highest).toBeGreaterThan(ICE.ceiling);
    // And both are back under the ice.
    expect(seal.pose.position.y).toBeLessThanOrEqual(limits.ceiling - 1.2);
    expect(pup.pose.position.y).toBeLessThanOrEqual(limits.ceiling - 1);
  });
  it('the pufferfish climbs a sudden rise in the reef before it reaches it', () => {
    for (const seed of [1, 2, 3, 6, 61237]) {
      const step = (x: number) => (x > 1 ? 2 : 0),
        p = new Pufferfish(createPose(), { x: 0, y: 0, z: 0 }, step, seed),
        at = p.pose.position;
      let y = at.y,
        over = false;
      for (let i = 0; i < 400 / DT; i++) {
        p.update(DT, away);
        // Climbing or sinking, never a pop.
        expect(Math.abs(at.y - y)).toBeLessThan(PUFFER.climb * DT + 1e-6);
        expect(at.y).toBeGreaterThan(step(at.x) + 0.2);
        over ||= at.x > 1.5;
        y = at.y;
      }
      expect(over).toBe(true);
    }
  });
  it('the trevally face the way they go, as the ball arrives and as it circles', () => {
    const v = new CirclingVisit(TREVALLY, 3);
    v.come();
    const pose = () => ({ x: 0, y: 0, z: 0, yaw: 0, effort: 0 }),
      a = pose(),
      b = pose();
    for (let i = 0; i < 60 / DT; i++) {
      const k = i % TREVALLY.count,
        state = v.state;
      v.pose(k, a);
      v.update(DT);
      v.pose(k, b);
      if (v.state !== state) continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        l = Math.hypot(dx, dz);
      // No fish spins on the spot like a top.
      expect(Math.hypot(l, b.y - a.y) / DT).toBeLessThan(3.4);
      if (l / DT > 0.3)
        expect(
          (dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw)) / l,
        ).toBeGreaterThan(0.95);
    }
  });
  it('the fish at the cave cleaners hangs side-on to the wall', () => {
    const out = { x: 0.6, y: 0, z: 0.8 },
      visit = new CleaningVisit(createPose(), { x: 0, y: 2, z: 0 }, out, {
        x: 1.8,
        y: 2,
        z: 2.4,
      });
    visit.call();
    for (let i = 0; i < 14 / DT; i++) visit.update(DT);
    expect(visit.mood).toBe('cleaning');
    const { yaw } = visit.fish.pose;
    expect(
      Math.abs(Math.cos(yaw) * out.x - Math.sin(yaw) * out.z),
    ).toBeLessThan(0.1);
  });
});
