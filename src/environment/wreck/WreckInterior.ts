import type { Vec3 } from '../../config/world';
import { PAINT, RUST, STEEL } from './ShipwreckModel';
import { COLOURS, type Fittings, type Point } from './WreckParts';
import { HOLD_CARGO, SHIP } from './WreckLayout';

type Box = readonly [Point, Point];
const { machine, casting, brass, copper, canvas, teak, signal } = COLOURS;
/** Top of the tween deck that the crew's quarters stand on. */
const DECK = 3.74;

/**
 * Astra A11: the hold's decks and bulkheads as stiffened plating. The plates are exactly their
 * colliders; angle bars run up the bulkheads and under the tween deck.
 */
export function holdPlating(f: Fittings, boxes: readonly Box[]): void {
  for (const [a, b] of boxes) {
    const flat = b[1] - a[1] < 0.3,
      // The crew's partitions have lost their lowest plates: a swimmer fits beneath them, so the
      // gap stays open and only the post at the doorway still reaches the deck.
      hung = a[1] > 4.4,
      foot = hung ? DECK : a[1];
    f.plate(a, b, flat ? STEEL : hung ? PAINT : RUST);
    if (flat) {
      if (b[0] - a[0] < 4) continue;
      for (let z = a[2] + 0.75; z < b[2] - 0.2; z += 1.5)
        f.box([a[0], a[1] - 0.12, z - 0.04], [b[0], a[1], z + 0.04], STEEL);
      continue;
    }
    // Uprights on both faces, and a doubling strip along a bulkhead's free edge.
    for (let x = a[0] + 0.5; x < b[0] - 0.2; x += 0.95)
      for (const [z, out] of [
        [a[2], -1],
        [b[2], 1],
      ])
        f.box(
          [x - 0.03, a[1], Math.min(z, z + out * 0.06)],
          [x + 0.03, b[1], Math.max(z, z + out * 0.06)],
          STEEL,
        );
    for (const x of [a[0], b[0]])
      if (Math.abs(x) < 4)
        f.box(
          [x - 0.04, foot, a[2] - 0.05],
          [x + 0.04, b[1], b[2] + 0.05],
          STEEL,
        );
  }
}

