import { everyone } from './fixtures/visitRolls';
import { describe, expect, it } from 'vitest';
import { ASSET_REGISTRY } from '../src/assets/AssetRegistry';
import { BLENDER_AUTHORED_ASSETS } from '../src/creatures/lowPoly/blenderAuthored';
import { WRECK } from '../src/config/wreck';
import { DOLPHIN_POD, DolphinPod } from '../src/environment/wreck/DolphinPod';
import { SHIP } from '../src/environment/wreck/WreckLayout';
import { ReefAsset } from '../validation/ReefAsset';

const near = { x: 0, y: 8, z: -10 },
  far = { x: 0, y: 8, z: -55 };

describe('the wreck dolphin pod', () => {
  it('is away at first, then passes at a different moment each visit it is drawn for', () => {
    const first = (seed: number) => {
      const pod = new DolphinPod();
      pod.arrive(everyone(seed));
      expect(pod.present).toBe(false);
      let t = 0;
      while (!pod.present && t < 200) {
        pod.update(0.1, false, near);
        t += 0.1;
      }
      expect(t).toBeLessThan(DOLPHIN_POD.odds.first[1] + 1);
      return t;
    };
    expect(first(1)).not.toBeCloseTo(first(2), 1);
  });

  it('starts at the end of the cavern farther from the swimmer and swims away from it', () => {
    for (const from of [near, far]) {
      const pod = new DolphinPod();
      pod.begin(from);
      const z0 = pod.poses[0].position.z;
      expect(Math.abs(z0 - from.z)).toBeGreaterThan(pod.length / 2);
      pod.update(1, false, from);
      expect(Math.abs(pod.poses[0].position.z - z0)).toBeCloseTo(
        // A long frame gap is capped at 0.1 s.
        DOLPHIN_POD.speed * 0.1,
        5,
      );
    }
  });

  it('stays beside the hull, under the roof, and leaves after one crossing', () => {
    const pod = new DolphinPod(99);
    pod.begin(near);
    let seconds = 0;
    while (pod.present) {
      for (const p of pod.poses) {
        expect(Math.abs(p.position.x)).toBeGreaterThan(SHIP.half + 2);
        expect(Math.abs(p.position.x)).toBeLessThan(WRECK.walls.x);
        expect(p.position.y).toBeGreaterThan(4);
        expect(p.position.y).toBeLessThan(WRECK.ceiling - 1);
      }
      pod.update(0.05, false, near);
      seconds += 0.05;
    }
    // Watched from near the exit wall, the pass turns back short of it: out, a U-turn and back.
    expect(pod.turned).toBe(true);
    expect(seconds).toBeCloseTo((pod.passLength + 4) / DOLPHIN_POD.speed, 0);
    // Unwatched (the swimmer far from the exit), it is one straight crossing, as before.
    const away = new DolphinPod(99);
    away.begin(far);
    let s2 = 0;
    while (away.present) {
      away.update(0.05, false, { x: 0, y: 8, z: -32 });
      s2 += 0.05;
    }
    expect(away.turned).toBe(false);
    expect(s2).toBeCloseTo((away.length + 4) / DOLPHIN_POD.speed, 0);
  });

  it('never swims into the rock where the swimmer can see it (Pass 027D)', () => {
    // The fog hides a dolphin beyond about 15 m; anywhere nearer it stays in open water.
    const inRock = (z: number) =>
      z > WRECK.walls.nearZ - 0.5 || z < WRECK.walls.farZ + 0.5;
    for (let seed = 1; seed < 20; seed++)
      for (const watcher of [
        { x: 10, y: 8, z: -3 },
        { x: -18, y: 6, z: -8 },
        { x: 0, y: 8, z: -60 },
        { x: 20, y: 10, z: -56 },
      ]) {
        const pod = new DolphinPod(seed);
        pod.begin(watcher);
        let frames = 0;
        while (pod.present && frames++ < 4000) {
          for (const p of pod.poses) {
            const d = Math.hypot(
              p.position.x - watcher.x,
              p.position.y - watcher.y,
              p.position.z - watcher.z,
            );
            if (d < 18)
              expect(inRock(p.position.z), `seed ${seed}`).toBe(false);
            expect(Math.abs(p.position.x)).toBeGreaterThan(SHIP.half + 2);
            expect(Math.abs(p.position.x)).toBeLessThan(WRECK.bounds.max.x - 1);
          }
          pod.update(0.1, false, watcher);
        }
        expect(pod.present).toBe(false);
      }
  }, 30000);

  it('is frame-rate independent and slower with reduced motion', () => {
    const a = new DolphinPod(5),
      b = new DolphinPod(5),
      c = new DolphinPod(5);
    for (const p of [a, b, c]) p.begin(near);
    for (let i = 0; i < 60; i++) a.update(1 / 60, false, near);
    for (let i = 0; i < 30; i++) b.update(1 / 30, false, near);
    for (let i = 0; i < 60; i++) c.update(1 / 60, true, near);
    expect(a.poses[0].position.z).toBeCloseTo(b.poses[0].position.z, 5);
    const start = new DolphinPod(5);
    start.begin(near);
    const z = start.poses[0].position.z;
    expect(Math.abs(c.poses[0].position.z - z)).toBeCloseTo(
      Math.abs(a.poses[0].position.z - z) / 2,
      5,
    );
  });

  it('uses a Blender-authored faceted dolphin with the creature contract', () => {
    expect(BLENDER_AUTHORED_ASSETS.has('bottlenoseDolphin')).toBe(true);
    const a = new ReefAsset(`public/${ASSET_REGISTRY.bottlenoseDolphin.path}`);
    expect(a.has('Dolphin_Root')).toBe(true);
    expect(a.node('Body_LOD1').mesh).toBe(a.node('Body').mesh);
    expect(a.morphPositions('Body')).toHaveLength(2);
  });
});
