// Fixed vegetation views per world: triangles, draws, synchronous draw times and stills.
// A09 compares these before and after. Motion strips step the scene's own update loop.
const VIEWS = {
  KelpForest: {
    lane: [0, 6, -22, 0, 0],
    grove: [-9, 4, -30, 0.5, 0.12],
    canopy: [4, 14, -26, -0.5, 0.35],
    floor: [6, 1.6, -24, 0.9, 0.1],
    wall: [0, 2.2, -20, Math.PI, 0.05],
  },
  SeaCave: { pool: [0, 3, -16, 0, -0.1] },
  UnderIce: { garden: [0, 4, -18, 0, -0.15] },
  Shipwreck: { deck: [2, 8.4, -25, 0, -0.52] },
};
const CLOSE = {
  SeaCave: 'Cave kelp',
  UnderIce: 'Bushy brown algae',
  Shipwreck: 'Wreck attached algae',
};
const PLANTS =
  /^Kelp stalks|^Kelp wall kelp|algae|^Cave kelp|grass|Caulerpa|Halimeda|alga/i;
const triangles = (g) => (g.index?.count ?? g.attributes.position.count) / 3;
const vertices = (g) => g.attributes.position.count;

export default function vegetation(world, renderer, name) {
  const { camera, scene } = world,
    gl = renderer.getContext(),
    pixel = new Uint8Array(4),
    images = {},
    views = {};
  const draw = (dt = 0, reduced = true) => {
    renderer.info.reset();
    const t = performance.now();
    world.render(1, true, dt, !reduced, {
      active: false,
      position: camera.position,
      velocity: { x: 0, y: 0, z: 0 },
    });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return Math.round(performance.now() - t);
  };
  const placements = {};
  scene.traverse((m) => {
    if (m.isInstancedMesh && PLANTS.test(m.name) && !/distant$/.test(m.name))
      placements[m.name] = Array.from(
        m.instanceMatrix.array.slice(0, 16 * m.count),
      );
  });
  for (const [view, pose] of Object.entries(VIEWS[name])) {
    camera.position.fromArray(pose);
    camera.rotation.set(pose[4], pose[3], 0, 'YXZ');
    const samples = [];
    for (let i = 0; i < 5; i++) {
      const ms = draw();
      if (i) samples.push(ms);
    }
    const batches = {};
    let plantTriangles = 0,
      plantVertices = 0;
    scene.traverseVisible((m) => {
      if (!m.isInstancedMesh || !PLANTS.test(m.name)) return;
      const n = triangles(m.geometry) * m.count;
      batches[m.name] = n;
      plantTriangles += n;
      plantVertices += vertices(m.geometry) * m.count;
    });
    views[view] = {
      samples,
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
      plantTriangles,
      plantVertices,
      batches,
    };
    images[view] = renderer.domElement
      .toDataURL('image/jpeg', 0.93)
      .split(',')[1];
  }
  // Motion: the first view again as the current passes, stepping only the plants. The share of
  // changed pixels must be zero with reduced motion on.
  const [first, pose] = Object.entries(VIEWS[name])[0],
    step = (seconds, reduced) => {
      for (let i = 0; i < seconds * 20; i++) {
        world.stalks?.update(0.05, true, reduced);
        // Only the plants: an environment's own update also moves its caustics.
        world.environment.youngKelp?.update(0.05, true, reduced);
        world.environment.algae?.forEach((a) => a.update(0.05, true, reduced));
        world.environment.ship?.update(0.05, true, reduced);
      }
    },
    snap = () => {
      draw();
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl,
        data = new Uint8Array(w * h * 4);
      // Straight after a draw without preserving the buffer: draw once more, then read it all.
      world.render(1, true, 0, false, {
        active: false,
        position: camera.position,
        velocity: { x: 0, y: 0, z: 0 },
      });
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return data;
    },
    changed = (a, b) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4)
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) > 6) n++;
      return +((n / (a.length / 4)) * 100).toFixed(2);
    };
  camera.position.fromArray(pose);
  camera.rotation.set(pose[4], pose[3], 0, 'YXZ');
  // The wreck's algae are knee-high among its corals: stand over one on the deck.
  const close = CLOSE[name] && scene.getObjectByName(CLOSE[name]);
  if (close) {
    const update = world.visibility?.update,
      stand = (matrix) => {
        // Out along its own growth (some grow sideways from the hull), then a step to one side.
        const up = camera.position.clone().setFromMatrixColumn(matrix, 1),
          size = up.length(),
          target = camera.position.clone().setFromMatrixPosition(matrix);
        target.addScaledVector(up, 0.5);
        camera.position.copy(target).addScaledVector(up, 0.8);
        camera.position.y += size * 0.4;
        camera.position.z += size * 2;
        camera.lookAt(target);
      };
    // Many are buried among other growth: take the one that hiding the algae changes most.
    world.visibility?.update(camera, true);
    const Matrix = camera.matrixWorld.constructor,
      all = Array.from(
        { length: update ? Math.min(12, close.count) : 1 },
        (_, i) =>
          new Matrix()
            .fromArray(close.instanceMatrix.array, i * 16)
            .premultiply(close.matrixWorld),
      );
    let best = -1,
      chosen = all[0];
    for (const matrix of update ? all : []) {
      stand(matrix);
      const seen = snap();
      world.visibility.update = () => {};
      close.visible = false;
      const share = changed(seen, snap());
      close.visible = true;
      world.visibility.update = update;
      if (share > best) {
        best = share;
        chosen = matrix;
      }
    }
    stand(chosen);
  }
  let last = snap();
  step(5, true);
  const still = changed(last, snap()),
    moving = [];
  for (let i = 1; i <= 3; i++) {
    step(4, false);
    const now = snap();
    images[`${first}-motion-${i}`] = renderer.domElement
      .toDataURL('image/jpeg', 0.93)
      .split(',')[1];
    moving.push(changed(last, now));
    last = now;
  }
  return { views, images, placements, motion: { still, moving } };
}
