// Page side of playthrough.mjs: finds a way through the water, steers along it and looks at
// things. It only ever turns the view; the keys are held by the browser's own input, and the
// game's movement, collision and sightings journal do the rest.
import { COLLECTION } from '/src/collection/registry.ts';
import { ALL_FRAMES } from '/validation/playthrough-passages.js';
import { validPlacement } from '/src/catalog/catalog.ts';
import { VisitRoll } from '/src/creatures/visitRoll.ts';

/** Which album page belongs to which water. */
const PAGE = {
  aquarium: 'aquarium',
  outer: 'outer-reef',
  kelp: 'kelp-forest',
  wreck: 'shipwreck',
  cave: 'sea-cave',
  ice: 'antarctic',
};
const TICK = 100; // ms of game time a step
const CELL = 0.55; // m between the points a route may use
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function install(app) {
  const { renderer } = app.world,
    draw = renderer.render;
  let ticking = false,
    present = false,
    count = 0,
    clock = 0;
  // Software rendering is far slower than the game: one step in 60 is drawn.
  renderer.render = function (...args) {
    if (!ticking || present) return draw.apply(this, args);
  };
  const loads = {},
    loaded = app.sessionLog.loaded.bind(app.sessionLog);
  app.sessionLog.loaded = (id, ms) => {
    loads[id] = Math.round(ms);
    loaded(id, ms);
  };
  const here = () =>
    app.mode === 'office' ? app.walk.position : app.state.position;
  const frame = () =>
    new Promise((r) =>
      requestAnimationFrame(() => {
        cancelAnimationFrame(app.frame);
        r();
      }),
    );
  /** One step of the game. */
  const tick = () => {
    cancelAnimationFrame(app.frame);
    clock = Math.max(clock, app.previous ?? 0) + TICK;
    present = count++ % 60 === 0;
    ticking = true;
    try {
      app.tick(clock);
    } finally {
      ticking = false;
    }
    cancelAnimationFrame(app.frame);
    if (app.mode === 'aquarium') {
      const p = app.state.position;
      if (![p.x, p.y, p.z].every(Number.isFinite)) throw Error('Lost at sea');
    }
  };
  const breathe = async (every = 6) => {
    if (count % every === 0) await frame();
  };
  const steer = (target) => {
    const p = here(),
      c = app.controls,
      dx = target.x - p.x,
      dy = (target.y ?? p.y) - p.y,
      dz = target.z - p.z;
    c.yaw = c.targetYaw = -Math.atan2(dx, -dz);
    c.pitch = c.targetPitch = Math.max(
      -1.49,
      Math.min(1.49, Math.atan2(dy, Math.hypot(dx, dz))),
    );
  };
  /** Whether the swimmer can go straight from one point to the other (the game's own sweep). */
  const probe = {
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
  };
  const clear = (from, to) => {
    const water = app.water(),
      dir = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z },
      length = Math.hypot(dir.x, dir.y, dir.z);
    // Each water's soft edges: no route through where swimming is slowed almost to nothing.
    if (water.ease) {
      const e = water.ease({ ...to }, { ...dir });
      if (Math.hypot(e.x, e.y, e.z) < 0.4 * length) return false;
    }
    Object.assign(probe.position, to);
    probe.velocity.x = probe.velocity.y = probe.velocity.z = 0;
    water.collision.move(probe, from.x, from.y, from.z);
    return far(probe.position, to) < 0.02;
  };
  const sweep = (from, to) => {
    const n = Math.max(1, Math.ceil(far(from, to) / CELL)),
      at = (i) => ({
        x: from.x + ((to.x - from.x) * i) / n,
        y: from.y + ((to.y - from.y) * i) / n,
        z: from.z + ((to.z - from.z) * i) / n,
      });
    for (let i = 0; i < n; i++) if (!clear(at(i), at(i + 1))) return false;
    return true;
  };
  const STEPS = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++)
        if (x || y || z) STEPS.push([x, y, z, Math.hypot(x, y, z) * CELL]);
  /**
   * A way from here to any point that satisfies `good`, as corners to swim between, or null.
   * `left(p)`: about how far p still is from one (a lower bound guides the search).
   */
  const route = (good, left, limit = 60000) => {
    const start = { ...here() },
      key = (i, j, k) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512),
      nodes = new Map(),
      heap = [];
    const push = (n) => {
      let i = heap.push(n) - 1;
      while (i) {
        const up = (i - 1) >> 1;
        if (heap[up].f <= heap[i].f) break;
        [heap[up], heap[i]] = [heap[i], heap[up]];
        i = up;
      }
    };
    const pop = () => {
      const top = heap[0],
        last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let least = i;
          for (const c of [2 * i + 1, 2 * i + 2])
            if (c < heap.length && heap[c].f < heap[least].f) least = c;
          if (least === i) break;
          [heap[least], heap[i]] = [heap[i], heap[least]];
          i = least;
        }
      }
      return top;
    };
    const first = { p: start, i: 0, j: 0, k: 0, g: 0, f: left(start) };
    nodes.set(key(0, 0, 0), first);
    push(first);
    for (let seen = 0; heap.length && seen < limit;) {
      const n = pop();
      if (n.done) continue;
      n.done = true;
      seen++;
      if (good(n.p)) {
        const path = [];
        for (let at = n; at; at = at.from) path.unshift(at.p);
        // Corners only: straight on wherever the way is clear.
        const corners = [];
        for (let i = 0; i < path.length - 1;) {
          let j = Math.min(path.length - 1, i + 24);
          while (j > i + 1 && !sweep(path[i], path[j])) j--;
          corners.push(path[j]);
          i = j;
        }
        return corners;
      }
      for (const [x, y, z, step] of STEPS) {
        const i = n.i + x,
          j = n.j + y,
          k = n.k + z,
          id = key(i, j, k),
          known = nodes.get(id),
          g = n.g + step;
        if (known && (known.done || known.g <= g)) continue;
        const p = known?.p ?? {
          x: start.x + i * CELL,
          y: start.y + j * CELL,
          z: start.z + k * CELL,
        };
        if (!clear(n.p, p)) continue;
        const next = { p, i, j, k, g, f: g + 1.4 * left(p), from: n };
        if (known) known.done = true;
        nodes.set(id, next);
        push(next);
      }
    }
    return null;
  };
  /** Where a sighting can be made from: near enough, and in view of it. */
  const view = (c) => {
    const reach = c.reach ?? c.radius + 6,
      // Animals move: come closer than the least that would do.
      want = c.reach ? reach * 0.8 : Math.min(reach * 0.85, c.radius + 3.5),
      least = Math.min(0.45, want * 0.5);
    return {
      good: (p) => {
        const d = far(p, c.position);
        return d <= want && d >= least && (!c.visibleFrom || c.visibleFrom(p));
      },
      left: (p) => Math.max(0, far(p, c.position) - want),
    };
  };
  const seen = () => new Set(app.sightings.map((s) => s.id));
  const unseen = () => {
    const known = seen();
    return app.water().sightings.filter((c) => !known.has(c.id));
  };
  const status = () => ({
    mode: app.mode,
    world: app.waterWorld,
    at: { ...here() },
    seen: app.sightings.length,
    diving: !!app.dive,
    loads: { ...loads },
  });

  return {
    status,
    async step(n = 1) {
      for (let i = 0; i < n; i++) {
        tick();
        await breathe(4);
      }
      return status();
    },
    /** Straight towards a point (the office floor, a passage) until near it or elsewhere. */
    async head(target, { until, near = 0.35, max = 400 } = {}) {
      for (let i = 0; i < max; i++) {
        steer(target);
        tick();
        await breathe();
        if (
          until
            ? app.waterWorld === until
            : far({ ...target, y: 0 }, { ...here(), y: 0 }) < near
        )
          return true;
      }
      return false;
    },
    /** What can be noted here and has not been, nearest first. */
    pending() {
      const p = here(),
        ids = new Map();
      for (const c of unseen()) {
        const d = far(p, c.position);
        if (!(d >= (ids.get(c.id) ?? Infinity))) ids.set(c.id, d);
      }
      return [...ids].sort((a, b) => a[1] - b[1]).map(([id]) => id);
    },
    /** Album entries of this water still missing. */
    missing: () => {
      const known = seen(),
        page = PAGE[app.waterWorld];
      return COLLECTION.filter(
        (e) =>
          e.section === page && e.discovery === 'sighting' && !known.has(e.id),
      ).map((e) => e.id);
    },
    everything: () =>
      COLLECTION.filter((e) => e.discovery === 'sighting').map((e) => e.id),
    /** Plan a way to where `id` can be seen from. */
    plan(id) {
      const list = unseen()
        .filter((c) => c.id === id)
        .sort((a, b) => far(here(), a.position) - far(here(), b.position));
      for (const c of list.slice(0, 5)) {
        const { good, left } = view(c),
          way = route(good, left, list.length > 1 ? 25000 : 60000);
        if (way) {
          this.way = way;
          this.looking = c;
          return {
            corners: way.length,
            length: way.reduce(
              (s, p, i) => s + far(p, way[i - 1] ?? here()),
              0,
            ),
          };
        }
      }
      return null;
    },
    /** Plan a way to a point (within `near` m of it). */
    planTo(point, near = 0.6) {
      this.looking = undefined;
      this.way = route(
        (p) => far(p, point) <= near,
        (p) => Math.max(0, far(p, point) - near),
        150000,
      );
      return this.way && { corners: this.way.length };
    },
    /** Plan a swim to somewhere else in this water. */
    roam() {
      const { min, max } = app.water().bounds,
        p = here();
      this.looking = undefined;
      for (let i = 0; i < 12; i++) {
        const span = 14,
          aim = {
            x: Math.min(
              max.x,
              Math.max(min.x, p.x + (Math.random() - 0.5) * 2 * span),
            ),
            y: Math.min(
              max.y,
              Math.max(min.y, p.y + (Math.random() - 0.5) * 8),
            ),
            z: Math.min(
              max.z,
              Math.max(min.z, p.z + (Math.random() - 0.5) * 2 * span),
            ),
          };
        this.way = route(
          (q) => far(q, aim) <= 1.5,
          (q) => Math.max(0, far(q, aim) - 1.5),
          8000,
        );
        if (this.way?.length) return true;
      }
      return false;
    },
    /** Swim the planned way (W is held outside). Stops early if `watch` and something comes. */
    async follow(watch = false) {
      const world = app.waterWorld;
      let still = 0;
      for (const corner of this.way ?? []) {
        let best = Infinity;
        for (let i = 0; i < 600; i++) {
          steer(corner);
          tick();
          await breathe();
          if (app.waterWorld !== world) return 'elsewhere';
          const d = far(here(), corner);
          if (d < 0.4) break;
          if (d < best - 0.02) {
            best = d;
            still = 0;
          } else if (++still > 25) return 'stuck';
          if (this.looking && view(this.looking).good(here())) return 'there';
          if (
            watch &&
            i % 10 === 0 &&
            this.missing().some((id) => unseen().some((c) => c.id === id))
          )
            return 'company';
        }
      }
      return 'there';
    },
    /** Look at it (nothing held) until the journal has it. */
    async look(id) {
      let away = 0;
      for (let i = 0; i < 60; i++) {
        const c = unseen()
          .filter((c) => c.id === id)
          .sort((a, b) => far(here(), a.position) - far(here(), b.position))[0];
        if (!c) return seen().has(id) ? 'seen' : 'gone';
        steer(c.position);
        tick();
        await breathe();
        const d = far(here(), c.position);
        away = d <= (c.reach ?? c.radius + 6) ? 0 : away + 1;
        if (away > 6) return 'away';
      }
      return seen().has(id) ? 'seen' : 'unseen';
    },
    /** Entering the area again on one of its livelier visits (the game's own odds). */
    lively() {
      app.water().arrive?.(new VisitRoll(Math.random, 'lively'));
    },
    /** Everything that has joined the tank: what the save says, and what is really there. */
    async residents() {
      const editor = app.tankEditor,
        model = editor.model,
        { babies, tankFish, aquarium, bounds } = app.world;
      await Promise.all([babies?.ready, tankFish?.ready]);
      const rocks = aquarium.collision.colliders,
        inside = (p) =>
          rocks.some((c) =>
            c.planes.every(
              (q) => q.x * p.x + q.y * p.y + q.z * p.z < q.offset - 0.05,
            ),
          ),
        astray = (name, p) => {
          const out = ['x', 'y', 'z'].some(
            (k) => !(p[k] > bounds.min[k] && p[k] < bounds.max[k]),
          );
          return out || inside(p)
            ? [
                `${name} ${out ? 'outside the glass' : 'in a rock'} ${JSON.stringify(p)}`,
              ]
            : [];
        },
        fish = {},
        shown = [];
      for (const f of tankFish?.bodies ?? [])
        fish[f.species.id] = (fish[f.species.id] ?? 0) + 1;
      editor.decoration.root.traverse((o) => {
        if (o.isInstancedMesh && o !== editor.decoration.ghost && o.count)
          shown.push(o.name);
      });
      return {
        items: model.items.map((i) => ({
          kind: i.kind,
          position: { ...i.position },
          rotation: +i.rotation.toFixed(3),
          fits: validPlacement(i, model.items, model.context),
        })),
        fish: { ...model.fish },
        young: [...model.babies].map((b) => b.id ?? b).sort(),
        swimming: fish,
        present: (babies?.animals ?? []).map((b) => b.definition.id).sort(),
        simple: (tankFish?.root.children ?? [])
          .map((c) => c.name)
          .filter((n) => /simple/.test(n)),
        astray: [
          ...(tankFish?.bodies ?? []).flatMap((f) =>
            astray(f.species.id, f.position),
          ),
          ...(babies?.animals ?? []).flatMap((b) =>
            astray(b.definition.id, b.position),
          ),
        ],
        drawn: shown.length,
      };
    },
    /** What the placement hint and preview say. */
    placing: () => {
      const m = app.tankEditor.model,
        hint = document.querySelector('.tank-hint');
      return {
        preview: m.preview?.kind,
        rotation: m.preview?.rotation,
        items: m.items.length,
        hint: hint && !hint.hidden ? hint.textContent : '',
        fits: m.valid,
        pitch: app.controls.pitch,
        yaw: app.controls.yaw,
      };
    },
    frames: ALL_FRAMES,
    ready: (world) =>
      world === 'aquarium' ||
      (!!app[world]?.isReady && (world !== 'outer' || !!app.outer.isReefReady)),
  };
}
