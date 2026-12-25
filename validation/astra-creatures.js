// Browser side of astra-creatures.py: the animals that live in a place, watched while they live.
//
// The other creature checks stage models, or step one controller. This runs the whole place and
// follows every animal drawn in it, asking what a swimmer would notice:
//   buried    a part of the body through sand, rock, ice, coral foundations or the wreck
//   crossed   it swam through a solid surface
//   jumped    it moved much farther in one step than it can swim
//   sideways  it travelled other than nose first
//   still     it travelled without its body moving
//   levels    both of its detail levels drawn at once, or neither
import * as THREE from 'three';
import { environmentQuery } from '../src/environment/shared/AttachmentPlacement.ts';
import { FishView } from '../src/fish/FishView.ts';

// A school poses only the fish in view. This follows them all, so all of them are posed.
FishView.prototype.sees = () => true;

const app = window.audit,
  tank = app.world,
  { renderer } = tank;
const VIEWS = {
  Underwater: [0, 5, 10, 0, -0.1],
  OuterWaters: [0, 5, -36, 0, -0.2],
  KelpForest: [0, 6, -22, 0, 0],
  Shipwreck: [6, 12.5, -20, 0.55, -0.4],
  SeaCave: [0, 5, -14, 0, -0.1],
  UnderIce: [0, 6, -16, 0, 0],
};
/** The parts of a place an animal must not pass through (the wreck's hull and rooms included). */
const SOLID =
  /sand|seabed|floor|cliff|outer wall|wall$|wall boulders|roof|boulder|rock|tunnel|collar|arch|chimney|shaft$|sinkhole|ledge|hull|decks|superstructure|Wreck hold$|Icebergs|Dropstones$|foundations|Reef_Ridge|Reef_Bommie|Crevice rock/i;
const NOT_SOLID =
  /glow|light|darkness|glass|open water|dome|encrust|sponge|coral Outer|LOD|distant|debris|tunnel end|tunnel cap|COLLIDER/i;
const DT = 1 / 30;
const bring = (world, id, from) => {
  const [x, y, z] = from;
  if (!world.rare.director.bring(id, { x, y, z }))
    throw Error(id + ' would not come');
  return from;
};
/** Rare visitors are called in: [second, call], given the world and the swimmer (who moves to any place returned). */
const CALLS = {
  OuterWaters: [
    [2, (w) => (w.visitors.edgeTime = 1e4)],
    [2, (w) => w.life.trevally.come()],
    [4, (w) => w.barracuda.visit.come()],
    [6, (w) => w.life.cleaning.begin()],
    [60, (w) => w.life.greatWhite.begin()],
  ],
  KelpForest: [
    [4, (w, p) => w.visitors.seaBass.begin(p)],
    [8, (w, p) => w.visitors.gull.begin(p.position)],
  ],
  Shipwreck: [
    [4, (w, p) => w.life.dolphins.begin(p.position)],
    [6, (w, p) => w.extras.tiger.begin(p.position)],
  ],
  // The whales come up through a hole well away from the swimmer, who waits at the far end.
  UnderIce: [
    [2, (w) => bring(w, 'leopard-seal', [0, 6, -16])],
    [60, (w) => bring(w, 'minke-whale', [2, 7, -58])],
    [120, (w) => bring(w, 'killer-whales', [2, 7, -58])],
    [180, (w) => bring(w, 'toothfish', [0, 6, -16])],
    [240, (w) => bring(w, 'colossal-squid', [0, 6, -16])],
  ],
};

/**
 * Who comes is drawn at random on each visit: here everyone along the outer reef's wall does and
 * nobody else, so a watch is repeatable and the rest come when `CALLS` brings them.
 */
function drawVisit(world) {
  const { roll } = world;
  if (!roll) return;
  roll.first = (odds) => (odds.again ? Infinity : 0);
  roll.again = () => Infinity;
  world.arrive(roll);
}
export async function build(name) {
  const [ok] = await Promise.all([tank.prepared, app.office.prepared]);
  if (!ok) throw Error('Aquarium startup failed');
  cancelAnimationFrame(app.frame);
  if (name === 'Underwater') return tank;
  const key = name + 'Scene',
    Scene = (await import(`/src/rendering/${key}.ts`))[key],
    libraries = {
      fish: tank.authored.loader,
      reef: tank.reefLoader,
      plants: tank.aquarium.plants.material,
      soundSpots: app.tankSoundSpots.length,
    };
  const world = Scene.build
    ? await Scene.build(renderer, libraries)
    : new Scene(renderer, libraries);
  world.begin?.();
  if (
    !(await world.prepared) ||
    (world.reefPrepared && !(await world.reefPrepared))
  )
    throw Error(name + ' preparation failed');
  if (world.reef?.grown) await world.reef.grown;
  if ('reveal' in world) world.reveal = 1;
  drawVisit(world);
  return world;
}

