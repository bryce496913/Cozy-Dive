import { describe, expect, it } from 'vitest';
import { ASSET_REGISTRY } from '../src/assets/AssetRegistry';
import { collectionEntry } from '../src/collection/registry';
import { PUFFER, Pufferfish } from '../src/creatures/pufferfish';
import { BLENDER_AUTHORED_ASSETS } from '../src/creatures/lowPoly/blenderAuthored';
import { createPose } from '../src/environment/outer/PosedFish';
import type { PlayerPresence } from '../src/fish/FishDiverReaction';
import { ReefAsset } from '../validation/ReefAsset';

const home = { x: 0, y: 0, z: 0 },
  flat = () => 1;
const still = { x: 0, y: 0, z: 0 };
const away = {
  active: true,
  position: { x: 40, y: 2, z: 40 },
  velocity: still,
};
const at = (p: { x: number; y: number; z: number }, dx: number) => ({
  active: true,
  position: { x: p.x + dx, y: p.y, z: p.z },
  velocity: still,
});
const run = (
  f: Pufferfish,
  seconds: number,
  player: PlayerPresence,
  dt = 1 / 60,
) => {
  for (let t = 0; t < seconds; t += dt) f.update(dt, player);
};

describe('the outer reef pufferfish', () => {
  it('potters over its patch, above the reef, without puffing when left alone', () => {
    const f = new Pufferfish(createPose(), home, flat);
    let far = 0;
    for (let i = 0; i < 60 * 300; i++) {
      f.update(1 / 60, away);
      const p = f.pose.position;
      far = Math.max(far, Math.hypot(p.x, p.z));
      expect(p.y).toBeGreaterThanOrEqual(1 + PUFFER.above[0] * 0.7 - 1e-9);
      expect(f.puff).toBe(0);
    }
    expect(far).toBeGreaterThan(1);
    expect(far).toBeLessThan(PUFFER.range * 1.5);
  });

  it('puffs up quickly when the swimmer comes close, stops and faces them', () => {
    const f = new Pufferfish(createPose(), home, flat);
    run(f, 5, away);
    const swimmer = at(f.pose.position, 1.5);
    run(f, PUFFER.inflate + 0.05, swimmer);
    expect(f.puff).toBe(1);
    expect(f.puffed).toBe(true);
    const before = { ...f.pose.position };
    run(f, 3, swimmer);
    // All but stopped (10% of its pace at most), and turned towards the swimmer (+x).
    expect(
      Math.hypot(f.pose.position.x - before.x, f.pose.position.z - before.z),
    ).toBeLessThan(PUFFER.speed * 0.1 * 3 * 1.05);
    expect(Math.cos(f.pose.yaw)).toBeGreaterThan(0.9);
  });

  it('stays puffed while the swimmer lingers, then slowly deflates once they back off', () => {
    const f = new Pufferfish(createPose(), home, flat);
    run(f, 1, at(f.pose.position, 1));
    expect(f.puff).toBe(1);
    // Just out of reach but not clear: it holds.
    run(f, 10, at(f.pose.position, (PUFFER.near + PUFFER.clear) / 2));
    expect(f.puff).toBe(1);
    // Clear away: it waits out its hold, then lets go over a few seconds.
    run(f, PUFFER.hold - 0.5, away);
    expect(f.puff).toBe(1);
    run(f, 1.5, away);
    expect(f.puff).toBeLessThan(1);
    expect(f.puff).toBeGreaterThan(0);
    run(f, PUFFER.deflate + 1, away);
    expect(f.puff).toBe(0);
  });

  it('ignores an inactive swimmer and is frame-rate independent', () => {
    const f = new Pufferfish(createPose(), home, flat);
    run(f, 2, {
      active: false,
      position: { ...f.pose.position },
      velocity: still,
    });
    expect(f.puff).toBe(0);
    const a = new Pufferfish(createPose(), home, flat, 9),
      b = new Pufferfish(createPose(), home, flat, 9);
    const near = at(a.pose.position, 1);
    run(a, 0.4, near, 1 / 120);
    run(b, 0.4, near, 1 / 30);
    expect(a.puff).toBeCloseTo(b.puff, 1);
  });

  it('is a Blender faceted creature with a Puff morph, in the album and the tank', () => {
    expect(BLENDER_AUTHORED_ASSETS.has('pufferfish')).toBe(true);
    const a = new ReefAsset(`public/${ASSET_REGISTRY.pufferfish.path}`);
    expect(a.has('Puffer_Root')).toBe(true);
    expect(a.node('Body_LOD1').mesh).toBe(a.node('Body').mesh);
    expect(a.morphPositions('Body')).toHaveLength(3);
    const entry = collectionEntry('species:pufferfish')!;
    expect(entry.section).toBe('outer-reef');
    expect(entry.model).toEqual({ type: 'asset', asset: 'pufferfish' });
    expect(entry.tank).toEqual({ slot: 'animal', key: 'pufferfish' });
  });
});
