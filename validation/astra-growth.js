// One warm-up and four synchronous draws per fixed inspection camera.
export default function growth(world, renderer) {
  const { camera, scene } = world;
  const groups = world.environment.ship.growthMeshes.map((g) => g.mesh);
  const names = [
    'Wreck encrusting sponges',
    'Wreck soft corals',
    'Wreck barrel sponges',
  ];
  const triangles = (g) => (g.index?.count ?? g.attributes.position.count) / 3;
  const templates = groups
    .filter((m) => names.includes(m.name))
    .map((m) => {
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox;
      return {
        name: m.name,
        count: m.count,
        triangles: triangles(m.geometry),
        bounds: [...b.min, ...b.max],
        placements: Array.from(m.instanceMatrix.array.slice(0, 16 * m.count)),
      };
    });
  const views = {},
    images = {};
  for (const [name, pose] of Object.entries({
    deck: [2, 8.4, -25, 0, -0.52],
    exterior: [6, 12.5, -20, 0.55, -0.4],
    hold: [0, 2.8, -27.5, 0, -0.05],
  })) {
    camera.position.fromArray(pose);
    camera.rotation.set(pose[4], pose[3], 0, 'YXZ');
    const gl = renderer.getContext(),
      pixel = new Uint8Array(4),
      samples = [];
    for (let i = 0; i < 5; i++) {
      renderer.info.reset();
      const t = performance.now();
      world.render(1, true, 0, false, {
        active: false,
        position: camera.position,
        velocity: { x: 0, y: 0, z: 0 },
      });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      if (i) samples.push(Math.round(performance.now() - t));
    }
    const batches = {};
    scene.traverseVisible((m) => {
      if (m.isInstancedMesh && names.some((n) => m.name.startsWith(n)))
        batches[m.name] = triangles(m.geometry) * m.count;
    });
    views[name] = {
      samples,
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
      batches,
    };
    images[name] = renderer.domElement
      .toDataURL('image/jpeg', 0.95)
      .split(',')[1];
  }
  return { templates, views, images };
}