const own = (o) => {
  for (let p = o.parent; p; p = p.parent)
    if (p.name && !/^(Scene|Group)$|_Root$/.test(p.name)) return p.name;
  return o.name;
};
const drawn = (o) => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};
/** Instanced fish keep one rig each, off the scene: find their owners from the world object. */
function rigOwners(world) {
  const seen = new Set(),
    owners = [],
    queue = [world];
  while (queue.length) {
    const o = queue.pop();
    if (!o || typeof o !== 'object' || seen.has(o)) continue;
    seen.add(o);
    if (
      o.isObject3D ||
      o.isMaterial ||
      o.isBufferGeometry ||
      o.isTexture ||
      o instanceof Node ||
      ArrayBuffer.isView(o) ||
      o === renderer ||
      o === app
    )
      continue;
    if (Array.isArray(o.rigs) && o.rigs[0]?.isObject3D && o.root?.isObject3D)
      owners.push(o);
    if (o instanceof Map || o instanceof Set)
      for (const v of o.values()) queue.push(v);
    else for (const k of Object.keys(o)) queue.push(o[k]);
  }
  return owners;
}
/** The vertices farthest out in many directions: nose, tail, fin and wing tips, back and belly. */
const outer = new Map();
function outline(geometry) {
  let list = outer.get(geometry);
  if (list) return list;
  const p = geometry.attributes.position,
    set = new Set(),
    v = new THREE.Vector3(),
    size = new THREE.Vector3(),
    box = new THREE.Box3();
  for (let i = 0; i < p.count; i++)
    box.expandByPoint(v.fromBufferAttribute(p, i));
  box.getSize(size);
  const middle = box.getCenter(new THREE.Vector3());
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        let best = -Infinity,
          at = 0;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).sub(middle).divide(size);
          const d = v.x * x + v.y * y + v.z * z;
          if (d > best) {
            best = d;
            at = i;
          }
        }
        set.add(at);
      }
  list = {
    vertices: [...set],
    middle,
    length: Math.max(size.x, size.y, size.z),
  };
  outer.set(geometry, list);
  return list;
}

function residents(world) {
  const list = [];
  world.scene.traverse((o) => {
    if (
      !o.isMesh ||
      o.isInstancedMesh ||
      !o.geometry.morphAttributes.position?.length ||
      /_LOD\d/.test(o.name) ||
      /anemone/i.test(o.name)
    )
      return;
    const far = o.parent?.children.find((c) => /_LOD1$/.test(c.name));
    list.push({
      name: /Body/.test(o.name) || !o.name ? own(o) : o.name,
      mesh: o,
      far,
      shown: () => drawn(o) || (!!far && drawn(far)),
      both: () => !!far && drawn(o) === drawn(far),
    });
  });
  for (const owner of rigOwners(world)) {
    owner.rigs.forEach((rig, i) => {
      let body, far;
      rig.traverse((o) => {
        if (!far && o.isMesh && /Body_LOD1$/.test(o.name)) far = o;
        if (!body && o.isMesh && /Body$/.test(o.name) && !/_LOD/.test(o.name))
          body = o;
      });
      if (!body) return;
      list.push({
        name: owner.root.name,
        mesh: body,
        distant: far,
        // An owner draws `count` of its fish; one it does not draw is left where it was.
        shown: () => {
          if (!drawn(owner.root)) return false;
          const drawnFish = (levels) =>
            (levels ?? []).reduce((n, m) => Math.max(n, m.count), 0);
          const n = drawnFish(owner.near) + drawnFish(owner.far);
          return !owner.near || i < n;
        },
      });
    });
  }
  return list;
}
const round = (n, k = 3) => +n.toFixed(k);
const percentile = (a, p) =>
  a.length
    ? round([...a].sort((x, y) => x - y)[Math.ceil(p * a.length) - 1])
    : 0;

