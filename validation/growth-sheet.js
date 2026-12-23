// Isolated template comparison. Every row uses the attachment proxy's bounds.
import * as THREE from 'three';
import { WRECK_GROWTH, growthTier } from '../src/environment/wreck/WreckGrowth';
import {
  coralGeometry,
  coralMaterial,
} from '../src/environment/shared/CoralLibrary';
export default function sheet() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(1200, 1050);
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 30);
  scene.background = new THREE.Color(0x11292f);
  const light = new THREE.DirectionalLight(0xffebca, 2.2);
  light.position.set(3, 6, 2);
  scene.add(light, new THREE.HemisphereLight(0xe2f8ff, 0x667381, 1.6));
  const rim = new THREE.DirectionalLight(0x92ecff, 1.4);
  rim.position.set(-1, 2, -2);
  scene.add(rim);
  let row = 0;
  for (const kind of WRECK_GROWTH.filter((k) => k.draw)) {
    const base = kind.build();
    base.computeBoundingBox();
    const bounds = base.boundingBox,
      center = bounds.getCenter(new THREE.Vector3());
    const radius = bounds.getSize(new THREE.Vector3());
    const scale = Math.max(radius.x, radius.y, radius.z);
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(...kind.palette[0]),
      vertexColors: true,
      flatShading: true,
      roughness: kind.surface === 'sponge' ? 0.98 : 0.72,
      side: THREE.DoubleSide,
    });
    const tiers = [
      base,
      growthTier(kind, bounds, 1),
      growthTier(kind, bounds, 0),
    ];
    camera.position
      .copy(center)
      .add(new THREE.Vector3(1, 0.9, 2).multiplyScalar(3));
    camera.lookAt(center);
    camera.zoom = 1.55 / scale;
    camera.updateProjectionMatrix();
    for (const [i, g] of tiers.entries()) {
      const mesh = new THREE.Mesh(g, material);
      scene.add(mesh);
      renderer.setViewport(400 * i, 350 * (2 - row), 400, 350);
      renderer.setScissor(400 * i, 350 * (2 - row), 400, 350);
      renderer.setScissorTest(true);
      camera.left = -400 / 350;
      camera.right = 400 / 350;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      scene.remove(mesh);
      g.dispose();
    }
    material.dispose();
    row++;
  }
  const png = renderer.domElement.toDataURL().split(',')[1];
  renderer.dispose();
  return png;
}

export function families() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(1440, 680);
  renderer.setScissorTest(true);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x102b35);
  const camera = new THREE.OrthographicCamera(
    -360 / 340,
    360 / 340,
    1,
    -1,
    0.01,
    50,
  );
  const key = new THREE.DirectionalLight(0xfff4da, 2.1);
  key.position.set(3, 5, 4);
  const fill = new THREE.DirectionalLight(0x89dcff, 1.9);
  fill.position.set(-2, 3, -3);
  scene.add(key, fill, new THREE.HemisphereLight(0xcdf5ff, 0x7e849d, 1.55));
  const material = coralMaterial();
  for (const [i, [family, shape, variant]] of [
    ['branching', 0, 3],
    ['plate', 1, 0],
    ['brain', 0, 2],
    ['fan', 1, 2],
    ['cauliflower', 1, 1],
    ['soft', 1, 1],
    ['massive', 2, 0],
    ['sponge', 0, 2],
  ].entries()) {
    const geometry = coralGeometry({ family, shape, variant, seed: 29 });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    const center = geometry.boundingBox.getCenter(new THREE.Vector3());
    camera.position
      .copy(center)
      .add(new THREE.Vector3(1, 1.35, 3).multiplyScalar(3));
    camera.lookAt(center);
    const dimensions = geometry.boundingBox.getSize(new THREE.Vector3());
    camera.zoom = 1.62 / Math.max(dimensions.x, dimensions.y, dimensions.z);
    camera.updateProjectionMatrix();
    const x = (i % 4) * 360,
      y = i < 4 ? 340 : 0;
    renderer.setViewport(x, y, 360, 340);
    renderer.setScissor(x, y, 360, 340);
    renderer.render(scene, camera);
    scene.remove(mesh);
    geometry.dispose();
  }
  material.dispose();
  const png = renderer.domElement.toDataURL().split(',')[1];
  renderer.dispose();
  return png;
}
