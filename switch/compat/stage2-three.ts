import * as THREE from 'three';
import { createHarness } from './harness';
import { FrameStats } from '../../src/platform/diagnostics';

const h = createHarness('Stage 2 — Basic Three.js');
try {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  document.body.append(renderer.domElement);
  h.pass(`WebGLRenderer created (WebGL2: ${renderer.capabilities.isWebGL2})`);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x18585e);
  const camera = new THREE.PerspectiveCamera(
    60,
    innerWidth / innerHeight,
    0.1,
    50,
  );
  camera.position.set(0, 1.5, 5);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xfff1cf, 2.5);
  sun.position.set(-3, 6, 4);
  scene.add(sun);
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xe07a5f }),
  );
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x81b29a }),
  );
  cube.position.x = -1.2;
  ball.position.set(1.2, 0, -0.6); // overlaps depth-wise to exercise depth test
  scene.add(cube, ball);
  const stats = new FrameStats();
  let previous = 0,
    frames = 0;
  const tick = (now: number): void => {
    const dt = previous ? (now - previous) / 1000 : 0;
    previous = now;
    stats.push(dt);
    cube.rotation.set(now / 900, now / 700, 0);
    renderer.render(scene, camera);
    if (++frames === 120)
      h.pass(
        `120 frames rendered, avg ${stats.averageFps.toFixed(1)} fps, draws ${renderer.info.render.calls}`,
      );
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
} catch (error) {
  h.fail('Three.js initialization', error);
}