/** The main engine, inside its collider: bedplate, crankcase, cylinders, manifold, flywheel. */
export function mainEngine(f: Fittings, [a, b]: Box): void {
  const x = (a[0] + b[0]) / 2,
    z0 = a[2],
    z1 = b[2],
    y = a[1];
  f.box([a[0] + 0.05, y, z0], [b[0] - 0.05, y + 0.3, z1], casting, 0.05);
  f.box(
    [x - 1.05, y + 0.3, z0 + 0.15],
    [x + 1.05, y + 1.15, z1 - 0.75],
    machine,
    0.06,
  );
  f.box(
    [x - 0.75, y + 1.15, z0 + 0.25],
    [x + 0.75, y + 1.78, z1 - 0.85],
    machine,
    0.08,
  );
  const pitch = (z1 - z0 - 1.1) / 4;
  for (let i = 0; i < 4; i++) {
    const z = z0 + 0.25 + pitch * (i + 0.5);
    // Each cylinder: a flange, its head, the rocker cover and the injector's cap.
    f.drum('y', [x, y + 1.82, z], 0.5, 0.09, casting, 10);
    f.drum('y', [x, y + 1.97, z], 0.42, 0.24, machine, 10, 0.38);
    f.box(
      [x - 0.3, y + 2.08, z - 0.13],
      [x + 0.3, y + 2.26, z + 0.13],
      machine,
      0.04,
    );
    f.drum('y', [x, y + 2.3, z], 0.06, 0.1, brass, 6);
    // Exhaust to the manifold on one side, the fuel line to its rail on the other.
    f.bar([x + 0.35, y + 1.95, z], [x + 1.2, y + 1.95, z], 0.13, RUST, 8);
    f.drum('x', [x + 0.78, y + 1.95, z], 0.19, 0.06, casting, 8);
    f.pipe(
      [
        [x - 0.3, y + 2.17, z],
        [x - 0.95, y + 2.05, z],
        [x - 0.95, y + 1.5, z],
      ],
      0.03,
      copper,
      5,
    );
    for (const side of [-1, 1]) {
      // Crankcase doors, held by four dogs.
      const face = x + side * 1.05;
      f.box(
        [Math.min(face, face + side * 0.05), y + 0.45, z - 0.36],
        [Math.max(face, face + side * 0.05), y + 1.02, z + 0.36],
        casting,
        0.02,
      );
      for (const dz of [-0.28, 0.28])
        for (const dy of [0.53, 0.94])
          f.drum(
            'x',
            [face + side * 0.07, y + dy, z + dz],
            0.035,
            0.05,
            brass,
            6,
          );
    }
  }
  f.bar(
    [x + 1.2, y + 1.95, z0 + 0.2],
    [x + 1.2, y + 1.95, z1 - 0.8],
    0.2,
    RUST,
    8,
  );
  for (const z of [z0 + 0.2, z1 - 0.8])
    f.drum('z', [x + 1.2, y + 1.95, z], 0.27, 0.07, casting, 8);
  f.box(
    [x - 1.02, y + 1.42, z0 + 0.3],
    [x - 0.88, y + 1.56, z1 - 0.9],
    copper,
    0.02,
  );
  // The plates and rail an engineer walked, along the fuel side.
  const walk = a[0] + 0.02;
  f.box([walk, y + 1.12, z0 + 0.1], [x - 1.05, y + 1.17, z1 - 0.75], STEEL);
  for (let z = z0 + 0.15; z < z1 - 0.7; z += 1.05)
    f.bar(
      [walk + 0.04, y + 1.17, z],
      [walk + 0.04, y + 2.1, z],
      0.024,
      STEEL,
      5,
    );
  for (const dy of [1.65, 2.1])
    f.bar(
      [walk + 0.04, y + dy, z0 + 0.15],
      [walk + 0.04, y + dy, z1 - 0.8],
      0.022,
      STEEL,
      5,
    );
  // The flywheel at the after end, toothed for barring round, and the shaft beyond it.
  const wz = z1 - 0.42;
  f.ring('z', [x, y + 1.05, wz], 0.8, 0.13, casting, 18, 4);
  f.drum('z', [x, y + 1.05, wz], 0.2, 0.5, casting, 10);
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3;
    f.bar(
      [x, y + 1.05, wz],
      [x + Math.cos(t) * 0.76, y + 1.05 + Math.sin(t) * 0.76, wz],
      0.06,
      casting,
      4,
    );
  }
  f.drum('z', [x, y + 1.05, z1 - 0.12], 0.15, 0.24, STEEL, 8);
  // The gauge board and the starting wheel at the forward end.
  f.box(
    [x - 0.6, y + 1.3, z0 + 0.12],
    [x + 0.6, y + 1.76, z0 + 0.2],
    teak,
    0.02,
  );
  for (const [i, dx] of [-0.38, 0, 0.38].entries())
    f.gauge('z', [x + dx, y + 1.53, z0 + 0.12], -1, 0.14, 1.9 - i * 1.3);
  f.drum('z', [x, y + 0.75, z0 + 0.1], 0.05, 0.2, brass, 6);
  f.handwheel('z', [x, y + 0.75, z0 + 0.04], 0.3);
}

/** The generator set, inside its collider: a radiator, the driving engine and the alternator. */
export function generatorSet(f: Fittings, [a, b]: Box): void {
  const x = (a[0] + b[0]) / 2,
    y = a[1],
    z0 = a[2];
  for (const side of [-1, 1])
    f.box(
      [x + side * 0.42 - 0.08, y, z0],
      [x + side * 0.42 + 0.08, y + 0.22, b[2]],
      STEEL,
    );
  for (const dz of [0.2, 1.7, 2.3, 3.7])
    f.box(
      [a[0], y + 0.22, z0 + dz - 0.1],
      [b[0], y + 0.32, z0 + dz + 0.1],
      STEEL,
    );
  // Radiator: a frame round slats.
  f.box([a[0], y + 0.32, z0], [b[0], y + 1.72, z0 + 0.22], machine, 0.04);
  for (let k = 0; k < 7; k++)
    f.box(
      [a[0] + 0.12, y + 0.48 + k * 0.16, z0 - 0.02],
      [b[0] - 0.12, y + 0.55 + k * 0.16, z0 + 0.24],
      casting,
    );
  f.box(
    [x - 0.36, y + 0.32, z0 + 0.35],
    [x + 0.36, y + 1.2, z0 + 1.95],
    machine,
    0.05,
  );
  f.box(
    [x - 0.26, y + 1.2, z0 + 0.45],
    [x + 0.26, y + 1.42, z0 + 1.85],
    casting,
    0.05,
  );
  for (let k = 0; k < 4; k++) {
    const z = z0 + 0.65 + k * 0.34;
    f.drum('y', [x, y + 1.47, z], 0.09, 0.1, brass, 6);
    f.bar([x + 0.26, y + 1.3, z], [x + 0.46, y + 1.3, z], 0.05, RUST, 6);
  }
  f.pipe(
    [
      [x + 0.46, y + 1.3, z0 + 0.5],
      [x + 0.46, y + 1.3, z0 + 1.9],
      [x + 0.46, y + 1.74, z0 + 2.05],
    ],
    0.08,
    RUST,
    8,
  );
  f.box(
    [x - 0.3, y + 0.5, z0 + 1.95],
    [x + 0.3, y + 1.15, z0 + 2.2],
    signal,
    0.05,
  );
  const az = z0 + 3.05;
  f.drum('z', [x, y + 0.92, az], 0.52, 1.5, machine, 12);
  for (let k = 0; k < 5; k++)
    f.drum('z', [x, y + 0.92, az - 0.5 + k * 0.25], 0.56, 0.06, casting, 12);
  f.drum('z', [x, y + 0.92, az + 0.82], 0.34, 0.16, casting, 10, 0.2);
  f.box(
    [x - 0.24, y + 1.4, az - 0.35],
    [x + 0.24, y + 1.74, az + 0.3],
    machine,
    0.03,
  );
  f.gauge('x', [x + 0.24, y + 1.57, az], 1, 0.1, -0.5);
}

