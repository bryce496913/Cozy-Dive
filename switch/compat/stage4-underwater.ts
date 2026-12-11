import { createHarness } from './harness';
import { installDeepFog } from '../../src/rendering/deepFog';
import { UnderwaterScene } from '../../src/rendering/UnderwaterScene';
import { FrameMeter, formatFrameSummary } from '../../src/ui/frameMeter';

/**
 * Stage 4: the game's real tank scene without the application around it: its
 * fog (with the deep-fog shader patch), lighting, tone mapping, low-poly
 * materials, vegetation, tank fish and authored life, animated as in play.
 */
const h = createHarness('Stage 4 — Underwater rendering (the tank)');
installDeepFog();
const host = document.createElement('div');
Object.assign(host.style, { position: 'fixed', inset: '0' });
document.body.prepend(host);
try {
  const begun = performance.now();
  const world = new UnderwaterScene(host, () => h.fail('WebGL context lost'));
  h.pass(
    `UnderwaterScene built in ${(performance.now() - begun).toFixed(0)} ms`,
  );
  const meter = new FrameMeter();
  let previous = 0,
    elapsed = 0,
    logged = 0;
  world.camera.position.set(0, 6, 9);
  const tick = (now: number): void => {
    const interval = previous ? now - previous : 0;
    const dt = Math.min(interval / 1000, 0.1);
    previous = now;
    elapsed += dt;
    world.camera.rotation.set(-0.1, Math.sin(elapsed * 0.2) * 0.7, 0, 'YXZ');
    world.render(elapsed, false, dt, true);
    const summary = meter.record(interval);
    if (summary && elapsed - logged > 5) {
      logged = elapsed;
      const info = world.renderer.info;
      h.log(
        `${elapsed.toFixed(0)} s: ${formatFrameSummary(summary)}, draws ${info.render.calls}, tris ${info.render.triangles}, programs ${info.programs?.length ?? 'n/a'}, textures ${info.memory.textures}`,
      );
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
} catch (error) {
  h.fail('UnderwaterScene', error);
}