export default async function watch(name, seconds) {
  const world = await build(name),
    { scene, camera } = world;
  let [x, y, z, yaw, pitch] = VIEWS[name];
  const query = environmentQuery([scene], (n) =>
    SOLID.test(n) && !NOT_SOLID.test(n) ? 'rock' : undefined,
  );
  camera.aspect = 1.6;
  camera.updateProjectionMatrix();
  camera.rotation.order = 'YXZ';
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, yaw, 0);
  const player = {
    active: true,
    position: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
  };
  const animals = residents(world).map((a) => ({
    ...a,
    was: null,
    seen: 0,
    travel: 0,
    stroke: 0,
    heading: new THREE.Vector3(),
    local: [],
    jumps: 0,
    worstJump: 0,
    crossed: 0,
    crossing: null,
    buried: 0,
    looks: 0,
    worst: 0,
    into: {},
    levels: 0,
    weights: null,
  }));
  // Draw nothing while watching: only the animals' own work is wanted, and it is timed.
  const draw = renderer.render,
    cost = [],
    portraits = {};
  const p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    scale = new THREE.Vector3(),
    v = new THREE.Vector3(),
    d = new THREE.Vector3(),
    m = new THREE.Vector3();
  const steps = Math.round(seconds / DT),
    calls = [...(CALLS[name] ?? [])];
  try {
    renderer.render = () => {};
    for (let i = 0; i < steps; i++) {
      // The swimmer drifts slowly to and fro, as someone watching does.
      const t = i * DT;
      player.position.x = x + Math.sin(t * 0.2) * 1.5;
      player.velocity.x = Math.cos(t * 0.2) * 0.3;
      camera.position.set(
        player.position.x,
        player.position.y,
        player.position.z,
      );
      camera.rotation.set(pitch, yaw, 0);
      camera.updateMatrixWorld();
      while (calls.length && t >= calls[0][0]) {
        const to = calls.shift()[1](world, player);
        if (Array.isArray(to)) {
          [x, player.position.y, player.position.z] = to;
        }
      }
      const begun = performance.now();
      world.render(t, false, DT, true, player);
      cost.push(performance.now() - begun);
      if (i % 60 === 0) await new Promise((r) => setTimeout(r));
      // Visitors are photographed while they are here.
      if (i % 300 === 299) {
        renderer.render = draw;
        portraitsOf(world, animals, query, player, portraits);
        renderer.render = () => {};
      }
      // Everything settles into place in the first second.
      if (i < 30) continue;
      for (const a of animals) {
        if (!a.shown()) {
          a.was = null;
          continue;
        }
        a.seen++;
        if (a.both?.()) a.levels++;
        const { mesh } = a,
          shape = outline(mesh.geometry);
        mesh.updateWorldMatrix(true, false);
        mesh.matrixWorld.decompose(p, q, scale);
        m.copy(shape.middle).applyMatrix4(mesh.matrixWorld);
        a.length = shape.length * Math.max(scale.x, scale.y, scale.z);
        // Only the level being drawn is posed: take both.
        const weights = [
          ...mesh.morphTargetInfluences,
          ...((a.far ?? a.distant)?.morphTargetInfluences ?? []),
        ];
        if (a.was) {
          d.subVectors(m, a.was);
          const step = d.length();
          a.travel += step;
          a.speeds ??= [];
          a.speeds.push(step / DT);
          if (step > 0.15 && step > a.length * 0.25 && step / DT > 9) {
            a.jumps++;
            a.worstJump = Math.max(a.worstJump, step);
          }
          if (step / DT > 0.15 * Math.max(0.3, a.length)) {
            v.copy(d).normalize().applyQuaternion(q.invert());
            a.heading.add(v);
            a.local.push(v.x, v.y, v.z);
          }
          for (let k = 0; k < weights.length; k++)
            a.stroke += Math.abs(weights[k] - a.weights[k]);
          if (step > 1e-4 && step < 1) {
            const hit = query.cast(a.was, d, step);
            if (hit) {
              a.crossed++;
              a.crossing ??= {
                into: hit.support.split('#')[0],
                at: hit.point.toArray().map((n) => round(n, 2)),
                second: round(t, 1),
              };
            }
          }
        }
        a.was = (a.was ?? new THREE.Vector3()).copy(m);
        a.weights = weights;
        if (i % 15) continue;
        a.looks++;
        let deepest = 0,
          into;
        for (const n of shape.vertices) {
          mesh.getVertexPosition(n, v).applyMatrix4(mesh.matrixWorld);
          d.subVectors(v, m);
          const reach = d.length();
          if (reach < 1e-3) continue;
          const hit = query.cast(m, d, reach);
          if (!hit) continue;
          // How far the tip is past the surface, square to it.
          const depth = Math.abs(v.sub(hit.point).dot(hit.normal));
          if (depth > deepest) {
            deepest = depth;
            into = hit.support.split('#')[0];
          }
        }
        if (deepest > 0.03 * a.length) {
          a.buried++;
          a.into[into] = (a.into[into] ?? 0) + 1;
        }
        if (deepest / a.length > a.worst) {
          a.worst = deepest / a.length;
          a.worstAt = m.toArray().map((n) => round(n, 2));
        }
      }
    }
  } finally {
    renderer.render = draw;
  }
  const species = {};
  for (const a of animals) {
    const time = a.seen * DT,
      moving = a.local.length / 3;
    a.heading.normalize();
    let off = 0;
    for (let i = 0; i < a.local.length; i += 3)
      if (
        a.local[i] * a.heading.x +
          a.local[i + 1] * a.heading.y +
          a.local[i + 2] * a.heading.z <
        0.5
      )
        off++;
    const kind = a.name
      .replace(/\s+\d+$/, '')
      .replace(/ (asleep|resting)$/, ' $1');
    const s = (species[kind] ??= {
      count: 0,
      seen: 0,
      seconds: 0,
      length: 0,
      speed: 0,
      forward: null,
      sideways: 0,
      stroke: 0,
      jumped: 0,
      worstJump: 0,
      crossed: 0,
      buried: 0,
      looks: 0,
      worst: 0,
      levels: 0,
      into: {},
    });
    s.count++;
    if (!a.seen) continue;
    s.seen++;
    s.seconds += time;
    s.length = Math.max(s.length, round(a.length, 2));
    s.speed = Math.max(s.speed, percentile(a.speeds ?? [], 0.5));
    if (moving > 30) {
      s.forward ??= a.heading.toArray().map((n) => round(n, 1));
      s.sideways = Math.max(s.sideways, round(off / moving));
    }
    s.stroke = Math.max(s.stroke, round(a.stroke / Math.max(time, DT), 2));
    s.jumped += a.jumps;
    s.worstJump = Math.max(s.worstJump, round(a.worstJump, 2));
    s.crossed += a.crossed;
    s.crossing ??= a.crossing ?? undefined;
    s.buried += a.buried;
    s.looks += a.looks;
    if (a.worst > s.worst) {
      s.worst = round(a.worst);
      s.worstAt = a.worstAt;
    }
    s.levels += a.levels;
    for (const k in a.into) s.into[k] = (s.into[k] ?? 0) + a.into[k];
  }
  for (const s of Object.values(species)) s.seconds = Math.round(s.seconds);
  const draws = drawCost(world, animals, player, VIEWS[name]);
  const solids = query.size;
  query.dispose();
  if (world !== tank) world.dispose();
  return {
    seconds,
    solids,
    species,
    stepMs: {
      p50: percentile(cost, 0.5),
      p95: percentile(cost, 0.95),
      p99: percentile(cost, 0.99),
    },
    draws,
    portraits,
  };
}

