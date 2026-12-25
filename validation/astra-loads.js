// Browser side of astra-loads.py: build one streamed world, warm it up, let it go.
export async function ready() {
  const app = window.audit;
  const [ok] = await Promise.all([app.world.prepared, app.office.prepared]);
  if (!ok) throw Error('Aquarium startup failed');
  cancelAnimationFrame(app.frame);
}
/** One number for each named mesh: where it stands and its exact shape (to compare visits). */
function prints(scene) {
  const out = {},
    bits = new Float32Array(1),
    word = new Uint32Array(bits.buffer);
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    let h = out[o.name] ?? 1;
    const mix = (list, n) => {
      for (let i = 0; i < n; i++) {
        bits[0] = list[i];
        h = Math.imul(h ^ word[0], 0x01000193) >>> 0;
      }
    };
    mix(o.matrixWorld.elements, 16);
    const p = o.geometry.getAttribute('position').array;
    mix(p, p.length);
    if (o.isInstancedMesh) mix(o.instanceMatrix.array, o.count * 16);
    out[o.name] = h;
  });
  return out;
}
export async function load(name) {
  const app = window.audit,
    { renderer } = app.world,
    key = name + 'Scene',
    begun = performance.now(),
    Scene = (await import(`/src/rendering/${key}.ts`))[key],
    module = performance.now() - begun;
  const raf = window.requestAnimationFrame;
  let frames = 0,
    waiting = 0,
    idle = 0;
  // How long the build only waits for the next frame, as opposed to working.
  window.requestAnimationFrame = (f) => {
    frames++;
    if (!waiting++) idle -= performance.now();
    return raf((t) => {
      if (!--waiting) idle += performance.now();
      f(t);
    });
  };
  // Freezes: tasks over 50 ms, which a swimmer would feel as a stutter.
  const tasks = [],
    observer = new PerformanceObserver((list) => {
      for (const t of list.getEntries()) tasks.push(Math.round(t.duration));
    });
  observer.observe({ type: 'longtask' });
  const libraries = {
    fish: app.world.authored.loader,
    reef: app.world.reefLoader,
    plants: app.world.aquarium.plants.material,
    soundSpots: app.tankSoundSpots.length,
  };
  try {
    const world = Scene.build
        ? await Scene.build(renderer, libraries)
        : new Scene(renderer, libraries),
      built = performance.now() - begun;
    world.begin?.();
    if (
      !(await world.prepared) ||
      (world.reefPrepared && !(await world.reefPrepared))
    )
      throw Error(`${name} preparation failed`);
    const ms = performance.now() - begun,
      pieces = {};
    for (const [k, v] of Object.entries(world.buildStats?.pieces ?? {}))
      pieces[k] = Math.round(v);
    await new Promise((r) => setTimeout(r));
    observer.disconnect();
    if (world.reef?.grown) await world.reef.grown;
    const print = prints(world.scene);
    const memory = { ...renderer.info.memory };
    world.dispose();
    await new Promise((r) => setTimeout(r, 300));
    return {
      ms: Math.round(ms),
      module: Math.round(module),
      build: Math.round(built),
      prepare: Math.round(ms - built),
      frames,
      frameWait: Math.round(idle),
      freezes: tasks.sort((a, b) => b - a).slice(0, 5),
      frozen: tasks.reduce((s, t) => s + t, 0),
      loaded: memory,
      after: { ...renderer.info.memory },
      pieces,
      print,
    };
  } finally {
    window.requestAnimationFrame = raf;
  }
}
