// Evaluated in a local Vite tab. Photographs every distinct model in a place, alone, with its own
// material and the place's own lights, and counts what it costs.
import * as THREE from 'three';

const count = (g) => (g.index?.count ?? g.attributes.position?.count ?? 0) / 3;
function bytes(g) {
  let n = g.index?.array.byteLength ?? 0;
  for (const a of Object.values(g.attributes))
    if (!a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute)
      n += a.array?.byteLength ?? 0;
  for (const list of Object.values(g.morphAttributes))
    for (const a of list) n += a.array.byteLength;
  return n;
}

export default async function modelSheet(world, renderer, size = 240) {
  const scene = world.scene ?? world.root,
    entries = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const key = o.geometry.uuid + (o.material.uuid ?? ''),
      e = entries.get(key) ?? {
        name: o.name || o.parent?.name || o.geometry.type,
        each: Math.round(count(o.geometry)),
        meshes: 0,
        copies: 0,
        bytes: bytes(o.geometry),
        source: o,
      };
    e.meshes++;
    // The instances the scene holds, not only those in front of the camera now.
    e.copies += o.isInstancedMesh ? o.instanceMatrix.count : 1;
    entries.set(key, e);
  });
  const list = [...entries.values()],
    lights = [],
    stage = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(28, 1, 0.01, 200);
  scene.traverse((o) => {
    if (o.isLight && !o.isPointLight && !o.isSpotLight) lights.push(o.clone());
  });
  for (const l of lights) {
    stage.add(l);
    if (l.target) stage.add(l.target);
  }
  stage.add(new THREE.AmbientLight(0xffffff, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(3, 6, 5);
  stage.add(key);
  stage.background = new THREE.Color(0x30505c);
  stage.environment = scene.environment;
  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 }),
    pixels = new Uint8Array(size * size * 4),
    canvas = document.createElement('canvas'),
    page = canvas.getContext('2d');
  canvas.width = canvas.height = size;
  for (const e of list) {
    const o = e.source,
      g = o.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const { center, radius } = g.boundingSphere,
      copy = new THREE.Mesh(g, o.material);
    if (o.morphTargetInfluences)
      copy.morphTargetInfluences = o.morphTargetInfluences.map(() => 0);
    copy.frustumCulled = false;
    const scale = new THREE.Vector3(),
      m = new THREE.Matrix4();
    if (o.isInstancedMesh) {
      o.getMatrixAt(0, m);
      m.premultiply(o.matrixWorld);
    } else m.copy(o.matrixWorld);
    scale.setFromMatrixScale(m);
    e.size = +(2 * radius * Math.max(scale.x, scale.y, scale.z)).toFixed(2);
    stage.add(copy);
    const d = radius / Math.sin((camera.fov * Math.PI) / 360);
    camera.near = d / 100;
    camera.far = d * 4;
    camera.position
      .set(0.62, 0.42, 0.75)
      .normalize()
      .multiplyScalar(d * 0.94)
      .add(center);
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    renderer.setRenderTarget(target);
    renderer.render(stage, camera);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
    renderer.setRenderTarget(null);
    stage.remove(copy);
    const image = page.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size * 4; x++) {
        const v = pixels[(size - 1 - y) * size * 4 + x] / 255;
        // The target is linear; the page is sRGB.
        image.data[y * size * 4 + x] =
          x % 4 === 3 ? 255 : 255 * Math.min(1, Math.pow(v, 1 / 2.2) * 1.05);
      }
    page.putImageData(image, 0, 0);
    e.image = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    delete e.source;
    await new Promise(requestAnimationFrame);
  }
  target.dispose();
  return list.sort((a, b) => b.each * b.copies - a.each * a.copies);
}
