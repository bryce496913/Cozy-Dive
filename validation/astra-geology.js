// A10: fixed views of the stone in every world, a fingerprint of everything solid, and how close
// each patrol, visitor and schooling fish comes to the stone that is drawn.
import { Triangle, Vector3 } from 'three';

// Each view is the eye and the point it looks at (m).
const VIEWS = {
  Underwater: {
    ridge: [-3.2, 2.2, 5, -7.2, 1.3, 1.6],
    terraces: [8.2, 2.4, 1.6, 12.4, 1.3, -3.6],
  },
  OuterWaters: {
    cliff: [5, 6.4, -38, 9, 6, -29],
    reef: [8, 2.6, -36, 12.5, 1, -42],
    mouth: [-3, 5.5, -40, -0.6, 7, -30],
    shelf: [2, 0.4, -47, 12, -0.6, -53],
  },
  KelpForest: {
    wall: [8.5, 4, -17, 14, 5, -8.6],
    mouth: [3, 4.4, -16, 0, 5, -8],
    side: [19, 3, -30, 25.5, 3.4, -36],
  },
  Shipwreck: { wall: [-15, 3.4, -36, -25, 4, -46] },
  SeaCave: {
    wall: [-10, 6, -20, -19, 5, -25],
    pillar: [9.5, 4.6, -25, 15.6, 4.4, -31.5],
    entrance: [2.6, 3.4, -18, 0, 3.4, -9],
    boulders: [-7, 2.6, -28, -12, 0.8, -31],
  },
  UnderIce: {
    outcrop: [-2.5, 2.2, -21, -6.5, 1, -17],
    stones: [3.4, 2.6, -28.4, 6.5, 1.1, -32],
  },
};
const STONE =
  /rock|stone|ridge|bommie|cliff|wall|boulder|tunnel|arch|pillar|dropstone|collar|formation|rubble|backdrop|chimney|sinkhole/i;
const NOT_STONE =
  /coral|garden|kelp stalks|wall kelp|sponge|rock crab|fish|algae|debris|halimeda|darkness|glow|glass|statue|icicle|shaft/i;

/** 32-bit FNV-1a of numbers rounded to a tenth of a millimetre. */
function fingerprint(colliders) {
  let h = 2166136261;
  const add = (v) => {
    h = Math.imul(h ^ (Math.round(v * 1e4) | 0), 16777619);
  };
  for (const c of colliders) {
    for (const k of ['x', 'y', 'z']) {
      add(c.min[k]);
      add(c.max[k]);
    }
    for (const p of c.planes) for (const v of [p.x, p.y, p.z, p.offset]) add(v);
  }
  return (h >>> 0).toString(16);
}

/** The drawn stone's triangles in 2 m cells, for nearest-distance queries out to `REACH`. */
const CELL = 2,
  REACH = 4;
function stoneIndex(scene) {
  const cells = new Map(),
    v = [new Vector3(), new Vector3(), new Vector3()];
  let triangles = 0;
  scene.traverse((m) => {
    if (!m.isMesh || m.material?.transparent) return;
    const name = `${m.name} ${m.parent?.name} ${m.material?.name}`;
    if (!STONE.test(name) || NOT_STONE.test(name)) return;
    const p = m.geometry.attributes.position,
      index = m.geometry.index,
      n = index?.count ?? p.count,
      count = m.isInstancedMesh ? m.count : 1;
    for (let k = 0; k < count; k++) {
      const world = m.matrixWorld.clone();
      if (m.isInstancedMesh) {
        const own = world.clone();
        m.getMatrixAt(k, own);
        world.multiply(own);
      }
      for (let i = 0; i + 2 < n; i += 3) {
        for (let j = 0; j < 3; j++)
          v[j]
            .fromBufferAttribute(p, index ? index.getX(i + j) : i + j)
            .applyMatrix4(world);
        const t = new Triangle(v[0].clone(), v[1].clone(), v[2].clone());
        triangles++;
        const lo = v[0].clone().min(v[1]).min(v[2]),
          hi = v[0].clone().max(v[1]).max(v[2]);
        if (Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) > 24) continue;
        for (let x = Math.floor(lo.x / CELL); x <= hi.x / CELL; x++)
          for (let y = Math.floor(lo.y / CELL); y <= hi.y / CELL; y++)
            for (let z = Math.floor(lo.z / CELL); z <= hi.z / CELL; z++) {
              const key = `${x},${y},${z}`;
              (cells.get(key) ?? cells.set(key, []).get(key)).push(t);
            }
      }
    }
  });
  const near = new Vector3(),
    at = new Vector3();
  return {
    triangles,
    distance(p) {
      at.set(p.x, p.y, p.z);
      let best = REACH;
      const r = REACH / CELL,
        cx = Math.floor(p.x / CELL),
        cy = Math.floor(p.y / CELL),
        cz = Math.floor(p.z / CELL);
      for (let x = cx - r; x <= cx + r; x++)
        for (let y = cy - r; y <= cy + r; y++)
          for (let z = cz - r; z <= cz + r; z++)
            for (const t of cells.get(`${x},${y},${z}`) ?? [])
              best = Math.min(
                best,
                t.closestPointToPoint(at, near).distanceTo(at),
              );
      return best;
    },
  };
}

