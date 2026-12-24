// A11B: wide views of each place as an ecosystem, and every rare miniature as its player finds it:
// from its authored viewing spot, from the open water round it, and by the game's own journal.
import { Vector3 } from 'three';
import { SightingTracker } from '../src/discovery/journal.ts';
import { SHIP_POSE, wreckShade } from '../src/environment/wreck/WreckLayout.ts';

// Each view is the eye and the point it looks at (m); the wreck's are in the ship's own frame.
const VIEWS = {
  Office: {
    arrival: [0.25, 1.28, 1.6, -0.45, 1.05, -0.6],
    aquarium: [-0.95, 1.4, 0.35, 1.7, 1.3, 0.6],
    desk: [1.1, 1.35, -0.5, -0.9, 0.95, -0.9],
  },
  Underwater: {
    lane: [0, 5, 13, 0, 3.6, -4],
    left: [3, 3.2, 8, -9, 1.6, -4],
    right: [-3, 3.2, 6, 10, 1.6, -4],
    corner: [-13, 6, 11, 4, 1.5, -5],
  },
  OuterWaters: {
    arrival: [0, 5, -36, 0, 2.6, -47],
    channel: [-4.2, 1.4, -35.6, -4.6, 0.6, -50],
    west: [-10.6, 1.2, -42.6, -15, 0.8, -50],
    east: [14.2, 1.4, -44, 8, 0.8, -53],
    back: [0, 3.4, -56, 0, 3, -36],
  },
  KelpForest: {
    arrival: [0, 6, -22, 0, 6, -34],
    floor: [1.5, 2, -20, -5, 2.6, -34],
    canopy: [2, 3, -26, 6, 14, -38],
    edge: [-10, 5, -24, 8, 4, -38],
    back: [4, 6, -44, -2, 5, -24],
  },
  Shipwreck: {
    approach: [-13, 9, -36, 0, 6, -30],
    bow: [-6.5, 5, -59.5, -0.6, 4.6, -49],
    deck: [2.4, 10.4, -44, -1, 7.4, -28],
    bridge: [3, 12.4, -27, 0, 9.4, -17],
    stern: [-7.5, 4.4, -8, -1, 4.6, -15],
    port: [-10.5, 4.6, -27, -3, 4.4, -21],
    hold: [2.6, 3, -41.8, -2.2, 1.9, -36],
  },
  SeaCave: {
    arrival: [0, 5, -14, 0, 4, -28],
    skylight: [7, 3, -18, -2, 3, -34],
    west: [2, 4, -26, -16, 2.4, -30],
    east: [-2, 4, -26, 16, 2.4, -32],
    roof: [-6, 5, -21, -13, 8.5, -30],
  },
  UnderIce: {
    arrival: [0, 6, -16, 0, 6, -30],
    floor: [3, 2.4, -20, -6, 1, -34],
    ceiling: [-4, 5, -20, 6, 13, -36],
    west: [6, 6, -30, -14, 4, -32],
    east: [-6, 6, -30, 14, 4, -34],
  },
};
// A12B (--water): the water itself, looking up, across and down, and out past the reef's edge.
const WATER = {
  Underwater: {
    up: [0, 5, 10, 0, 11, 2],
    across: [0, 6, 12, 0, 6, -8],
    down: [0, 9, 8, 0, 0, -2],
  },
  OuterWaters: {
    up: [0, 5, -36, 0, 14, -47],
    across: [0, 8, -40, 0, 8, -60],
    down: [0, 12, -36, 0, 0, -46],
    over: [4, 6, -62, 4, -8, -74],
  },
  KelpForest: {
    up: [0, 6, -22, 0, 16, -33],
    across: [0, 6, -22, 0, 6, -34],
    down: [0, 13, -22, 0, 0, -32],
  },
  Shipwreck: {
    up: [-13, 5, -36, 0, 16, -30],
    across: [-13, 7, -36, 0, 7, -20],
    down: [-9, 14, -36, 0, 2, -24],
  },
  SeaCave: {
    up: [-6, 4, -16, 3, 12, -27],
    across: [0, 5, -14, 0, 5, -28],
    down: [0, 8, -16, 0, 0, -26],
  },
  UnderIce: {
    up: [0, 6, -16, 0, 16, -30],
    across: [0, 7, -16, 0, 7, -30],
    down: [0, 11, -16, 0, 0, -28],
  },
};
const IDLE = {
  active: false,
  position: { x: 0, y: -999, z: 0 },
  velocity: { x: 0, y: 0, z: 0 },
};
/** A pixel has changed when its three channels together moved by this much. */
const CHANGED = 15;

