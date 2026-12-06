import * as THREE from 'three';
import { createHarness } from './harness';
import { Aquarium } from '../../src/environment/Aquarium';

// Uses the real procedural Aquarium (rocks, plants, glass, motes, beams).
// Fish, special creatures and coral do not exist in Cozy Diver v0.1, so they
// cannot be tested here; no placeholders are substituted.
const h = createHarness('Stage 3 — Representative Cozy Diver assets');
h.log(
  'NOT TESTABLE: fish, special creature, coral (not present in v0.1 codebase)',
);
try {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  document.body.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x18585e);
  scene.add(new THREE.HemisphereLight(0xc7f2e0, 0x546b56, 2.6));
  const camera = new THREE.PerspectiveCamera(
    64,
    innerWidth / innerHeight,
    0.08,
    80,
  );
  camera.position.set(0, 4.6, 9);
  let aquarium = new Aquarium();
  scene.add(aquarium.root);
  h.pass(`Aquarium generated: ${aquarium.root.children.length} root objects`);
  renderer.render(scene, camera);
  const before = { ...renderer.info.memory };
  h.log(
    `GPU memory after first render: geometries ${before.geometries}, textures ${before.textures}`,
  );
  // Disposal cycle: dispose and rebuild 3 times; geometry count must not grow.
  for (let i = 0; i < 3; i++) {
    scene.remove(aquarium.root);
    aquarium.dispose();
    aquarium = new Aquarium();
    scene.add(aquarium.root);
    renderer.render(scene, camera);
  }
  const after = renderer.info.memory.geometries;
  if (after <= before.geometries)
    h.pass(`disposal stable (geometries ${before.geometries} → ${after})`);
  else h.fail(`geometry leak (${before.geometries} → ${after})`);
  let frames = 0;
  const tick = (now: number): void => {
    const t = now / 1000;
    aquarium.update(t, false); // plant sway + motes + beams animation
    camera.position.x = Math.sin(t * 0.2) * 3;
    camera.lookAt(0, 2, 0);
    renderer.render(scene, camera);
    if (++frames === 120)
      h.pass(
        '120 animated frames (plants swaying, transparency on glass/beams)',
      );
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
} catch (error) {
  h.fail('asset generation', error);
}