/** Each kind where it lives, from the side, at a distance that suits its size. */
function portraitsOf(world, animals, query, player, out) {
  const { camera } = world,
    m = new THREE.Vector3(),
    d = new THREE.Vector3(),
    still = { ...player, active: false };
  for (const a of animals) {
    const kind = a.name.replace(/\s+\d+$/, '');
    // Not in its first moments: visitors begin out of sight.
    if (out[kind] || a.seen < 240 || !a.shown()) continue;
    const shape = outline(a.mesh.geometry);
    a.mesh.updateWorldMatrix(true, false);
    m.copy(shape.middle).applyMatrix4(a.mesh.matrixWorld);
    const far = Math.min(Math.max(0.45, a.length * 1.5), a.length * 0.5 + 5);
    let best;
    for (const lift of [0.25, 0.6, 1.1])
      for (let k = 0; k < 12 && !best; k++) {
        const turn = (k / 12) * Math.PI * 2;
        d.set(Math.sin(turn), lift, Math.cos(turn)).normalize();
        if (!query.cast(m, d, far + 0.3)) {
          // Prefer the flank: the nose and tail well across the view.
          const f = new THREE.Vector3(1, 0, 0)
            .transformDirection(a.mesh.matrixWorld)
            .dot(d);
          if (Math.abs(f) < 0.6) best = d.clone();
        }
      }
    if (!best) continue;
    camera.position.copy(m).addScaledVector(best, far);
    camera.lookAt(m);
    camera.updateMatrixWorld();
    world.render(1, false, 0, false, still);
    out[kind] = renderer.domElement.toDataURL('image/jpeg', 0.9).split(',')[1];
  }
}
/** What the animals add to the usual view: draws and triangles with them and without. */
function drawCost(world, animals, player, [x, y, z, yaw, pitch]) {
  const { camera, scene } = world,
    still = { ...player, active: false },
    { info } = renderer,
    reset = info.autoReset,
    layers = [];
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  const count = () => {
    info.reset();
    world.render(1, false, 0, false, still);
    return { calls: info.render.calls, triangles: info.render.triangles };
  };
  info.autoReset = false;
  try {
    const all = count();
    scene.traverse((o) => {
      if (o.isMesh && o.geometry.morphAttributes.position?.length) {
        layers.push([o, o.layers.mask]);
        o.layers.mask = 0;
      }
    });
    const without = count();
    return {
      ...all,
      animalCalls: all.calls - without.calls,
      animalTriangles: all.triangles - without.triangles,
    };
  } finally {
    for (const [o, mask] of layers) o.layers.mask = mask;
    info.autoReset = reset;
  }
}
