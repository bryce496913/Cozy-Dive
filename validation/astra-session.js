// Browser side of astra-session.py. Evaluated only in a local Vite tab.
const app = window.audit,
  tank = app.world,
  { renderer } = tank,
  raf = () => new Promise(requestAnimationFrame);

export async function ready() {
  const [ok] = await Promise.all([tank.prepared, app.office.prepared]);
  if (!ok) throw Error('Aquarium startup failed');
}
const stats = (values) => {
  const s = [...values].sort((a, b) => a - b),
    at = (p) => +s[Math.ceil(p * s.length) - 1].toFixed(1);
  return { n: s.length, p50: at(0.5), p95: at(0.95), longest: at(1) };
};
export const memory = () => ({
  gpuMB: window.gpuLedger(),
  ...renderer.info.memory,
});
/** Morph targets by geometry: what each creature costs, largest first. */
function morphs(scene) {
  const seen = new Map();
  scene.traverse((o) => {
    const g = o.geometry,
      targets = g?.morphAttributes?.position;
    if (!targets?.length || seen.has(g)) return;
    const per = 1 + !!g.morphAttributes.normal + !!g.morphAttributes.color;
    seen.set(g, {
      name: o.name,
      vertices: g.attributes.position.count,
      targets: targets.length,
      MB: +(
        (g.attributes.position.count * per * targets.length * 16) /
        1048576
      ).toFixed(2),
    });
  });
  const all = [...seen.values()].sort((a, b) => b.MB - a.MB);
  return {
    meshes: all.length,
    MB: +all.reduce((s, m) => s + m.MB, 0).toFixed(1),
    largest: all.slice(0, 5),
  };
}
let world;
export async function enter(name) {
  if (name === 'aquarium') return { ...memory(), morphs: morphs(tank.scene) };
  cancelAnimationFrame(app.frame);
  const key = name + 'Scene',
    Scene = (await import(`/src/rendering/${key}.ts`))[key],
    libraries = {
      fish: tank.authored.loader,
      reef: tank.reefLoader,
      plants: tank.aquarium.plants.material,
      soundSpots: app.tankSoundSpots.length,
    };
  world = Scene.build
    ? await Scene.build(renderer, libraries)
    : new Scene(renderer, libraries);
  world.begin?.();
  if (
    !(await world.prepared) ||
    (world.reefPrepared && !(await world.reefPrepared))
  )
    throw Error(name + ' preparation failed');
  if (world.reef?.grown) await world.reef.grown;
  world.camera.position.set(0, 5, -20);
  world.render(1, true, 0, false, {
    position: world.camera.position,
    velocity: { x: 0, y: 0, z: 0 },
    active: false,
  });
  return { ...memory(), morphs: morphs(world.scene) };
}
export async function leave() {
  world?.dispose();
  world = undefined;
  await new Promise((r) => setTimeout(r, 300));
  return memory();
}
/** Rounds of real tank edits: fill it, undo, take things out, fish and babies in and out. */
export async function edits(rounds) {
  const editor = app.tankEditor,
    { TANK_ITEMS, TANK_CAP } = await import('/src/catalog/catalog.ts'),
    { TANK_BABIES } = await import('/src/config/babies.ts'),
    { TANK_FISH } = await import('/src/config/tankFish.ts');
  while (!editor.model || !editor.artReady) await raf();
  cancelAnimationFrame(app.frame);
  // Everything offered, without playing through the discoveries first. Nothing is saved.
  const every = [...TANK_ITEMS, ...TANK_BABIES, ...TANK_FISH]
      .map((i) => i.sighting)
      .filter(Boolean)
      .map((id) => ({ id })),
    model = editor.model,
    out = [];
  editor.persist = () => {};
  const spots = [];
  for (let x = -14; x <= 14; x += 2)
    for (let z = -12; z <= 12; z += 2) spots.push([x, z]);
  let seed = 7;
  const random = () =>
    (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32;
  for (let round = 0; round < rounds; round++) {
    const cost = [];
    const edit = (f) => {
      const t = performance.now();
      const done = f();
      if (done !== false) cost.push(performance.now() - t);
      return done;
    };
    let placed = 0,
      fish = 0,
      babies = 0;
    for (let n = 0; n < 160 && model.items.length < TANK_CAP; n++) {
      const kind = TANK_ITEMS[(n + round * 5) % TANK_ITEMS.length].kind,
        [x, z] = spots[Math.floor(random() * spots.length)];
      model.begin(kind);
      model.aim({ x, y: model.context.surface(x, z), z });
      if (!model.valid) {
        model.cancel();
        continue;
      }
      edit(() => {
        model.place();
        editor.changed(false);
      });
      placed++;
      if (n % 8 === 0) await raf();
    }
    for (const f of TANK_FISH)
      if (
        edit(
          () =>
            model.addFish(f.species ?? f.id, every).ok &&
            editor.fishChanged(false),
        )
      )
        fish++;
    for (const b of TANK_BABIES)
      if (
        edit(
          () =>
            model.addBaby(b.id, every) && (editor.babiesChanged(false), true),
        )
      )
        babies++;
    for (let i = 0; i < 12; i++) {
      app.frameStep(performance.now());
      cancelAnimationFrame(app.frame);
      await raf();
    }
    const full = memory();
    for (let i = 0; i < 6; i++) edit(() => editor.undo());
    for (const i of [...model.items])
      edit(() => {
        model.remove(i.id);
        editor.changed(false);
      });
    model.reset();
    edit(() => {
      editor.changed(false);
      editor.babiesChanged(false);
      editor.fishChanged(false);
    });
    tank.babies?.dispose();
    tank.babies = undefined;
    for (let i = 0; i < 4; i++) {
      app.frameStep(performance.now());
      cancelAnimationFrame(app.frame);
      await raf();
    }
    out.push({
      round: round + 1,
      placed,
      fish,
      babies,
      editMs: stats(cost),
      full,
      empty: memory(),
    });
  }
  return out;
}
/** The same view with the display on and off (photo mode), and a picture taken in it. */
export async function photo(frames) {
  const out = {};
  for (const on of [false, true, false, true]) {
    app.ui.setPhoto(on);
    const times = [];
    let last = performance.now();
    for (let i = 0; i < frames; i++) {
      await raf();
      const now = performance.now();
      times.push(now - last);
      last = now;
    }
    (out[on ? 'photo' : 'display'] ??= []).push(stats(times));
  }
  const hud = getComputedStyle(document.querySelector('.photo-note')).opacity;
  const begun = performance.now();
  app.frameStep(performance.now());
  cancelAnimationFrame(app.frame);
  const picture = renderer.domElement.toDataURL('image/png');
  app.frame = requestAnimationFrame(app.tick);
  app.ui.setPhoto(false);
  return {
    ...out,
    noteOpacity: hud,
    pictureMs: Math.round(performance.now() - begun),
    pictureKB: Math.round(picture.length / 1365),
    memory: memory(),
  };
}
/**
 * Real play for a while: the same swim round the tank again and again, so each lap can be held
 * against the first. Laps that grow slower on a real device are heat; memory that grows is a leak.
 */
export async function sustain(seconds) {
  const key = (type) =>
    document.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW' }));
  const count = Math.max(2, Math.round(seconds / 15)),
    span = (seconds * 1000) / count,
    laps = [],
    before = memory();
  // The first lap only warms things up.
  for (let lap = -1; lap < count; lap++) {
    Object.assign(app.state.position, { x: 0, y: 5, z: 6 });
    app.state.neutralDepth = 5;
    for (const v of [app.state.velocity, app.state.thrust])
      Object.assign(v, { x: 0, y: 0, z: 0 });
    key('keydown');
    const times = [],
      begun = performance.now();
    let last = begun;
    for (let t = 0; t < span;) {
      app.controls.yaw = (t / span) * Math.PI * 2;
      await raf();
      const now = performance.now();
      t = now - begun;
      times.push(now - last);
      last = now;
    }
    key('keyup');
    if (lap >= 0) laps.push(stats(times));
  }
  return {
    fish: tank.aquarium.fish.simulation.fish.length,
    laps,
    before,
    after: memory(),
    outerLoaded: !!app.outer,
    details: app.sessionLog.text(),
  };
}