export default async function geology(world, renderer, name) {
  await (world.reef?.grown ?? world.grown);
  if ('reveal' in world) world.reveal = 1;
  const { camera, scene } = world,
    gl = renderer.getContext(),
    pixel = new Uint8Array(4),
    images = {},
    views = {};
  scene.updateMatrixWorld(true);
  const solids = {},
    cruisers = [],
    schools = [],
    seen = new Set();
  const find = (o, depth, path) => {
    if (!o || typeof o !== 'object' || seen.has(o) || depth > 6) return;
    seen.add(o);
    if (ArrayBuffer.isView(o)) return;
    if (Array.isArray(o) && o[0]?.planes && o[0]?.min) {
      solids[path] = { count: o.length, hash: fingerprint(o) };
      return;
    }
    if (o.route?.length && o.position && o.species?.speed && o.restart)
      return void cruisers.push(o);
    if (o.fish?.[0]?.position && o.advance && o.habitat)
      return void schools.push(o);
    if (o.isObject3D || o.isMaterial || o.isBufferGeometry || o === renderer)
      return;
    if (o instanceof Element || o.isTexture) return;
    if (o instanceof Map || Array.isArray(o)) {
      let i = 0;
      for (const v of o.values()) find(v, depth + 1, `${path}[${i++}]`);
      return;
    }
    for (const [k, v] of Object.entries(o)) find(v, depth + 1, `${path}.${k}`);
  };
  find(world, 0, name);
  const idle = {
    active: false,
    position: { x: 0, y: -999, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
  };
  const draw = () => {
    renderer.info.reset();
    const t = performance.now();
    world.render(1, true, 0, false, { ...idle, position: camera.position });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return Math.round(performance.now() - t);
  };
  for (const [view, pose] of Object.entries(VIEWS[name] ?? {})) {
    camera.position.fromArray(pose);
    camera.lookAt(pose[3], pose[4], pose[5]);
    world.reef?.resort?.(camera.position);
    const samples = [];
    for (let i = 0; i < 9; i++) {
      const ms = draw();
      if (i) samples.push(ms);
    }
    views[view] = {
      samples,
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
    };
    images[view] = renderer.domElement
      .toDataURL('image/jpeg', 0.93)
      .split(',')[1];
  }
  // Animals against the drawn stone, after the pictures so those stay comparable.
  const stone = stoneIndex(scene),
    clearance = {};
  const note = (id, p, radius) => {
    const d = stone.distance(p),
      row = (clearance[id] ??= {
        samples: 0,
        nearest: REACH,
        radius,
        inside: 0,
      });
    row.samples++;
    row.nearest = Math.min(row.nearest, +d.toFixed(4));
    if (d < radius * 0.5) row.inside++;
  };
  cruisers.forEach((c, i) => {
    c.restart(0);
    const steps = 400,
      dt = c.route.length / c.species.speed / steps;
    for (let k = 0; k < steps; k++) {
      c.update(Math.min(dt, 1));
      note(`${c.species.id} ${i}`, c.position, c.species.radius);
    }
  });
  schools.forEach((s, i) => {
    for (let k = 0; k < 240; k++) {
      s.advance(1 / 30, true, idle);
      if (k % 24 === 0)
        for (const f of s.fish) note(`school ${i}`, f.position, f.radius);
    }
  });
  return {
    views,
    images,
    solids,
    clearance,
    stoneTriangles: stone.triangles,
    memory: { ...renderer.info.memory },
  };
}