export default async function composition(world, renderer, name, options) {
  await (world.reef?.grown ?? world.grown);
  // The crest corals follow the gardens in short slices.
  if (world.dressCrests)
    for (let i = 0; i < 200 && !world.crests; i++)
      await new Promise((resolve) => setTimeout(resolve, 50));
  if ('reveal' in world) world.reveal = 1;
  const { camera, scene } = world,
    gl = renderer.getContext(),
    canvas = renderer.domElement,
    images = {},
    views = {},
    eye = new Vector3(),
    target = new Vector3();
  scene.updateMatrixWorld(true);
  const draw = () => {
    if (name === 'Office') world.render(1, 1, true, 0, false);
    else world.render(1, true, 0, false, { ...IDLE, position: IDLE.position });
  };
  const look = () => {
    if (name === 'Shipwreck') world.shade = wreckShade(eye);
    camera.position.copy(eye);
    camera.lookAt(target);
    world.reef?.resort?.(camera.position);
  };
  const jpeg = () => canvas.toDataURL('image/jpeg', 0.93).split(',')[1];
  const one = new Uint8Array(4);
  if (!options.minis)
    for (const [view, pose] of Object.entries(
      options.poses ?? (options.water ? WATER : VIEWS)[name] ?? {},
    )) {
      eye.fromArray(pose);
      target.fromArray(pose, 3);
      if (name === 'Shipwreck') {
        eye.applyMatrix4(SHIP_POSE);
        target.applyMatrix4(SHIP_POSE);
      }
      look();
      const samples = [];
      for (let i = 0; i < options.samples + 2; i++) {
        renderer.info.reset();
        const t = performance.now();
        draw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
        if (i > 1) samples.push(Math.round(performance.now() - t));
      }
      views[view] = {
        samples,
        triangles: renderer.info.render.triangles,
        calls: renderer.info.render.calls,
      };
      draw();
      images[view] = jpeg();
    }

  const minis = world.minis ?? world.aquarium?.anchoredLife.hidden.rare,
    animals =
      name === 'Office' || options.wide
        ? []
        : Object.entries(minis?.animals ?? {}).map(([key, a]) => ({
            kind: a.kind ?? key,
            root: a.pose ?? a.root,
            sight: a.sight,
          })),
    found = {};
  const pixels = () => {
    draw();
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight,
      side = Math.round(h * 0.6),
      data = new Uint8Array(side * side * 4);
    gl.readPixels(
      (w - side) >> 1,
      (h - side) >> 1,
      side,
      side,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data,
    );
    return data;
  };
  /** Pixels that change when the animal (and the shrimp's mate) is taken away. */
  const shownPixels = (a) => {
    look();
    const both = a.kind === 'harlequin' ? [a.root, minis.partner] : [a.root],
      on = pixels();
    for (const r of both) r.visible = false;
    const off = pixels();
    for (const r of both) r.visible = true;
    let n = 0;
    for (let i = 0; i < on.length; i += 4)
      if (
        Math.abs(on[i] - off[i]) +
          Math.abs(on[i + 1] - off[i + 1]) +
          Math.abs(on[i + 2] - off[i + 2]) >
        CHANGED
      )
        n++;
    return n;
  };
  // Each world keeps its solids in its own place: the tank on its aquarium, the others on the
  // swimmer's collision world.
  const colliders =
    (world.world ?? world.collision ?? world.aquarium?.collision)?.colliders ??
    [];
  const inside = (p, r) =>
    colliders.some(
      (c) =>
        c.planes.length &&
        c.planes.every(
          (q) => q.x * p.x + q.y * p.y + q.z * p.z <= q.offset + r,
        ),
    );
  const width = canvas.width,
    height = canvas.height;
  for (const a of animals) {
    const home = minis.homes[a.kind],
      p = a.sight.position,
      forward = new Vector3();
    eye.copy(home.view);
    target.copy(p);
    const count = shownPixels(a);
    draw();
    images[`mini-${a.kind}`] = jpeg();
    // The real journal, from that spot: it must be new, and counted within three seconds.
    camera.getWorldDirection(forward);
    const tracker = new SightingTracker([]);
    let seen = null;
    for (let i = 0; i < 90 && !seen; i++)
      seen = tracker.update([a.sight], eye, forward, 1 / 30);
    // Open water round it: eight bearings at two heights, as far off as it can be recorded from.
    renderer.setSize(480, 300, false);
    const round = [],
      d = Math.min(1.2, a.sight.reach * 0.8);
    for (const rise of [0.3, 0.75])
      for (let i = 0; i < 8; i++) {
        const yaw = (i * Math.PI) / 4,
          up = Math.sin(rise),
          out = Math.cos(rise);
        eye.set(
          p.x + Math.sin(yaw) * out * d,
          p.y + up * d,
          p.z + Math.cos(yaw) * out * d,
        );
        round.push(inside(eye, 0.1) ? null : shownPixels(a));
      }
    renderer.setSize(width, height, false);
    const open = round.filter((n) => n !== null);
    found[a.kind] = {
      id: a.sight.id,
      position: [p.x, p.y, p.z],
      distance: eye.copy(home.view).distanceTo(target),
      pixels: count,
      recorded: seen?.id === a.sight.id,
      sides: { open: open.length, clear: open.filter((n) => n >= 12).length },
      round,
      attachment: home.attachment ?? home.sourceId ?? home.source,
    };
  }
  return { views, minis: found, images };
}
