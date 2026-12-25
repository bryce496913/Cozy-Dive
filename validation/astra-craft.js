// A11: fixed close views of what people made (the office, the tank's ornaments and the wreck),
// what each costs to draw, and fingerprints of everything solid and of all the wreck's growth.
import { Vector3 } from 'three';
import { SHIP_POSE, wreckShade } from '../src/environment/wreck/WreckLayout.ts';

// Each view is the eye and the point it looks at (m); the wreck's are in the ship's own frame.
const VIEWS = {
  Office: {
    arrival: [0.25, 1.28, 1.6, -0.45, 1.05, -0.6],
    desk: [-0.72, 1.32, 0.12, -0.7, 0.8, -0.72],
    desktop: [-0.3, 1.16, -1.25, -0.85, 0.76, -0.68],
    tank: [0.42, 1.3, 0.35, 1.34, 0.92, 0.6],
    cabinet: [0.15, 0.95, 1.5, 1.34, 0.5, 0.6],
    chair: [0.5, 1.05, -1.5, -0.6, 0.55, -1.4],
    door: [0.2, 1.35, 0.7, 1.0, 1.1, 2.1],
    hardware: [0.95, 1.7, 0.95, 1.12, 1.72, 2.07],
    ceiling: [-0.6, 1.2, 1.7, 0.3, 2.7, -0.6],
  },
  Underwater: {
    arch: [-15.6, 2.6, -7.6, -14.8, 1.7, -11.6],
    boat: [-8.8, 2.2, 7.6, -11.4, 0.7, 10],
    chest: [-3.6, 1.7, 12, -5.1, 0.6, 9.7],
    corner: [13.6, 7.5, 9.4, 18, 7.2, 14],
    statue: [2.6, 2.4, 8.4, 4.9, 1.7, 5.2],
    log: [11.6, 3, 7.6, 14.8, 1.2, 5.2],
    filter: [12.6, 11.4, -7.8, 16.9, 11.8, -12.6],
  },
  Shipwreck: {
    side: [-8, 4.6, -31, -4.8, 4.4, -35.5],
    foredeck: [2.8, 11.2, -46.2, 0, 9.4, -50],
    bow: [-6.4, 8.6, -56, -3, 7.6, -51],
    deck: [2.2, 9.6, -40.2, -0.6, 7.2, -31],
    winch: [0.9, 8.4, -40.6, -1.2, 7.4, -38.6],
    house: [2.6, 9.4, -24.6, 0, 9.3, -17.8],
    helm: [-1.6, 8.9, -13.4, 0.2, 8.1, -16.9],
    wheelhouse: [1.3, 12.1, -13.9, -0.2, 11.2, -17.2],
    stern: [-3.8, 2.6, -8.6, 0, 2.2, -12],
    hold: [2.6, 3, -41.8, -2.2, 1.9, -38],
    engine: [3.4, 3, -29.8, 0.4, 2.2, -25.6],
    tanks: [2.6, 2.6, -20.4, -1, 1.9, -22.6],
    crew: [0, 5.9, -28.6, -2.6, 5.2, -25],
  },
};

/** 32-bit FNV-1a of numbers rounded to a tenth of a millimetre. */
function hasher() {
  let h = 2166136261;
  return {
    add: (v) => {
      h = Math.imul(h ^ (Math.round(v * 1e4) | 0), 16777619);
    },
    get hex() {
      return (h >>> 0).toString(16);
    },
  };
}

function solids(world, renderer, name) {
  const out = {},
    seen = new Set();
  const find = (o, depth, path) => {
    if (!o || typeof o !== 'object' || seen.has(o) || depth > 6) return;
    seen.add(o);
    if (ArrayBuffer.isView(o)) return;
    if (Array.isArray(o) && o[0]?.planes && o[0]?.min) {
      const h = hasher();
      for (const c of o) {
        for (const k of ['x', 'y', 'z']) {
          h.add(c.min[k]);
          h.add(c.max[k]);
        }
        for (const p of c.planes)
          for (const v of [p.x, p.y, p.z, p.offset]) h.add(v);
      }
      out[path] = { count: o.length, hash: h.hex };
      return;
    }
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
  return out;
}

/** Triangles of the made things, and a fingerprint of every colony (its transforms). */
function census(scene) {
  const made = {},
    growth = {};
  scene.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry,
      triangles = (g.index?.count ?? g.attributes.position.count) / 3,
      parent = m.parent?.name ?? '';
    if (
      /^(Glass office|Office aquarium|Wall clock)$/.test(parent) ||
      /^Wreck (hull|decks|hold|superstructure|fittings|hold maze|made fittings)$/.test(
        m.name,
      )
    )
      made[m.name || parent] = (made[m.name || parent] ?? 0) + triangles;
    if (
      (m.isInstancedMesh && parent === 'Shipwreck') ||
      /^Coral garden/.test(parent)
    ) {
      const h = hasher();
      m.updateWorldMatrix(true, false);
      for (const v of m.matrixWorld.elements) h.add(v);
      if (m.isInstancedMesh) for (const v of m.instanceMatrix.array) h.add(v);
      else for (const v of g.attributes.position.array) h.add(v);
      // Later meshes of the same kind are numbered, so one never stands in for another.
      const key = `${parent}/${m.name}/${triangles}`;
      let id = key;
      for (let i = 2; id in growth; i++) id = `${key}#${i}`;
      growth[id] = h.hex;
    }
  });
  return { made, growth };
}

export default async function craft(world, renderer, name) {
  await (world.reef?.grown ?? world.grown);
  if ('reveal' in world) world.reveal = 1;
  const { camera, scene } = world,
    gl = renderer.getContext(),
    pixel = new Uint8Array(4),
    images = {},
    views = {},
    eye = new Vector3(),
    target = new Vector3();
  scene.updateMatrixWorld(true);
  const report = { solids: solids(world, renderer, name), ...census(scene) };
  const idle = {
    active: false,
    position: { x: 0, y: -999, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
  };
  const draw = () => {
    renderer.info.reset();
    const t = performance.now();
    if (name === 'Office') world.render(1, 1, true, 0, false);
    else
      world.render(1, true, 0, false, { ...idle, position: camera.position });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return Math.round(performance.now() - t);
  };
  for (const [view, pose] of Object.entries(VIEWS[name] ?? {})) {
    eye.fromArray(pose);
    target.fromArray(pose, 3);
    if (name === 'Shipwreck') {
      eye.applyMatrix4(SHIP_POSE);
      target.applyMatrix4(SHIP_POSE);
    }
    // Inside the ship the torch is lit, as it is for a swimmer there.
    if (name === 'Shipwreck') world.shade = wreckShade(eye);
    camera.position.copy(eye);
    camera.lookAt(target);
    world.reef?.resort?.(camera.position);
    const samples = [];
    for (let i = 0; i < 7; i++) {
      const ms = draw();
      if (i > 1) samples.push(ms);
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
  return { ...report, views, images };
}
