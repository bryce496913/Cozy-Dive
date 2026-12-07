import * as THREE from 'three';
import { createHarness } from './harness';
import { AssetLoader, type AssetLease } from '../../src/assets/AssetLoader';
import type { AssetId } from '../../src/assets/AssetRegistry';

/**
 * Stage 3: the game's real assets through its real AssetLoader. GLBs exercise
 * GLTFLoader + DRACOLoader + KTX2Loader, which decode in Web Workers with WASM.
 * Brewser documents only a main-thread Worker shim, so this is the key test.
 */
const SAMPLES: readonly { id: AssetId; label: string }[] = [
  { id: 'garibaldi', label: 'core fish (generated geometry)' },
  { id: 'seaTurtle', label: 'special creature (GLB)' },
  { id: 'acropora', label: 'coral formation (GLB)' },
  { id: 'anchored', label: 'aquatic plants / anchored life (GLB)' },
  { id: 'geology', label: 'rock formation (GLB)' },
];

const ASSET_TIMEOUT_MS = 20000;
/** A hang becomes a visible FAIL instead of a silent stop. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`TIMEOUT after ${ms / 1000} s (never settled)`)),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

const h = createHarness('Stage 3 — Representative Cozy Diver assets');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x18585e);
scene.add(new THREE.HemisphereLight(0xc7f2e0, 0x546b56, 2.6));
const sun = new THREE.DirectionalLight(0xfff1cf, 2.5);
sun.position.set(-3, 8, 5);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(
  55,
  innerWidth / innerHeight,
  0.05,
  200,
);
const loader = new AssetLoader(undefined, undefined, renderer);
const leases: AssetLease[] = [];
const mixers: THREE.AnimationMixer[] = [];

async function run(): Promise<void> {
  let x = 0;
  for (const { id, label } of SAMPLES) {
    const begun = performance.now();
    try {
      const lease = await withTimeout(loader.acquire(id), ASSET_TIMEOUT_MS);
      leases.push(lease);
      const box = new THREE.Box3().setFromObject(lease.model);
      const size = box.getSize(new THREE.Vector3());
      const scale = 2 / Math.max(size.x, size.y, size.z, 1e-3);
      lease.model.scale.setScalar(scale);
      lease.model.position.set(x, 0, 0);
      x += 2.6;
      scene.add(lease.model);
      if (lease.animations.length) {
        const mixer = new THREE.AnimationMixer(lease.model);
        mixer.clipAction(lease.animations[0]).play();
        mixers.push(mixer);
      }
      h.pass(
        `${id}: ${label} in ${(performance.now() - begun).toFixed(0)} ms, ${lease.animations.length} clips`,
      );
    } catch (error) {
      h.fail(`${id}: ${label}`, error);
    }
  }
  camera.position.set((x - 2.6) / 2, 1.5, 6);
  camera.lookAt((x - 2.6) / 2, 0, 0);
  renderer.render(scene, camera);
  h.log(
    `GPU memory: geometries ${renderer.info.memory.geometries}, textures ${renderer.info.memory.textures}, programs ${renderer.info.programs?.length ?? 'n/a'}`,
  );
  // Disposal: release every lease and the cache; geometry count must drop.
  const before = renderer.info.memory.geometries;
  let frames = 0,
    previous = 0;
  const tick = (now: number): void => {
    const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
    previous = now;
    for (const mixer of mixers) mixer.update(dt);
    renderer.render(scene, camera);
    if (++frames === 180) {
      h.pass('180 animated frames');
      for (const lease of leases) {
        scene.remove(lease.model);
        lease.release();
      }
      loader.dispose();
      renderer.render(scene, camera);
      const after = renderer.info.memory.geometries;
      if (after < before)
        h.pass(`disposal released GPU geometry (${before} → ${after})`);
      else h.fail(`disposal did not release geometry (${before} → ${after})`);
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
run().catch((error: unknown) => h.fail('stage 3', error));
