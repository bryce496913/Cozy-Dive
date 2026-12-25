// Contact sheet of the coral library: a row per family, its three slots by two designs.
import * as THREE from 'three';
import {
  coralGeometry,
  coralMaterial,
} from '../src/environment/shared/CoralLibrary';

const W = 260,
  H = 240;
export default function sheet(families, detail = 1) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(W * 6, H * families.length);
  renderer.setScissorTest(true);
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-W / H, W / H, 1, -1, 0.01, 50),
    material = coralMaterial();
  scene.background = new THREE.Color(0x17404a);
  const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
  key.position.set(3, 6, 3);
  scene.add(key, new THREE.HemisphereLight(0xe2f8ff, 0x52646e, 1.5));
  families.forEach((family, row) => {
    for (let n = 0; n < 6; n++) {
      const g = coralGeometry({
          family,
          seed: 29,
          detail,
          shape: Math.floor(n / 2),
          design: n % 2,
          variant: (n + row) % 4,
        }),
        c = g.boundingSphere.center,
        mesh = new THREE.Mesh(g, material);
      camera.position.copy(c).add(new THREE.Vector3(1.2, 1.7, 3));
      camera.lookAt(c);
      camera.zoom = 0.92 / g.boundingSphere.radius;
      camera.updateProjectionMatrix();
      renderer.setViewport(W * n, H * (families.length - 1 - row), W, H);
      renderer.setScissor(W * n, H * (families.length - 1 - row), W, H);
      scene.add(mesh);
      renderer.render(scene, camera);
      scene.remove(mesh);
      g.dispose();
    }
  });
  const png = renderer.domElement.toDataURL().split(',')[1];
  material.dispose();
  renderer.dispose();
  return png;
}