/** The oil and air tanks, inside their collider: domed drums on saddles, piped together. */
export function tankBank(f: Fittings, [a, b]: Box): void {
  const x = (a[0] + b[0]) / 2,
    y = a[1],
    r = 0.56;
  for (const [i, z] of [a[2] + 0.62, b[2] - 0.62].entries()) {
    for (const [dx, dz] of [
      [-0.4, -0.4],
      [0.4, -0.4],
      [-0.4, 0.4],
      [0.4, 0.4],
    ])
      f.box(
        [x + dx - 0.06, y, z + dz - 0.06],
        [x + dx + 0.06, y + 0.4, z + dz + 0.06],
        STEEL,
      );
    f.drum('y', [x, y + 0.32, z], 0.3, 0.16, machine, 12, r);
    f.drum('y', [x, y + 1, z], r, 1.2, i ? machine : PAINT, 12);
    f.drum('y', [x, y + 1.7, z], r, 0.2, i ? machine : PAINT, 12, 0.3);
    for (const dy of [0.5, 1.02, 1.54])
      f.ring('y', [x, y + dy, z], r, 0.03, STEEL, 12, 4);
    // A manhole on one side, a level glass on the other.
    f.drum('x', [x + r, y + 1.22, z], 0.17, 0.07, casting, 8);
    f.handwheel('x', [x + r + 0.08, y + 1.22, z], 0.1, brass);
    f.bar(
      [x - r - 0.05, y + 0.6, z],
      [x - r - 0.05, y + 1.45, z],
      0.025,
      COLOURS.dial,
      5,
    );
    for (const dy of [0.6, 1.45])
      f.drum('x', [x - r - 0.02, y + dy, z], 0.045, 0.1, brass, 6);
    f.bar([x, y + 1.78, z], [x, y + 2.02, z], 0.07, copper, 6);
  }
  const top = y + 2.02;
  f.pipe(
    [
      [x, top, a[2] + 0.62],
      [x, top, b[2] - 0.62],
    ],
    0.07,
    copper,
    6,
  );
  f.drum('y', [x, top, (a[2] + b[2]) / 2], 0.12, 0.2, brass, 8);
}

