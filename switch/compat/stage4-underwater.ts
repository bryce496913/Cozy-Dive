import { createHarness } from './harness';
import { UnderwaterScene } from '../../src/rendering/UnderwaterScene';
import { FrameStats } from '../../src/platform/diagnostics';

// The game's real scene: FogExp2, hemisphere + directional lights, ACES tone
// mapping, sRGB output, additive beams. No diving torch exists in v0.1.
const h = createHarness('Stage 4 — Underwater rendering');
h.log('NOT TESTABLE: swimming fish, diving torch (not present in v0.1)');
const host = document.createElement('div');
Object.assign(host.style, { position: 'fixed', inset: '0' });
document.body.prepend(host);
try {
  const world = new UnderwaterScene(
    host,
    () => h.fail('WebGL context lost'),
    1,
  );
  h.pass('UnderwaterScene created (fog, lights, tone mapping)');
  const stats = new FrameStats();
  let previous = 0,
    frames = 0,
    elapsed = 0;
  world.camera.position.set(0, 4.6, 9);
  const tick = (now: number): void => {
    const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
    previous = now;
    elapsed += dt;
    stats.push(dt);
    world.camera.rotation.set(-0.06, Math.sin(elapsed * 0.25) * 0.6, 0, 'YXZ');
    world.render(elapsed, false);
    frames++;
    if (frames % 300 === 0)
      h.log(
        `frames ${frames}: avg ${stats.averageFps.toFixed(1)} fps, worst ${(stats.worstFrameTime * 1000).toFixed(1)} ms, draws ${world.renderer.info.render.calls}, tris ${world.renderer.info.render.triangles}, programs ${world.renderer.info.programs?.length ?? 'n/a'}`,
      );
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
} catch (error) {
  h.fail('UnderwaterScene', error);
}
