import { describe, expect, it } from 'vitest';
import { sphereOverlap } from '../src/environment/shared/AttachmentShape';
import { drain } from '../src/environment/shared/AttachmentPlacement';
import { Staging, noWait } from '../src/rendering/StagedBuild';

/**
 * Playtest: frame drops and freezes near the tunnels. The next world is built as the swimmer
 * nears a passage; its growth placement (seconds for the shipwreck) ran as one block. The overlap
 * test is now cheaper, and the placement runs as steps spread over frames.
 */

/** The overlap measure as first written (Math.hypot on every pair), for comparison. */
function reference(a: Float32Array, b: Float32Array, depth = 0.35): number {
  if (!a.length || !b.length) return 0;
  let hit = 0;
  for (let i = 0; i < a.length; i += 4)
    for (let j = 0; j < b.length; j += 4) {
      const d = Math.hypot(
        a[i] - b[j],
        a[i + 1] - b[j + 1],
        a[i + 2] - b[j + 2],
      );
      if (a[i + 3] + b[j + 3] - d > depth * Math.min(a[i + 3], b[j + 3])) {
        hit++;
        break;
      }
    }
  return hit / (a.length / 4);
}

function spheres(seed: number, count: number, spread: number): Float32Array {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646,
    out = new Float32Array(count * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = (rand() - 0.5) * spread;
    out[i + 1] = rand() * spread * 0.5;
    out[i + 2] = (rand() - 0.5) * spread;
    out[i + 3] = 0.05 + rand() * 0.4;
  }
  return out;
}

describe('tunnel approach: no long frames while the next world is built', () => {
  it('the faster sphere overlap gives the same answers as the original', () => {
    for (let k = 1; k < 60; k++) {
      const a = spheres(k, 5 + (k % 9), 1 + (k % 5)),
        b = spheres(k * 31 + 7, 3 + (k % 11), 1 + (k % 4));
      // Shift some pairs well apart, so the bounds test is exercised both ways.
      if (k % 3 === 0) for (let j = 0; j < b.length; j += 4) b[j] += 6;
      expect(sphereOverlap(a, b)).toBeCloseTo(reference(a, b), 12);
      expect(sphereOverlap(b, a, 0.5)).toBeCloseTo(reference(b, a, 0.5), 12);
    }
    expect(sphereOverlap(new Float32Array(), spheres(1, 3, 1))).toBe(0);
  });

  it('runs placement steps a frame at a time, keeping the longest slice', async () => {
    let frames = 0;
    const stage = new Staging(
        async () => {
          frames++;
        },
        () => true,
      ),
      piece = {
        disposed: false,
        dispose() {
          this.disposed = true;
        },
      };
    function* steps(): Generator<void, typeof piece> {
      for (let i = 0; i < 4; i++) yield;
      return piece;
    }
    expect(await stage.run('growth', steps())).toBe(piece);
    expect(frames).toBe(5);
    expect(stage.stats.pieces.growth).toBeGreaterThanOrEqual(0);
    expect(stage.stats.longest).toBeLessThanOrEqual(stage.stats.total);
  });

  it('stops a cancelled placement, freeing what it made and what was built before', async () => {
    let wanted = true,
      freed = false;
    const stage = new Staging(noWait, () => wanted),
      earlier = {
        disposed: false,
        dispose() {
          this.disposed = true;
        },
      };
    await stage.step('earlier', () => earlier);
    function* steps(): Generator<void, { dispose(): void }> {
      try {
        yield;
        wanted = false;
        yield;
        yield;
        return { dispose() {} };
      } finally {
        freed = true;
      }
    }
    await expect(stage.run('growth', steps())).rejects.toBe(Staging.cancelled);
    expect(freed).toBe(true);
    expect(earlier.disposed).toBe(true);
  });

  it('runs steps to the same result at once (drain), for synchronous callers', () => {
    function* steps(): Generator<void, number> {
      let n = 0;
      for (let i = 0; i < 5; i++) {
        n += i;
        yield;
      }
      return n;
    }
    expect(drain(steps())).toBe(10);
  });
});

describe('the kelp, cave and ice builds run as steps', () => {
  it('builds the same world at once or step by step', async () => {
    const THREE = await import('three');
    const { testGeology } = await import('../validation/geologyModel');
    const { KelpEnvironment } =
      await import('../src/environment/kelp/KelpEnvironment');
    const { CaveEnvironment } =
      await import('../src/environment/cave/CaveEnvironment');
    const { IceEnvironment } =
      await import('../src/environment/ice/IceEnvironment');
    const shape = (root: InstanceType<typeof THREE.Object3D>) => {
      let n = 0;
      root.traverse((o) => {
        if (o instanceof THREE.Mesh)
          n += o.geometry.getAttribute('position').count;
      });
      return n;
    };
    const worlds = [
      (d: boolean) => new KelpEnvironment(testGeology(), d),
      (d: boolean) => new CaveEnvironment(testGeology(), d),
      (d: boolean) => new IceEnvironment(undefined, d),
    ];
    for (const make of worlds) {
      const once = make(false),
        later = make(true);
      // Nothing is built until its steps run.
      expect(shape(later.root)).toBe(0);
      let steps = 0;
      const build = later.build();
      while (!build.next().done) steps++;
      expect(steps).toBeGreaterThan(3);
      expect(shape(later.root)).toBe(shape(once.root));
      expect(later.colliders.length).toBe(once.colliders.length);
      once.dispose();
      later.dispose();
    }
  }, 120000);

  it('disposes a world let go part-way through its build', async () => {
    const { IceEnvironment } =
      await import('../src/environment/ice/IceEnvironment');
    const env = new IceEnvironment(undefined, true),
      build = env.build();
    build.next();
    build.next();
    expect(() => env.dispose()).not.toThrow();
  }, 60000);
});