/** Pumps, the switchboard and the pipe runs round the engine room. */
export function engineRoomFittings(f: Fittings): void {
  const floor = SHIP.engine.floor;
  for (const x of [-1.8, 2.55]) {
    const z = -28.62;
    f.box(
      [x - 0.36, floor, z - 0.32],
      [x + 0.36, floor + 0.14, z + 0.32],
      casting,
      0.03,
    );
    f.drum('z', [x, floor + 0.44, z - 0.08], 0.3, 0.24, copper, 10);
    f.drum('y', [x + 0.2, floor + 0.72, z - 0.08], 0.1, 0.4, copper, 8);
    f.drum('y', [x + 0.2, floor + 0.9, z - 0.08], 0.15, 0.05, casting, 8);
    f.drum('z', [x, floor + 0.44, z + 0.19], 0.2, 0.3, machine, 10);
    f.handwheel('y', [x + 0.2, floor + 1.06, z - 0.08], 0.13);
    f.bar(
      [x + 0.2, floor + 0.9, z - 0.08],
      [x + 0.2, floor + 1.06, z - 0.08],
      0.02,
      brass,
      4,
    );
  }
  // The switchboard, facing the engine.
  const bx = -2.35,
    bz = -21.6;
  f.box(
    [bx - 0.7, floor, bz],
    [bx + 0.7, floor + 1.7, bz + 0.42],
    machine,
    0.03,
  );
  f.box(
    [bx - 0.62, floor + 0.85, bz - 0.03],
    [bx + 0.62, floor + 1.6, bz],
    teak,
  );
  for (const [i, dx] of [-0.42, 0, 0.42].entries())
    f.gauge('z', [bx + dx, floor + 1.38, bz - 0.03], -1, 0.13, i * 0.9 - 1);
  for (let i = 0; i < 5; i++) {
    const x = bx - 0.44 + i * 0.22,
      down = i === 1 || i === 4 ? -1 : 1;
    f.box(
      [x - 0.04, floor + 0.92, bz - 0.06],
      [x + 0.04, floor + 1.14, bz - 0.03],
      brass,
    );
    f.bar(
      [x, floor + 1.03, bz - 0.06],
      [x, floor + 1.03 + down * 0.1, bz - 0.17],
      0.018,
      signal,
      4,
    );
  }
  for (const dx of [-0.35, 0.35])
    f.box(
      [bx + dx - 0.3, floor + 0.12, bz - 0.03],
      [bx + dx + 0.3, floor + 0.76, bz],
      casting,
      0.01,
    );
  // Pipes high along both sides, clear of the breach, with flanges and a valve each.
  for (const [side, from, to] of [
    [1, -30.6, -20.4],
    [-1, -30.6, -24.4],
  ] as const)
    for (const [k, y, r, colour] of [
      [0, 3.28, 0.075, copper],
      [1, 3.02, 0.055, RUST],
    ] as const) {
      const x = side * (4.15 + k * 0.03);
      f.bar([x, y, from], [x, y, to], r, colour, 6);
      for (let z = from + 1; z < to; z += 2.1) {
        f.drum('z', [x, y, z], r * 1.7, 0.07, casting, 8);
        if (k) continue;
        f.bar([x, y, z + 0.4], [side * 4.5, y, z + 0.4], 0.03, STEEL, 4);
        f.bar([x, y, z + 0.4], [x, 3.6, z + 0.4], 0.02, STEEL, 4);
      }
      if (!k) f.handwheel('x', [x - side * 0.2, y, (from + to) / 2], 0.13);
    }
}

