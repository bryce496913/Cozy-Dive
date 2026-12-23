// A12: how well each kind of animal reads against the hardest backdrop in its own world.
//
// The Phase 2 comparison put every model seven metres away in the aquarium and judged it by eye.
// This stages the same models seven metres away at home, against a chosen surface, and measures:
//   outline  share of the silhouette's edge pixels that differ visibly from what is behind them
//   contrast mean difference between the animal and its immediate surroundings
// Differences are in OKLab (perceptual: 0.02 is just noticeable side by side).
import {
  Box3,
  Color,
  Matrix4,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three';
import { LIGHT_BEAMS } from '../src/config/lightBeams.ts';
import { SHIP_POSE, wreckShade } from '../src/environment/wreck/WreckLayout.ts';

/** Two colours this far apart (OKLab) are told apart at a glance in motion. */
export const VISIBLE = 0.035;
/**
 * Astra A12: what each kind of animal must reach (docs/LOW_POLY_ART_DIRECTION.md, "Creature
 * readability"). `outline` is the least share of the silhouette that is visible, `edge` the least
 * mean difference along it.
 */
export const LIMITS = {
  /** Large animals, and small ones coloured to be seen. */
  clear: { outline: 0.45, edge: 0.05 },
  /** Small animals coloured like their water or their dark: found by looking, never lost. */
  camouflaged: { outline: 0.33, edge: 0.03 },
  /** Rare miniatures from their viewing spots, about a metre away. */
  mini: { outline: 0.7, edge: 0.07 },
};
/** No staged animal may be lighter than its surroundings by more than this: nothing glows. */
export const GLOW = 0.15;
/** In a shaft an animal is at least this much lighter than beside it (OKLab lightness). */
export const CROSSED = 0.008;
const CAMOUFLAGED = /^(blue tang|blueTang) .*(reef|shaft)$|^soldierfish/;
// `from` and `toward` choose the backdrop: the animal rests `off` m in front of the first surface on
// that line (or `at` m along it in open water) and the eye is seven metres back.
// `yaw` turns it from side-on; `size` is its longest side (m).
const CASES = {
  OuterWaters: {
    'eagle ray / sand': [
      'eagleRay',
      3.6,
      [-4.4, 5, -36],
      [-4.6, -0.6, -43],
      0.7,
    ],
    'manta / sand': ['mantaRay', 4.4, [-4.4, 5, -36], [-4.6, -0.6, -43], 1],
    'eagle ray / water': ['eagleRay', 3.6, [0, 6, -40], [0, 6.5, -60], null, 7],
    'reef shark / reef': [
      'reefShark',
      2.4,
      [-4.2, 2.6, -36],
      [-13, 1.2, -44],
      0.9,
    ],
    'reef shark / water': [
      'reefShark',
      2.4,
      [0, 6, -40],
      [0, 6.5, -60],
      null,
      7,
    ],
    'blue tang / reef': [
      'blueTang',
      0.5,
      [-4.2, 2.6, -36],
      [-13, 1.2, -44],
      0.6,
    ],
  },
  KelpForest: {
    'bat ray / sand': ['batRay', 3.3, [2, 5, -22], [1, 0, -30], 0.7],
    'leopard shark / sand': [
      'leopardShark',
      2.2,
      [2, 5, -22],
      [1, 0, -30],
      0.4,
    ],
    'garibaldi / kelp': [
      'garibaldi',
      0.5,
      [2, 4, -22],
      [-9, 3.6, -30],
      null,
      7,
    ],
    'blacksmith / water': [
      'blacksmith',
      0.4,
      [0, 6, -20],
      [0, 9, -40],
      null,
      7,
    ],
  },
  Shipwreck: {
    'sweeper / hold': ['sweeper', 0.3, [0.3, 4.2, -28.5], [0.2, 4.2, -38], 1],
    'grouper / hold': ['grouper', 2, [0.3, 4.2, -28.5], [0.2, 4.2, -38], 1],
    'soldierfish / hold': [
      'soldierfish',
      0.4,
      [0.3, 4.2, -28.5],
      [0.2, 4.2, -38],
      1,
    ],
    'reef shark / hull': ['reefShark', 2.4, [-12, 5, -30], [0, 5, -30], 1],
    'eagle ray / sand': ['eagleRay', 3.6, [-14, 5, -34], [-9, -0.5, -38], 0.7],
  },
  SeaCave: {
    'whitetip / west wall': [
      'whitetipShark',
      1.8,
      [-6, 5, -26],
      [-22, 4.4, -29],
      0.9,
    ],
    'whitetip / east wall': [
      'whitetipShark',
      1.8,
      [6, 5, -28],
      [22, 4.4, -27],
      0.9,
    ],
    'nurse shark / west wall': [
      'nurseShark',
      2.9,
      [-6, 5, -26],
      [-22, 4.4, -29],
      1,
    ],
    'whitetip / floor': ['whitetipShark', 1.8, [0, 4.4, -18], [2, 0, -25], 0.4],
    'soldierfish / wall': [
      'soldierfish',
      0.4,
      [-6, 5, -26],
      [-22, 4.4, -29],
      0.8,
    ],
    'turtle / water': ['seaTurtle', 2, [0, 5, -14], [0, 6, -34], null, 7],
  },
  UnderIce: {
    'weddell seal / ice': ['weddellSeal', 3, [4, 6, -22], [6, 16, -32], 1.2],
    'seal pup / ice': ['weddellSealPup', 1.3, [4, 6, -22], [6, 16, -32], 0.9],
    'leopard seal / water': [
      'leopardSeal',
      3.3,
      [4, 7, -20],
      [2, 8.5, -40],
      null,
      7,
    ],
    'silverfish / water': [
      'silverfish',
      0.5,
      [4, 6, -20],
      [2, 6, -40],
      null,
      7,
    ],
    'silverfish / beam': [
      'silverfish',
      0.5,
      [-6.3, 9, -20.8],
      [-6.3, 9, -27.8],
      null,
      7,
    ],
    'icefish / water': ['icefish', 0.6, [4, 5, -20], [2, 5, -40], null, 7],
    'icefish / floor': ['icefish', 0.6, [3, 4, -20], [0, 0, -26], 0.4],
    'notothen / ice': ['notothen', 0.4, [4, 6, -22], [6, 16, -32], 0.5],
  },
  Underwater: {
    'chromis / reef': ['chromis', 0.4, [2, 4, 8], [-9, 1.6, -4], 0.6],
    'tang / water': ['blueTang', 0.5, [0, 6, 10], [0, 7, -8], null, 7],
    'cardinalfish / reef': ['cardinalfish', 0.5, [2, 4, 8], [-9, 1.6, -4], 0.6],
  },
};
// Fish crossing from shade into light: the same fish at the heart of a shaft and beside it.
// [asset, size, world profile, beam, height, eye direction (x, z)]
const CROSSING = {
  OuterWaters: ['blueTang', 0.5, 'outer', 3, 6, [0, 1]],
  KelpForest: ['garibaldi', 0.5, 'kelp', 3, 5, [0, 1]],
  SeaCave: ['whitetipShark', 1.8, 'cave', 0, 5, [0, 1]],
  UnderIce: ['icefish', 0.6, 'ice', 0, 8, [0, 1]],
  Underwater: ['blueTang', 0.5, 'tank', 3, 6, [0, 1]],
};
/** The staged pair as ordinary cases: in the shaft, and one and a half shaft widths beside it. */
function crossing(name) {
  if (!CROSSING[name]) return {};
  const [id, size, world, index, y, [ex, ez]] = CROSSING[name],
    f = LIGHT_BEAMS[world],
    [x, z, top, foot] = f.beams[index],
    d = f.top - y,
    r = top + (foot - top) * (d / f.length),
    at = (side) => {
      const p = [x + f.lean[0] * d + side * r, y, z + f.lean[1] * d];
      return [
        id,
        size,
        [p[0] + ex * DISTANCE, y, p[2] + ez * DISTANCE],
        p,
        null,
        DISTANCE,
      ];
    };
  return { [`${id} / shaft`]: at(0), [`${id} / beside shaft`]: at(-1.6) };
}
const DISTANCE = 7;
const IDLE = {
  active: false,
  position: { x: 0, y: -999, z: 0 },
  velocity: { x: 0, y: 0, z: 0 },
};
const linear = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
function oklab(data, i) {
  const r = linear[data[i]],
    g = linear[data[i + 1]],
    b = linear[data[i + 2]],
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.4505937099 * m - 0.808675766 * s,
  ];
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export default async function readability(world, renderer, name, options) {
  await (world.reef?.grown ?? world.grown);
  if (world.dressCrests)
    for (let i = 0; i < 200 && !world.crests; i++)
      await new Promise((resolve) => setTimeout(resolve, 50));
  if ('reveal' in world) world.reveal = 1;
  const { camera, scene } = world,
    gl = renderer.getContext(),
    canvas = renderer.domElement,
    w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight,
    images = {},
    cases = {},
    eye = new Vector3(),
    at = new Vector3(),
    flat = new MeshBasicMaterial({ color: new Color(1, 0, 1), fog: false });
  flat.toneMapped = false;
  scene.updateMatrixWorld(true);
  const draw = () =>
    world.render(1, true, 0, false, { ...IDLE, position: IDLE.position });
  const look = () => {
    if (name === 'Shipwreck') world.shade = wreckShade(eye);
    camera.position.copy(eye);
    camera.lookAt(at);
    world.reef?.resort?.(camera.position);
  };
  const read = () => {
    draw();
    const data = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return data;
  };
  /** Compares a frame with the animal against one without it, over its exact silhouette. */
  const measure = (show, hide, paint) => {
    draw();
    const on = read();
    paint(true);
    const stencil = read();
    paint(false);
    hide();
    const off = read();
    show();
    const mask = new Uint8Array(w * h);
    let area = 0;
    for (let i = 0; i < mask.length; i++)
      if (
        Math.abs(stencil[i * 4] - on[i * 4]) +
          Math.abs(stencil[i * 4 + 1] - on[i * 4 + 1]) +
          Math.abs(stencil[i * 4 + 2] - on[i * 4 + 2]) >
        60
      ) {
        mask[i] = 1;
        area++;
      }
    let edge = 0,
      read1 = 0,
      sum = 0;
    const inner = [0, 0, 0],
      outer = [0, 0, 0];
    let rim = 0;
    const reach = Math.max(3, Math.round(Math.sqrt(area) * 0.12));
    const ring = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        const a = oklab(on, i * 4);
        for (let k = 0; k < 3; k++) inner[k] += a[k];
        if (mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w]) continue;
        // Against what it covers: the backdrop just outside is the same thing a pixel away.
        const d = apart(a, oklab(off, i * 4));
        edge++;
        sum += d;
        if (d >= VISIBLE) read1++;
        for (let dy = -reach; dy <= reach; dy += 2)
          for (let dx = -reach; dx <= reach; dx += 2) {
            const j = i + dy * w + dx;
            if (j < 0 || j >= ring.length || mask[j] || ring[j]) continue;
            ring[j] = 1;
            const o = oklab(off, j * 4);
            for (let k = 0; k < 3; k++) outer[k] += o[k];
            rim++;
          }
      }
    if (!area || !edge) return { area: 0 };
    for (let k = 0; k < 3; k++) {
      inner[k] /= area;
      outer[k] /= rim;
    }
    const r = (n) => Math.round(n * 1000) / 1000;
    return {
      area,
      outline: r(read1 / edge),
      edge: r(sum / edge),
      contrast: r(apart(inner, outer)),
      lighter: r(inner[0] - outer[0]),
      animal: inner.map(r),
      behind: outer.map(r),
    };
  };
  const crop = (px) => {
    // A square round the animal, at its own size on screen.
    const c = document.createElement('canvas'),
      side = Math.min(h, Math.max(220, px));
    c.width = c.height = 260;
    draw();
    c.getContext('2d').drawImage(
      canvas,
      (w - side) / 2,
      (h - side) / 2,
      side,
      side,
      0,
      0,
      260,
      260,
    );
    return c.toDataURL('image/jpeg', 0.92).split(',')[1];
  };
  const loader = window.audit.world.authored.loader;
  for (const [title, spec] of Object.entries(
    options.minis
      ? {}
      : (options.cases ?? { ...CASES[name], ...crossing(name) }),
  )) {
    const [id, size, from, toward, off, along] = spec;
    eye.fromArray(from);
    at.fromArray(toward);
    if (name === 'Shipwreck') {
      eye.applyMatrix4(SHIP_POSE);
      at.applyMatrix4(SHIP_POSE);
    }
    const line = at.clone().sub(eye).normalize();
    let far = along;
    if (off !== null) {
      world.reef?.resort?.(eye);
      const hits = new Raycaster(eye, line, 0.1, 60)
        .intersectObjects(scene.children, true)
        .filter(
          (hit) =>
            hit.object.visible &&
            !hit.object.material.transparent &&
            !/Body|beam|shaft|water|surface|dome|glow|krill/i.test(
              hit.object.name,
            ),
        );
      far = (hits[0]?.distance ?? DISTANCE) - off;
    }
    at.copy(eye).addScaledVector(line, far);
    eye.copy(at).addScaledVector(line, -DISTANCE);
    const lease = await loader.acquire(id),
      model = lease.model,
      body = model.getObjectByName('Body');
    let far2 = model.getObjectByName('Body_LOD1');
    if (far2) far2.visible = false;
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(body, true),
      s = size / Math.max(...box.getSize(new Vector3()).toArray()),
      centre = box.getCenter(new Vector3());
    // Side on, turned a little towards the eye; level, as it swims.
    const yaw = Math.atan2(line.x, line.z) - Math.PI / 2 + 0.45 + Math.PI / 2;
    const hold = new Matrix4()
      .makeRotationY(yaw)
      .scale(new Vector3(s, s, s))
      .setPosition(at);
    model.applyMatrix4(
      hold.multiply(
        new Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z),
      ),
    );
    scene.add(model);
    model.updateMatrixWorld(true);
    look();
    const own = body.material;
    cases[title] = {
      id,
      ...measure(
        () => (model.visible = true),
        () => (model.visible = false),
        (on) => (body.material = on ? flat : own),
      ),
    };
    images[title.replaceAll(' ', '-').replace('/', 'vs')] = crop(
      (size / DISTANCE / 2 / Math.tan((camera.fov * Math.PI) / 360)) * h * 1.7,
    );
    model.removeFromParent();
    lease.release();
  }
  // The rare miniatures, as their player finds them.
  const minis = world.minis ?? world.aquarium?.anchoredLife.hidden.rare;
  if (!options.wide)
    for (const [key, a] of Object.entries(minis?.animals ?? {})) {
      const kind = a.kind ?? key,
        root = a.pose ?? a.root;
      eye.copy(minis.homes[kind].view);
      at.copy(a.sight.position);
      look();
      const own = new Map();
      root.traverse((o) => o.isMesh && own.set(o, o.material));
      const found = measure(
        () => (root.visible = true),
        () => (root.visible = false),
        (on) => own.forEach((m, o) => (o.material = on ? flat : m)),
      );
      cases[`mini ${kind}`] = { id: a.sight.id, ...found };
      images[`mini-${kind}`] = crop(Math.sqrt(found.area ?? 400) * 3);
    }
  flat.dispose();
  for (const [title, c] of Object.entries(cases)) {
    c.kind = title.startsWith('mini ')
      ? 'mini'
      : name === 'OuterWaters' || title.startsWith('soldierfish')
        ? CAMOUFLAGED.test(title)
          ? 'camouflaged'
          : 'clear'
        : 'clear';
    const limit = LIMITS[c.kind];
    c.passes =
      c.outline >= limit.outline &&
      c.edge >= limit.edge &&
      (c.kind === 'mini' || c.lighter <= GLOW);
  }
  const lit = Object.keys(cases).find((k) => k.endsWith('/ shaft'));
  if (lit) {
    const c = cases[lit],
      shade = cases[lit.replace('/ shaft', '/ beside shaft')];
    c.brighter = Math.round((c.animal[0] - shade.animal[0]) * 1000) / 1000;
    c.passes &&= c.brighter >= CROSSED;
  }
  // The animals that live here must carry the same light as the staged models.
  const { hasAnimalLight } =
    await import('/src/rendering/atmosphere/AnimalLight.ts').catch(() => ({}));
  const lights = { lit: [], unlit: [] };
  scene.traverse((o) => {
    if (!o.isMesh || !o.material?.isMeshStandardMaterial) return;
    if (!/Body/.test(o.name) && !o.material.userData.coreFish) return;
    lights[hasAnimalLight?.(o.material) ? 'lit' : 'unlit'].push(
      `${o.parent?.parent?.parent?.name || o.parent?.name}/${o.name}`,
    );
  });
  return { views: {}, minis: {}, cases, images, lights };
}
