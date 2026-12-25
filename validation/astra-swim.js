// Evaluated only in a local Vite tab. No runtime hooks ship with the game.
export default async function journey({
  dense,
  frames,
  rounds,
  quick,
  minutes = 0,
}) {
  const a = window.audit,
    r = a.world.renderer,
    gl = r.getContext();
  const cfg = {
    ...(await import('/src/config/passage.ts')),
    ...(await import('/src/config/wreck.ts')),
  };
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const report = {
    device: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    minutes,
    renderer: gl.getParameter(gl.RENDERER),
    timer: !!ext,
    size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    quick,
    rounds: [],
  };
  const raf = () => new Promise(requestAnimationFrame);
  const ids = ['outer', 'kelp', 'wreck', 'cave', 'ice'];
  const assets = () =>
    [a.world.reefLoader, a.world.authored.loader].flatMap((loader) =>
      [...loader.entries].map(([id, entry]) => ({ id, refs: entry.refs })),
    );
  const memory = () => ({
    ...r.info.memory,
    programs: r.info.programs.length,
    reef: a.world.reefLoader.leased,
    fish: a.world.authored.loader.leased,
    heap: performance.memory?.usedJSHeapSize,
  });
  const stats = (values) => {
    if (!values.length) return null;
    const sorted = [...values].sort((x, y) => x - y);
    const [p50, p95, p99] = [0.5, 0.95, 0.99].map(
      (p) => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(3),
    );
    return { n: values.length, p50, p95, p99 };
  };
  const place = ([x, y, z, yaw = 0, pitch = 0]) => {
    Object.assign(a.state.position, { x, y, z });
    a.state.neutralDepth = y;
    for (const v of [a.state.velocity, a.state.thrust])
      Object.assign(v, { x: 0, y: 0, z: 0 });
    Object.assign(a.controls, { yaw, pitch });
    a.controls.clear();
  };
  const key = (down) =>
    document.dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'KeyW' }),
    );
  const manage = (dt) => {
    for (const id of ids) a['manage' + id[0].toUpperCase() + id.slice(1)](dt);
  };
  const measure = async (name, done) => {
    const interval = [],
      cpu = [],
      gpu = [],
      queries = [],
      triangles = [],
      calls = [],
      miniature = [],
      miniCPU = [];
    const original = r.render;
    r.render = function (scene, camera) {
      const start = performance.now(),
        before = r.info.render.triangles;
      const result = original.call(this, scene, camera);
      if (camera === a.office.miniatureCamera) {
        miniature.push(r.info.render.triangles - before);
        miniCPU.push(performance.now() - start);
      }
      return result;
    };
    await raf();
    let previous = performance.now();
    const reset = r.info.autoReset;
    try {
      for (let i = 0; !done(i); i++) {
        if (i > Math.max(600, frames))
          throw Error(name + ' timed out ' + JSON.stringify(a.state.position));
        if (!a.controls.locked || document.hidden || a.settings.reducedMotion)
          throw Error('Inactive swim');
        const q = ext ? gl.createQuery() : null;
        if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        r.info.autoReset = false;
        r.info.reset();
        const t = performance.now();
        a.frameStep(t);
        cancelAnimationFrame(a.frame);
        cpu.push(performance.now() - t);
        triangles.push(r.info.render.triangles);
        calls.push(r.info.render.calls);
        r.info.autoReset = reset;
        if (q) {
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          queries.push(q);
        }
        await raf();
        const now = performance.now();
        interval.push(now - previous);
        previous = now;
        if (gl.isContextLost()) throw Error('WebGL context lost');
      }
      for (
        let i = 0;
        queries.length &&
        i < 60 &&
        !gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE);
        i++
      )
        await raf();
      if (ext && !gl.getParameter(ext.GPU_DISJOINT_EXT))
        for (const q of queries)
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
            gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
    } finally {
      for (const q of queries) gl.deleteQuery(q);
      r.info.autoReset = reset;
      r.render = original;
    }
    console.log('Astra ' + name + ' ' + interval.length);
    return {
      name,
      frameMs: stats(interval),
      mainThreadMs: stats(cpu),
      gpuMs: stats(gpu),
      triangles: stats(triangles),
      calls: stats(calls),
      miniTriangles: stats(miniature),
      miniSubmitMs: stats(miniCPU),
      memory: memory(),
    };
  };
  const sim = a.world.aquarium.fish.simulation;
  report.population = sim.fish.length;
  if (dense && report.population !== 61)
    throw Error('Dense population missing');
  const checkpoints = {
    aquarium: [0, 5, 10, 0, -0.1],
    outer: [0, 5, -36, 0, -0.2],
    kelp: [0, 6, -22],
    wreck: [6, 12.5, -20, 0.55, -0.4],
    hold: [0, 2.8, -27.5],
    cave: [0, 5, -14],
    ice: [0, 6, -16],
  };
  const swim = async (name, results) => {
    place(checkpoints[name]);
    key(true);
    const { x, y, z } = a.state.position;
    const sample = await measure(name, (i) => i >= frames);
    key(false);
    const p = a.state.position;
    sample.travel = Math.hypot(p.x - x, p.y - y, p.z - z);
    if (
      !a.state.moving ||
      !sample.travel ||
      a.waterWorld !== (name === 'hold' ? 'wreck' : name)
    )
      throw Error('Invalid swim ' + name);
    results.push(sample);
  };
  cancelAnimationFrame(a.frame);
  report.office = await measure('office', (i) => i >= frames);
  a.controls.turn(Math.PI);
  report.away = await measure('away', (i) => i >= 3);
  if (report.away.miniTriangles) throw Error('Hidden tank still submitted');
  a.controls.turn(-Math.PI);
  a.cut('aquarium');
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  for (let n = 0; n < rounds || elapsed() < minutes * 60000; n++) {
    const row = {
      startMs: elapsed(),
      visit: n + 1,
      start: memory(),
      swims: [],
      transitions: [],
    };
    report.rounds.push(row);
    row.assetsBefore = assets();
    const advance = sim.advance,
      calculate = sim.schooling.calculate;
    const movement = [],
      school = [];
    sim.schooling.calculate = function () {
      const t = performance.now();
      calculate.call(this);
      school.push(performance.now() - t);
    };
    sim.advance = function (...args) {
      const t = performance.now();
      advance.apply(this, args);
      movement.push(performance.now() - t);
    };
    try {
      await swim('aquarium', row.swims);
    } finally {
      sim.advance = advance;
      sim.schooling.calculate = calculate;
    }
    row.simulationMs = stats(movement);
    row.schoolingMs = stats(school);
    if (dense) {
      row.endMs = elapsed();
      continue;
    }
    for (const [id, gate, vertical] of [
      ['outer', 'CREVICE_FRAME'],
      ['kelp', 'CLEFT_FRAME'],
      ['wreck', 'SINKHOLE_FRAME', -1],
      ['kelp', 'WRECK_FRAME', 1],
      ['cave', 'GROTTO_FRAME'],
      ['ice', 'ICE_GATE_FRAME'],
    ]) {
      const { origin: o, forward: f } = cfg[gate];
      const startPose = vertical
        ? [o.x, o.y - vertical * 0.1, o.z, 0, vertical * 1.45]
        : [o.x - f.x * 0.1, o.y, o.z - f.z * 0.1, Math.atan2(-f.x, -f.z)];
      place(startPose);
      if (id === 'wreck') place([o.x, -2, o.z, 0, -1.45]);
      const start = performance.now(),
        resident = !!a[id]?.isReady;
      const ready = () =>
        a[id]?.isReady && (id !== 'outer' || a.outer.isReefReady);
      let loading;
      if (quick) {
        while (!ready()) {
          if (performance.now() - start > 180000)
            throw Error('Load timeout ' + id);
          manage(0.016);
          await raf();
        }
      } else if (!ready()) loading = await measure('loading ' + id, ready);
      console.log('Astra ready ' + id);
      place(startPose);
      const fish = () =>
        (a[id].schools ?? a[id].life.schools).fish.simulation.fish;
      const before = new Map(
        fish().map((f) => [
          f.id,
          { entity: f, phase: f.phase, position: { ...f.position } },
        ]),
      );
      const continuity = () => {
        let changed = 0,
          replaced = 0,
          maxTravel = 0,
          maxPhase = 0;
        for (const f of fish()) {
          const old = before.get(f.id);
          if (old?.entity !== f) {
            replaced++;
            continue;
          }
          const { x, y, z } = old.position,
            delta = f.phase - old.phase;
          if (delta !== 0) changed++;
          maxPhase = Math.max(
            maxPhase,
            Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))),
          );
          maxTravel = Math.max(
            maxTravel,
            Math.hypot(x - f.position.x, y - f.position.y, z - f.position.z),
          );
        }
        if (!Number.isFinite(maxPhase + maxTravel))
          throw Error('Invalid school pose ' + id);
        return {
          before: before.size,
          count: fish().length,
          replaced,
          changed,
          maxTravel,
          maxPhase,
        };
      };
      const waitMs = Math.round(performance.now() - start);
      key(true);
      const crossing = await measure('cross ' + id, () => a.waterWorld === id);
      key(false);
      row.transitions.push({
        id,
        resident,
        waitMs,
        totalMs: Math.round(performance.now() - start),
        loading,
        crossing,
        activation: continuity(),
      });
      if (gate !== 'WRECK_FRAME') {
        await swim(id, row.swims);
        row.transitions.at(-1).afterSwim = continuity();
      }
      if (id === 'wreck') await swim('hold', row.swims);
    }
    a.setWaterWorld('aquarium');
    place(checkpoints.aquarium);
    manage(cfg.PASSAGE.releaseDelay + 1);
    if (ids.some((id) => a[id])) throw Error('World still resident');
    await raf();
    await raf();
    window.gc?.();
    row.released = memory();
    row.assetsAfter = assets();
    row.endMs = elapsed();
    console.log('Astra released ' + JSON.stringify(row.released));
  }
  report.elapsedMs = elapsed();
  return report;
}