/** The crew's cabin: two-tier bunks, a locker with its door ajar, the mess table and a stool. */
export function crewCabin(f: Fittings): void {
  for (const side of [-1, 1]) {
    const inner = side * 2.7,
      outer = side * 4.3,
      z0 = -26.4,
      z1 = -25.6;
    for (const x of [inner, outer])
      for (const z of [z0, z1])
        f.bar([x, DECK, z], [x, 6.35, z], 0.035, STEEL, 6);
    for (const y of [4.9, 5.8]) {
      f.box(
        [Math.min(inner, outer), y - 0.06, z0],
        [Math.max(inner, outer), y, z1],
        STEEL,
      );
      // A sodden mattress and pillow, and the board that kept a sleeper in.
      f.box(
        [Math.min(inner, outer) + 0.05, y, z0 + 0.06],
        [Math.max(inner, outer) - 0.05, y + 0.13, z1 - 0.06],
        canvas,
        0.04,
      );
      f.box(
        [side * 4.02 - 0.17, y + 0.12, z0 + 0.14],
        [side * 4.02 + 0.17, y + 0.23, z1 - 0.14],
        COLOURS.dial,
        0.04,
      );
      f.box(
        [Math.min(inner, outer), y - 0.05, z1],
        [Math.max(inner, outer), y + 0.2, z1 + 0.035],
        teak,
      );
    }
    for (const y of [5.05, 5.35, 5.65])
      f.bar([inner, y, z0 + 0.04], [inner, y, z1 - 0.04], 0.022, STEEL, 5);
  }
  // The locker, against the forward partition.
  const lx = -3.55,
    lz = -27.66;
  f.box([lx - 0.5, DECK, lz], [lx + 0.5, DECK + 1.75, lz + 0.42], PAINT, 0.02);
  f.box(
    [lx - 0.47, DECK + 0.08, lz + 0.42],
    [lx - 0.01, DECK + 1.68, lz + 0.45],
    machine,
  );
  f.within([lx + 0.47, 0, lz + 0.44], 0.75, () => {
    f.box([-0.46, DECK + 0.08, 0], [0, DECK + 1.68, 0.03], machine);
    for (let i = 0; i < 3; i++)
      f.box(
        [-0.36, DECK + 1.36 + i * 0.09, 0.03],
        [-0.1, DECK + 1.4 + i * 0.09, 0.045],
        casting,
      );
  });
  f.box(
    [lx + 0.01, DECK + 0.08, lz + 0.421],
    [lx + 0.46, DECK + 1.68, lz + 0.424],
    COLOURS.glass,
  );
  f.box(
    [lx - 0.08, DECK + 0.85, lz + 0.45],
    [lx - 0.05, DECK + 1.02, lz + 0.48],
    brass,
  );
  // The mess table against the after partition, a mug left on it, a stool on its side.
  const tx = -1.9,
    tz = -24.72;
  f.box(
    [tx - 0.68, DECK + 0.72, tz - 0.36],
    [tx + 0.68, DECK + 0.77, tz + 0.36],
    teak,
    0.015,
  );
  for (const dx of [-0.68, 0.68])
    f.box(
      [tx + dx - 0.02, DECK + 0.72, tz - 0.36],
      [tx + dx + 0.02, DECK + 0.81, tz + 0.36],
      teak,
    );
  for (const dx of [-0.55, 0.55])
    for (const dz of [-0.28, 0.28])
      f.bar(
        [tx + dx, DECK, tz + dz],
        [tx + dx, DECK + 0.72, tz + dz],
        0.03,
        STEEL,
        5,
      );
  f.drum('y', [tx + 0.3, DECK + 0.83, tz], 0.05, 0.11, COLOURS.dial, 8);
  f.ring('z', [tx + 0.36, DECK + 0.83, tz], 0.03, 0.009, COLOURS.dial, 6, 3);
  f.drum('x', [tx + 0.2, DECK + 0.17, tz - 0.85], 0.17, 0.05, teak, 10);
  for (const [dy, dz] of [
    [0.09, 0],
    [-0.07, 0.1],
    [-0.07, -0.1],
  ])
    f.bar(
      [tx + 0.2, DECK + 0.17 + dy, tz - 0.85 + dz],
      [tx - 0.25, DECK + 0.17 + dy * 1.7, tz - 0.85 + dz * 1.5],
      0.018,
      STEEL,
      5,
    );
}

/** Battens on the crates and hoops on the drums, standing on the cargo's own faces. */
export function cargoDetail(f: Fittings): void {
  const board = (at: Vec3, h: Vec3) => {
    const t = 0.03,
      w = 0.09;
    for (const s of [-1, 1]) {
      const z = at.z + s * h.z,
        x = at.x + s * h.x;
      for (const e of [-1, 1]) {
        const y = at.y + e * (h.y - w / 2);
        f.box(
          [at.x - h.x, y - w / 2, Math.min(z, z + s * t)],
          [at.x + h.x, y + w / 2, Math.max(z, z + s * t)],
          teak,
        );
        f.box(
          [Math.min(x, x + s * t), y - w / 2, at.z - h.z],
          [Math.max(x, x + s * t), y + w / 2, at.z + h.z],
          teak,
        );
        const cx = at.x + e * (h.x - w / 2),
          cz = at.z + e * (h.z - w / 2);
        f.box(
          [cx - w / 2, at.y - h.y + w, Math.min(z, z + s * t)],
          [cx + w / 2, at.y + h.y - w, Math.max(z, z + s * t)],
          teak,
        );
        f.box(
          [Math.min(x, x + s * t), at.y - h.y + w, cz - w / 2],
          [Math.max(x, x + s * t), at.y + h.y - w, cz + w / 2],
          teak,
        );
      }
      // One diagonal brace on each long face.
      f.bar(
        [at.x - h.x + w, at.y - h.y + w, z + s * 0.012],
        [at.x + h.x - w, at.y + h.y - w, z + s * 0.012],
        0.04,
        teak,
        4,
      );
    }
  };
  for (const { at, half, drum } of HOLD_CARGO) {
    if (!drum) {
      board(at, half);
      continue;
    }
    for (const dy of [-0.97, -0.33, 0.33, 0.97])
      f.ring('y', [at.x, at.y + dy * half.y, at.z], half.x, 0.022, RUST, 14, 4);
    f.drum(
      'y',
      [at.x + 0.22, at.y + half.y + 0.015, at.z],
      0.05,
      0.05,
      brass,
      6,
    );
  }
}
