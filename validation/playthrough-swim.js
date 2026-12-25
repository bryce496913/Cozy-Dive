// Page side of playthrough.mjs: finds a way through the water, steers along it and looks at
// things. It only ever turns the view; the keys are held by the browser's own input, and the
// game's movement, collision and sightings journal do the rest.
import { COLLECTION } from '/src/collection/registry.ts';
import { ALL_FRAMES, WAYS_OUT } from '/validation/playthrough-passages.js';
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
const CELL = 0.65; // m between the points of a map
const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const key = (i, j, k) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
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
  /** Each water's map: every point a swimmer can get to from where they came in, on a grid. */
  const maps = {};
  const map = () => {
    const water = app.water(),
      name = `${app.waterWorld} ${water.collision.colliders.length && app.waterWorld === 'aquarium' ? water.collision.colliders.length : ''}`;
    if (maps[name]) return maps[name];
    const { min, max } = water.bounds,
      from = { ...here() },
      nodes = new Map(),
      add = (i, j, k) => {
        const n = {
          id: key(i, j, k),
          i,
          j,
          k,
          p: {
            x: from.x + i * CELL,
            y: from.y + j * CELL,
            z: from.z + k * CELL,
          },
          to: [],
          done: false,
        };
        nodes.set(n.id, n);
        return n;
      },
      queue = [add(0, 0, 0)];
    for (const n of queue) {
      n.done = true;
      for (const [x, y, z] of SIDES) {
        const known = nodes.get(key(n.i + x, n.j + y, n.k + z));
        if (known?.done) continue;
        const p = known?.p ?? {
          x: n.p.x + x * CELL,
          y: n.p.y + y * CELL,
          z: n.p.z + z * CELL,
        };
        if (
          !known &&
          (p.x < min.x ||
            p.x > max.x ||
            p.y < min.y ||
            p.y > max.y ||
            p.z < min.z ||
            p.z > max.z)
        )
          continue;
        if (!clear(n.p, p)) continue;
        const next = known ?? add(n.i + x, n.j + y, n.k + z);
        n.to.push(next);
        next.to.push(n);
        if (!known) queue.push(next);
      }
    }
    return (maps[name] = { from, nodes, list: queue });
  };
  /** The map's points within `r` of a place, nearest to the swimmer first. */
  const around = (place, r) => {
    const { from, nodes } = map(),
      out = [],
      n = Math.ceil(r / CELL),
      [ci, cj, ck] = ['x', 'y', 'z'].map((a) =>
        Math.round((place[a] - from[a]) / CELL),
      ),
      p = here();
    if (![ci, cj, ck].every((v) => Math.abs(v) < 500)) return out;
    for (let i = ci - n; i <= ci + n; i++)
      for (let j = cj - n; j <= cj + n; j++)
        for (let k = ck - n; k <= ck + n; k++) {
          const node = nodes.get(key(i, j, k));
          if (node && far(node.p, place) <= r) out.push([far(node.p, p), node]);
        }
    return out.sort((a, b) => a[0] - b[0]).map(([, node]) => node);
  };
  /** Whether a point is by one of this water's ways out. */
  const leaving = (p) =>
    WAYS_OUT[app.waterWorld].some((w) => far(p, w.origin) < 4);
  /** A way from here to a point of the map, as corners to swim between, or null. */
  const route = (goal) => {
    const start = here(),
      cost = new Map(),
      before = new Map(),
      done = new Set(),
      heap = [];
    const push = (f, n) => {
      let i = heap.push([f, n]) - 1;
      while (i) {
        const up = (i - 1) >> 1;
        if (heap[up][0] <= heap[i][0]) break;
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
            if (c < heap.length && heap[c][0] < heap[least][0]) least = c;
          if (least === i) break;
          [heap[least], heap[i]] = [heap[i], heap[least]];
          i = least;
        }
      }
      return top[1];
    };
    // Onto the map: straight to a point of it, or out of whatever nook this is by small steps.
    const out = [];
    const board = (from) => {
      for (const n of around(from, 2 * CELL))
        if (clear(from, n.p)) {
          cost.set(n, far(from, n.p));
          push(cost.get(n) + far(n.p, goal.p), n);
        }
      return heap.length > 0;
    };
    if (!board(start)) {
      const small = 0.2,
        tried = new Map([[key(0, 0, 0), { p: { ...start }, at: [0, 0, 0] }]]);
      for (const step of tried.values()) {
        if (step.back && board(step.p)) {
          for (let at = step; at.back; at = at.back) out.unshift(at.p);
          break;
        }
        if (tried.size > 6000) break;
        for (const side of SIDES) {
          const at = step.at.map((v, a) => v + side[a]),
            id = key(...at),
            p = {
              x: start.x + at[0] * small,
              y: start.y + at[1] * small,
              z: start.z + at[2] * small,
            };
          if (!tried.has(id) && clear(step.p, p))
            tried.set(id, { p, at, back: step });
        }
      }
    }
    while (heap.length) {
      const n = pop();
      if (done.has(n)) continue;
      done.add(n);
      if (n === goal) {
        const path = [];
        for (let at = n; at; at = before.get(at)) path.unshift(at.p);
        path.unshift({ ...start }, ...out);
        // Corners only: straight on wherever the way is clear.
        const corners = [];
        for (let i = 0; i < path.length - 1;) {
          let j = Math.min(path.length - 1, i + 30);
          while (j > i + 1 && !sweep(path[i], path[j])) j--;
          corners.push(path[j]);
          i = j;
        }
        return corners;
      }
      for (const next of n.to) {
        const g = cost.get(n) + CELL;
        if (done.has(next) || g >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, g);
        before.set(next, n);
        push(g + far(next.p, goal.p), next);
      }
    }
    return null;
  };
  /**
   * Where a sighting can be made from: near enough, and in view of it. Animals move, so come closer
   * than the least that would do; `edge`: as far as it can be noted from (those that only pass by,
   * out beyond the glass).
   */
  const view = (c, edge = false) => {
    const reach = c.reach ?? c.radius + 6,
      want = edge
        ? reach * 0.96
        : c.reach
          ? reach * 0.8
          : Math.min(reach * 0.85, c.radius + 3.5),
      least = Math.min(0.45, want * 0.5);
    return {
      want,
      good: (p) => {
        const d = far(p, c.position);
        return d <= want && d >= least && (!c.visibleFrom || c.visibleFrom(p));
      },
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
    seconds: Math.round((count * TICK) / 1000),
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
      for (const edge of [false, true])
        for (const c of list.slice(0, 5)) {
          const from = view(c, edge),
            spots = around(c.position, from.want).filter((n) => !leaving(n.p));
          // Looking for a clear view takes a ray each: the nearest few hundred will do.
          const spot = spots.slice(0, 400).find((n) => from.good(n.p)),
            way = spot && route(spot);
          if (way) {
            this.way = way;
            this.looking = from;
            return { corners: way.length };
          }
        }
      return null;
    },
    /** Plan a way to a point (within `near` m of it). */
    planTo(point, near = 0.6) {
      this.looking = undefined;
      const [end] = around(point, near).sort(
        (a, b) => far(a.p, point) - far(b.p, point),
      );
      this.way = end && route(end);
      return this.way && { corners: this.way.length };
    },
    /** Plan a swim to somewhere else in this water. */
    roam() {
      const { list } = map();
      this.looking = undefined;
      for (let i = 0; i < 12; i++) {
        const n = list[Math.floor(Math.random() * list.length)];
        if (far(n.p, here()) > 18 || leaving(n.p)) continue;
        this.way = route(n);
        if (this.way?.length) return true;
      }
      return false;
    },
    /** How much of this water can be reached, and how long mapping it took. */
    survey() {
      const t = performance.now(),
        { list } = map();
      return {
        points: list.length,
        cubicMetres: Math.round(list.length * CELL ** 3),
        ms: Math.round(performance.now() - t),
      };
    },
    /** Out of a tight nook, as anyone would: a few strokes one way, then another, until clear. */
    async wriggle() {
      const from = { ...here() },
        start = Math.floor(Math.random() * 26);
      for (let i = 0; i < 26; i++) {
        const n = (((i * 7 + start) % 26) + 14) % 27,
          way = [
            (n % 3) - 1,
            (Math.floor(n / 3) % 3) - 1,
            Math.floor(n / 9) - 1,
          ];
        for (let k = 0; k < 8; k++) {
          const p = here();
          steer({ x: p.x + way[0], y: p.y + way[1] * 0.7, z: p.z + way[2] });
          tick();
          await breathe();
        }
        if (far(here(), from) > 0.9) return true;
      }
      return false;
    },
    /** Why the swimmer is not getting on. */
    stuck() {
      const water = app.water(),
        p = here();
      return {
        ...status(),
        locked: app.controls.locked,
        keys: [...(app.controls.keys ?? [])],
        speed: +Math.hypot(...Object.values(app.state.velocity)).toFixed(3),
        to: this.way?.map((c) => +far(p, c).toFixed(2)),
        bodies: (water.blockers?.() ?? []).map((b) => [
          b.name ?? b.id ?? '',
          +far(p, b.position ?? b.centre ?? b.center ?? b).toFixed(2),
        ]),
      };
    },
    /** Whether any of these is about, near enough to be seen coming. */
    company(ids) {
      return unseen().some(
        (c) =>
          ids.includes(c.id) &&
          far(here(), c.position) < Math.max(22, c.radius + 8),
      );
    },
    /** Swim the planned way (W is held outside). Stops early if `watch` and something comes. */
    async follow(watch) {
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
          if (this.looking?.good(here())) return 'there';
          if (watch && i % 10 === 0 && this.company(watch)) return 'company';
        }
      }
      return 'there';
    },
    /** Look at it (nothing held) until the journal has it. */
    /** Swim after an animal on the move, looking at it, until it is noted or gets away. */
    async chase(id) {
      let best = Infinity,
        still = 0;
      for (let i = 0; i < 400; i++) {
        const p = here(),
          c = unseen()
            .filter((c) => c.id === id)
            .sort((a, b) => far(p, a.position) - far(p, b.position))[0];
        if (!c) return seen().has(id) ? 'seen' : 'gone';
        const d = far(p, c.position);
        if (d > 40) return 'gone';
        steer(c.position);
        tick();
        await breathe();
        if (d < best - 0.02 || d < 8) {
          best = Math.min(best, d);
          still = 0;
        } else if (++still > 40) return 'outpaced';
      }
      return seen().has(id) ? 'seen' : 'unseen';
    },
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
