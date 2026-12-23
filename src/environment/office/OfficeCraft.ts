import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OFFICE, TANK } from '../../config/office';
import { bentTube, softBox } from './OfficeFurniture';

/**
 * Astra A11: the office's small made things, built the way the real ones are (keys on a keyboard,
 * covers round pages, a jointed lamp, a hinged tank hood), where there were plain slabs. Every
 * part goes into the office's existing per-material batches, so nothing here adds a draw.
 */
export type CraftKey =
  | 'darkWood'
  | 'paint'
  | 'fabric'
  | 'metal'
  | 'ceramic'
  | 'paper'
  | 'glow'
  | 'trim';
type Color = readonly [number, number, number];
type Triple = readonly [number, number, number];
/** Takes a part, its place and its colour (the office's batcher). */
export interface PartSink {
  add(
    key: CraftKey,
    source: THREE.BufferGeometry,
    at: Triple,
    color: Color,
    rotation?: Triple,
    scale?: Triple,
  ): void;
}
const hex = (h: number): Color => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};
const INK = hex(0x2a2420),
  STEEL = hex(0xbdb7ae),
  DARK = hex(0x3a3330),
  CREAM = hex(0xefe6d6),
  BRASS = hex(0xb08d52);

const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const turned = (
  top: number,
  bottom: number,
  height: number,
  sides = 12,
  open = false,
) => new THREE.CylinderGeometry(top, bottom, height, sides, 1, open);

/** Runs `build` with positions and yaw taken from a place in the room. */
function at(sink: PartSink, origin: Triple, yaw: number): PartSink {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return {
    add: (key, g, p, color, r = [0, 0, 0], scale) =>
      sink.add(
        key,
        g,
        [
          origin[0] + p[0] * c + p[2] * s,
          origin[1] + p[1],
          origin[2] - p[0] * s + p[2] * c,
        ],
        color,
        [r[0], r[1] + yaw, r[2]],
        scale,
      ),
  };
}

/** Keycaps (five faces each: nothing sees their undersides) as one geometry. */
export function keycaps(
  keys: readonly { x: number; z: number; w: number; d: number }[],
  height = 0.006,
): THREE.BufferGeometry {
  const p: number[] = [],
    inset = 0.0018;
  for (const k of keys) {
    const x0 = k.x - k.w / 2,
      x1 = k.x + k.w / 2,
      z0 = k.z - k.d / 2,
      z1 = k.z + k.d / 2,
      base = [
        [x0, 0, z0],
        [x1, 0, z0],
        [x1, 0, z1],
        [x0, 0, z1],
      ],
      top = [
        [x0 + inset, height, z0 + inset],
        [x1 - inset, height, z0 + inset],
        [x1 - inset, height, z1 - inset],
        [x0 + inset, height, z1 - inset],
      ],
      quad = (a: number[], b: number[], c: number[], d: number[]) =>
        p.push(...a, ...c, ...b, ...a, ...d, ...c);
    quad(top[0], top[1], top[2], top[3]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(base[i], base[j], top[j], top[i]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

/** A keyboard: a wedge case on two feet, five rows of keys and a space bar. +z is its far edge. */
export function keyboard(
  sink: PartSink,
  x: number,
  y: number,
  z: number,
): void {
  const b = at(sink, [x, y, z], 0),
    tilt = -0.045;
  b.add(
    'trim',
    softBox(0.44, 0.014, 0.135, 0.004, 4),
    [0, 0.011, 0],
    hex(0x232427),
    [tilt, 0, 0],
  );
  for (const s of [-1, 1])
    b.add('trim', box(0.03, 0.008, 0.01), [s * 0.17, 0.004, 0.055], INK);
  const pitch = 0.0186,
    letters: { x: number; z: number; w: number; d: number }[] = [],
    accents: typeof letters = [];
  // Rows from the sitter (-z) outward; the widths of each row's end keys give the usual stagger.
  const rows: number[][] = [
    [1.4, 1.2, 1.2, 6.2, 1.2, 1.2, 1.4, 1.2],
    [2.2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.8],
    [1.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.2],
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
  ];
  rows.forEach((row, r) => {
    let cursor = 0;
    for (const [i, w] of row.entries()) {
      const key = {
        // The sitter looks along +z, so their left is +x.
        x: 0.206 - (cursor + w / 2) * pitch,
        z: -0.047 + r * 0.0225,
        w: w * pitch - 0.0022,
        d: 0.0195,
      };
      (r > 0 && r < 4 && i > 0 && i < row.length - 1 ? letters : accents).push(
        key,
      );
      cursor += w;
    }
  });
  // The number pad, four across.
  for (let r = 0; r < 5; r++)
    for (let i = 0; i < 4; i++)
      (i < 3 && r < 4 ? letters : accents).push({
        x: -0.146 - i * pitch,
        z: -0.047 + r * 0.0225,
        w: pitch - 0.0022,
        d: 0.0195,
      });
  b.add('trim', keycaps(letters), [0, 0.0175, 0], hex(0x4b4a49), [tilt, 0, 0]);
  b.add('trim', keycaps(accents), [0, 0.0175, 0], hex(0x38393b), [tilt, 0, 0]);
}

/** A mouse: an arched shell, the split between its buttons, a wheel and its tail. */
export function mouse(sink: PartSink, x: number, y: number, z: number): void {
  const g = softBox(0.062, 0.034, 0.108, 0.014, 6),
    p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = p.getZ(i) / 0.054,
      top = p.getY(i) > 0 ? 1 : 0.2;
    p.setXYZ(
      i,
      p.getX(i) * (1 - 0.12 * v * v),
      // Highest under the palm (-z, toward the sitter), falling away to the buttons.
      p.getY(i) + top * (-0.007 * v - 0.007 * v * v),
      p.getZ(i),
    );
  }
  g.computeVertexNormals();
  const b = at(sink, [x, y, z], 0.08);
  b.add('trim', g, [0, 0.018, 0], hex(0x3a3b3d));
  b.add(
    'trim',
    box(0.0016, 0.003, 0.05),
    [0, 0.0265, 0.024],
    INK,
    [0.42, 0, 0],
  );
  b.add('metal', turned(0.0075, 0.0075, 0.006, 10), [0, 0.0265, 0.026], STEEL, [
    0,
    0,
    Math.PI / 2,
  ]);
}

/** A mug of coffee: a thick lip, an inside, and a handle. */
export function mug(
  sink: PartSink,
  x: number,
  y: number,
  z: number,
  yaw: number,
): void {
  const b = at(sink, [x, y, z], yaw),
    glaze = hex(0x7fa3a0),
    r = 0.036,
    h = 0.088;
  const wall = new THREE.LatheGeometry(
    [
      [0.001, 0],
      [r * 0.82, 0],
      [r, 0.012],
      [r, h],
      [r - 0.004, h + 0.001],
      [r - 0.005, h - 0.02],
      [0.001, h - 0.02],
    ].map(([a, c]) => new THREE.Vector2(a, c)),
    14,
  );
  b.add('ceramic', wall, [0, 0, 0], glaze);
  b.add(
    'ceramic',
    turned(r - 0.005, r - 0.005, 0.002, 14),
    [0, h - 0.017, 0],
    hex(0x3b2417),
  );
  const handle = new THREE.TorusGeometry(0.024, 0.0055, 6, 12, Math.PI);
  handle.rotateZ(-Math.PI / 2);
  b.add('ceramic', handle, [r - 0.002, h * 0.5, 0], glaze);
}

/** A steel cup of pencils and pens, each leaning its own way. */
export function penCup(sink: PartSink, x: number, y: number, z: number): void {
  const b = at(sink, [x, y, z], 0.3);
  b.add('metal', turned(0.034, 0.032, 0.092, 14), [0, 0.046, 0], hex(0x8d8a85));
  b.add('trim', turned(0.03, 0.03, 0.002, 14), [0, 0.0925, 0], INK);
  for (const [i, c] of [0xc9962f, 0x3f5f7d, 0xa8442f, 0x5b6b4a].entries()) {
    const a = i * 1.7,
      lean = 0.16,
      dx = Math.cos(a) * 0.018,
      dz = Math.sin(a) * 0.018,
      tilt: Triple = [Math.sin(a) * lean, 0, -Math.cos(a) * lean];
    b.add(
      'paint',
      turned(0.0036, 0.0036, 0.09, 6),
      [dx, 0.128, dz],
      hex(c),
      tilt,
    );
    b.add(
      'paint',
      turned(0.0008, 0.0036, 0.012, 6),
      [dx + Math.cos(a) * 0.0081, 0.1785, dz + Math.sin(a) * 0.0081],
      hex(0xd9b98c),
      tilt,
    );
  }
}

/** Hardbacks: two boards and a rounded spine round a block of pages. The spine faces +z. */
export function bookStack(
  sink: PartSink,
  x: number,
  y: number,
  z: number,
  books: readonly {
    cover: number;
    w: number;
    d: number;
    h: number;
    yaw: number;
  }[],
): void {
  let base = y;
  for (const k of books) {
    const b = at(sink, [x, base, z], k.yaw),
      cover = hex(k.cover),
      board = 0.003;
    b.add('paper', box(k.w, board, k.d), [0, board / 2, 0], cover);
    b.add('paper', box(k.w, board, k.d), [0, k.h - board / 2, 0], cover);
    b.add(
      'paper',
      box(k.w - 0.01, k.h - board * 2, k.d - 0.012),
      [0, k.h / 2, 0.001],
      hex(0xe9dfc6),
    );
    const spine = turned(k.h / 2, k.h / 2, k.w, 10);
    b.add(
      'paper',
      spine,
      [0, k.h / 2, k.d / 2 - 0.004],
      cover,
      [0, 0, Math.PI / 2],
      [1, 1, 0.55],
    );
    // Two gilt bands across the spine.
    for (const s of [-1, 1])
      b.add(
        'paper',
        turned(k.h / 2 + 0.0006, k.h / 2 + 0.0006, 0.005, 10),
        [s * k.w * 0.36, k.h / 2, k.d / 2 - 0.004],
        hex(0xc9a55c),
        [0, 0, Math.PI / 2],
        [1, 1, 0.56],
      );
    base += k.h;
  }
}

/** An open notebook: a cover, two leaves of pages swelling to the gutter, a ribbon and a pen. */
export function notebook(
  sink: PartSink,
  x: number,
  y: number,
  z: number,
  yaw: number,
): void {
  const b = at(sink, [x, y, z], yaw);
  b.add('paper', box(0.31, 0.003, 0.218), [0, 0.0015, 0], hex(0x6d3b2a));
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(
        0.146,
        0.009,
        0.206,
        5,
        1,
        1,
      ).toNonIndexed(),
      p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 0) {
        const u = 0.5 - (s * p.getX(i)) / 0.146;
        p.setY(
          i,
          p.getY(i) +
            0.006 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.86) -
            0.002,
        );
      }
    const page = new THREE.BufferGeometry();
    page.setAttribute('position', p);
    page.computeVertexNormals();
    b.add('paper', page, [s * 0.075, 0.0075, 0], hex(0xf1ead8));
  }
  // Ruled lines read as a few pale strokes; no writing.
  for (let i = 0; i < 5; i++)
    b.add(
      'paper',
      box(0.1 - (i % 3) * 0.018, 0.0006, 0.0022),
      [0.078, 0.0163, 0.07 - i * 0.024],
      hex(0xa9b4ba),
    );
  b.add(
    'fabric',
    box(0.006, 0.001, 0.1),
    [0.004, 0.0125, -0.09],
    hex(0xa8442f),
  );
  b.add(
    'trim',
    turned(0.0045, 0.0045, 0.12, 8),
    [-0.07, 0.0195, -0.01],
    hex(0x2f4858),
    [Math.PI / 2, 0, 0.5],
  );
  b.add(
    'metal',
    turned(0.0012, 0.0045, 0.014, 8),
    [-0.07 - Math.sin(0.5) * 0.0665, 0.0195, -0.01 + Math.cos(0.5) * 0.0665],
    STEEL,
    [Math.PI / 2, 0, 0.5],
  );
}

/**
 * The desk lamp: a weighted base, two pairs of arms with a knuckle at each joint, and a flared
 * shade on a collar. The shade hangs where it always did, so its light is unchanged.
 */
export function deskLamp(
  sink: PartSink,
  x: number,
  y: number,
  z: number,
): void {
  const b = at(sink, [x, y, z], 0),
    joints: readonly (readonly [number, number])[] = [
      [0, 0.045],
      [-0.07, 0.31],
      [0.135, 0.505],
    ];
  b.add('metal', turned(0.066, 0.082, 0.014, 20), [0, 0.007, 0], DARK);
  b.add('metal', turned(0.04, 0.066, 0.01, 20), [0, 0.019, 0], DARK);
  b.add('metal', turned(0.013, 0.016, 0.03, 10), [0, 0.034, 0], BRASS);
  for (let i = 0; i < 2; i++) {
    const [ax, ay] = joints[i],
      [bx, by] = joints[i + 1],
      length = Math.hypot(bx - ax, by - ay),
      lean = -Math.atan2(bx - ax, by - ay);
    for (const s of [-1, 1])
      b.add(
        'metal',
        turned(0.0045, 0.0045, length, 8),
        [(ax + bx) / 2, (ay + by) / 2, s * 0.012],
        DARK,
        [0, 0, lean],
      );
    // The balance spring along the lower half of each arm.
    b.add(
      'metal',
      turned(0.0065, 0.0065, length * 0.36, 8),
      [ax + (bx - ax) * 0.3, ay + (by - ay) * 0.3, 0],
      STEEL,
      [0, 0, lean],
    );
  }
  for (const [jx, jy] of joints) {
    b.add('metal', turned(0.0125, 0.0125, 0.034, 12), [jx, jy, 0], BRASS, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
  const tilt: Triple = [0, 0, -0.35],
    // Along the shade's axis from its centre.
    along = (d: number): Triple => [
      0.18 + Math.sin(0.35) * d,
      0.43 + Math.cos(0.35) * d,
      0,
    ];
  b.add('metal', turned(0.018, 0.024, 0.03, 12), along(0.066), BRASS, tilt);
  b.add(
    'paint',
    turned(0.046, 0.095, 0.11, 20, true),
    along(0),
    hex(0xc9b48a),
    tilt,
  );
  b.add(
    'paint',
    turned(0.024, 0.046, 0.004, 20),
    along(0.056),
    hex(0xc9b48a),
    tilt,
  );
  const rim = new THREE.TorusGeometry(0.095, 0.0028, 5, 20);
  rim.rotateX(Math.PI / 2);
  b.add('metal', rim, along(-0.055), BRASS, tilt);
  b.add(
    'glow',
    new THREE.SphereGeometry(0.028, 12, 8),
    along(-0.014),
    hex(0xffd59a),
  );
  // Its flex, away over the back of the desk.
  b.add(
    'trim',
    bentTube(
      [
        new THREE.Vector3(0.07, 0.006, 0.02),
        new THREE.Vector3(0.02, 0.005, 0.1),
        new THREE.Vector3(-0.08, 0.005, 0.12),
        new THREE.Vector3(-0.135, 0.005, 0.16),
      ],
      0.003,
      12,
      5,
    ),
    [0, 0, 0],
    INK,
  );
}

/** A wall plate `w` x `h` with a bevelled inner field, facing along x (`out` +1 or -1). */
function plate(
  sink: PartSink,
  p: Triple,
  out: number,
  h: number,
  w: number,
): void {
  sink.add('paint', box(0.008, h, w), [p[0] + out * 0.004, p[1], p[2]], CREAM);
  sink.add(
    'trim',
    box(0.0012, h * 0.8, w * 0.8),
    [p[0] + out * 0.0082, p[1], p[2]],
    hex(0xb9b2a4),
  );
}

/** Two rockers by the door, a thermostat with its dial, and sockets by the desk and the tank. */
export function wallFittings(sink: PartSink): void {
  const r = OFFICE.room;
  const sw: Triple = [r.max.x, 1.15, 1.75];
  plate(sink, sw, -1, 0.12, 0.085);
  for (const s of [-1, 1])
    sink.add(
      'paint',
      box(0.008, 0.07, 0.028),
      [sw[0] - 0.01, sw[1], sw[2] + s * 0.0165],
      CREAM,
      [0, 0, s * 0.07],
    );
  const th: Triple = [r.min.x, 1.4, 0.95];
  plate(sink, th, 1, 0.105, 0.105);
  sink.add(
    'paint',
    turned(0.036, 0.04, 0.018, 20),
    [th[0] + 0.018, th[1], th[2]],
    CREAM,
    [0, 0, -Math.PI / 2],
  );
  sink.add(
    'metal',
    turned(0.024, 0.024, 0.003, 20),
    [th[0] + 0.0285, th[1], th[2]],
    STEEL,
    [0, 0, -Math.PI / 2],
  );
  sink.add(
    'trim',
    box(0.002, 0.014, 0.003),
    [th[0] + 0.0305, th[1] + 0.014, th[2]],
    hex(0xa8442f),
  );
  for (const [x, z, out] of [
    [r.min.x, -0.05, 1],
    [r.max.x, -0.35, -1],
  ] as const) {
    plate(sink, [x, 0.3, z], out, 0.085, 0.145);
    for (const s of [-1, 1])
      for (const [dy, dz] of [
        [0.012, 0],
        [-0.01, -0.011],
        [-0.01, 0.011],
      ])
        sink.add(
          'trim',
          box(0.0012, 0.013, 0.004),
          [x + out * 0.0092, 0.3 + dy, z + s * 0.034 + dz],
          INK,
        );
  }
}

/** A flat paper shape: its outline (x across, y up, m) facing +z. */
function cut(points: readonly (readonly [number, number])[]) {
  return new THREE.ShapeGeometry(
    new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))),
  );
}
const PRINT = {
  width: 0.36,
  height: 0.46,
  /** Centre height (m): a clear hand of wall shows between the frames and the tank's lid. */
  y: 1.78,
  /** Either side of the tank's own middle. */
  apart: 0.235,
} as const;
/**
 * Astra A11B: a pair of cut-paper prints over the aquarium, an angelfish and a ray, in the
 * reef's own colours, so the tank reads as somebody's and the bare wall above it as its place.
 */
export function aquariumPrints(sink: PartSink): void {
  const wall = OFFICE.room.max.x,
    deep = hex(0x1f5f6b),
    pale = hex(0xa9d3cc),
    coral = hex(0xd9704f),
    sun = hex(0xe9b949),
    mat = hex(0xf4ecdd),
    { width: w, height: h } = PRINT;
  for (const [i, dz] of [-PRINT.apart, PRINT.apart].entries()) {
    const hung = at(sink, [wall, PRINT.y, TANK.position.z + dz], -Math.PI / 2),
      sea = i ? pale : deep,
      layer = (
        points: readonly (readonly [number, number])[],
        z: number,
        color: Color,
      ) => hung.add('paper', cut(points), [0, 0, z], color);
    for (const s of [-1, 1]) {
      hung.add(
        'darkWood',
        box(w + 0.03, 0.018, 0.022),
        [0, (s * (h + 0.012)) / 2, 0.012],
        hex(0x6b4630),
      );
      hung.add(
        'darkWood',
        box(0.018, h, 0.022),
        [(s * (w + 0.012)) / 2, 0, 0.012],
        hex(0x6b4630),
      );
    }
    hung.add('paper', new THREE.PlaneGeometry(w, h), [0, 0, 0.006], mat);
    hung.add(
      'paper',
      new THREE.PlaneGeometry(w - 0.09, h - 0.11),
      [0, 0.006, 0.0075],
      sea,
    );
    // The sand, cut in one low sweep.
    layer(
      [
        [-0.135, -0.169],
        [0.135, -0.169],
        [0.135, -0.118],
        [0.05, -0.136],
        [-0.04, -0.112],
        [-0.135, -0.13],
      ],
      0.009,
      hex(0xe8d7b4),
    );
    if (i === 0) {
      // An angelfish: tall fins, a deep body, two bars and an eye.
      layer(
        [
          [-0.072, 0.012],
          [-0.02, 0.062],
          [0.05, 0.132],
          [0.034, 0.05],
          [0.052, 0.022],
          [0.092, 0.048],
          [0.084, 0.012],
          [0.092, -0.026],
          [0.052, 0.002],
          [0.034, -0.026],
          [0.044, -0.096],
          [-0.018, -0.04],
        ],
        0.0105,
        sun,
      );
      for (const x of [-0.028, 0.012])
        layer(
          [
            [x - 0.007, 0.054],
            [x + 0.007, 0.066],
            [x + 0.007, -0.043],
            [x - 0.007, -0.031],
          ],
          0.012,
          deep,
        );
      hung.add(
        'paper',
        new THREE.CircleGeometry(0.006, 10),
        [-0.05, 0.019, 0.012],
        INK,
      );
    } else {
      // A ray gliding up and away, its tail trailing.
      layer(
        [
          [-0.115, 0.03],
          [-0.03, 0.088],
          [0, 0.104],
          [0.03, 0.088],
          [0.115, 0.03],
          [0.04, -0.004],
          [0.008, -0.03],
          [0.013, -0.105],
          [-0.004, -0.034],
          [-0.04, -0.004],
        ],
        0.0105,
        deep,
      );
      for (const [x, y, r] of [
        [-0.05, 0.036, 0.006],
        [0.046, 0.04, 0.007],
        [-0.014, 0.058, 0.005],
        [0.016, 0.022, 0.005],
      ])
        hung.add('paper', new THREE.CircleGeometry(r, 9), [x, y, 0.012], pale);
    }
    // A little coral on each foreground, the two of them making one reef.
    const m = i ? 1 : -1;
    layer(
      [
        [m * 0.12, -0.13],
        [m * 0.115, -0.062],
        [m * 0.1, -0.1],
        [m * 0.088, -0.048],
        [m * 0.078, -0.102],
        [m * 0.058, -0.074],
        [m * 0.066, -0.13],
      ].map(([x, y]) => [x, y] as const),
      0.0115,
      coral,
    );
  }
}

/** Frames round the light panels, the air cassette's louvres and grille, and a smoke alarm. */
export function ceilingFittings(
  sink: PartSink,
  panels: readonly { x: number; z: number }[],
  cassette: { x: number; z: number },
): void {
  const H = OFFICE.room.max.y,
    white = CREAM;
  for (const p of panels) {
    for (const s of [-1, 1]) {
      sink.add(
        'paint',
        box(0.022, 0.014, 1.244),
        [p.x + s * 0.311, H - 0.007, p.z],
        white,
      );
      sink.add(
        'paint',
        box(0.6, 0.014, 0.022),
        [p.x, H - 0.007, p.z + s * 0.611],
        white,
      );
    }
    // The diffuser's centre bar.
    sink.add('paint', box(0.6, 0.004, 0.012), [p.x, H - 0.014, p.z], white);
  }
  const { x, z } = cassette;
  sink.add('paint', box(0.66, 0.016, 0.66), [x, H - 0.008, z], white);
  sink.add('paint', box(0.6, 0.03, 0.6), [x, H - 0.025, z], white);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      dx = Math.sin(a),
      dz = Math.cos(a);
    // A dark slot on each side, its blade hanging open.
    sink.add(
      'trim',
      box(0.42, 0.004, 0.05),
      [x + dx * 0.245, H - 0.041, z + dz * 0.245],
      INK,
      [0, a, 0],
    );
    sink.add(
      'paint',
      box(0.41, 0.005, 0.046),
      [x + dx * 0.252, H - 0.054, z + dz * 0.252],
      white,
      [0.5, a, 0],
    );
  }
  sink.add('trim', box(0.38, 0.004, 0.38), [x, H - 0.041, z], hex(0x77797a));
  for (let i = 0; i < 9; i++)
    sink.add(
      'paint',
      box(0.37, 0.008, 0.012),
      [x, H - 0.045, z - 0.16 + i * 0.04],
      hex(0xd8d2c6),
      [0.4, 0, 0],
    );
  sink.add(
    'paint',
    turned(0.05, 0.056, 0.012, 20),
    [-0.6, H - 0.006, 0.6],
    white,
  );
  sink.add(
    'paint',
    turned(0.036, 0.028, 0.02, 20),
    [-0.6, H - 0.022, 0.6],
    white,
  );
  sink.add(
    'trim',
    turned(0.037, 0.037, 0.004, 20),
    [-0.6, H - 0.016, 0.6],
    hex(0x8d8a85),
  );
}

/** The glass door's working parts: a lever on its rose and lock, hinges, a closer and a stop. */
export function doorHardware(sink: PartSink, inner: number): void {
  const d = OFFICE.door,
    x = d.from + 0.11,
    y = 1.02,
    face = inner - 0.0225;
  sink.add('trim', box(0.062, 0.21, 0.03), [x, y, face - 0.012], INK);
  sink.add(
    'metal',
    turned(0.024, 0.026, 0.01, 16),
    [x, y + 0.035, face - 0.032],
    STEEL,
    [Math.PI / 2, 0, 0],
  );
  sink.add(
    'metal',
    turned(0.0095, 0.0095, 0.04, 10),
    [x, y + 0.035, face - 0.052],
    STEEL,
    [Math.PI / 2, 0, 0],
  );
  // The lever: out from its spindle, along the door, turned back at the tip.
  sink.add(
    'metal',
    bentTube(
      [
        new THREE.Vector3(x, y + 0.035, face - 0.066),
        new THREE.Vector3(x + 0.04, y + 0.036, face - 0.07),
        new THREE.Vector3(x + 0.11, y + 0.033, face - 0.068),
        new THREE.Vector3(x + 0.125, y + 0.032, face - 0.05),
      ],
      0.0085,
      14,
      8,
    ),
    [0, 0, 0],
    STEEL,
  );
  sink.add(
    'metal',
    turned(0.013, 0.013, 0.008, 12),
    [x, y - 0.05, face - 0.03],
    BRASS,
    [Math.PI / 2, 0, 0],
  );
  sink.add('trim', box(0.003, 0.011, 0.002), [x, y - 0.05, face - 0.0345], INK);
  const hinge = d.to - 0.03;
  for (const hy of [0.25, 1.08, 1.9]) {
    sink.add(
      'metal',
      turned(0.0085, 0.0085, 0.1, 10),
      [hinge, hy, face - 0.008],
      STEEL,
    );
    for (const s of [-1, 1]) {
      sink.add(
        'metal',
        box(0.03, 0.088, 0.003),
        [hinge + s * 0.0215, hy, face - 0.0015],
        STEEL,
      );
      sink.add(
        'metal',
        turned(0.0055, 0.0085, 0.006, 10),
        [hinge, hy + s * 0.053, face - 0.008],
        STEEL,
        s < 0 ? [Math.PI, 0, 0] : [0, 0, 0],
      );
    }
  }
  // The closer on the head rail, its arm folded to the frame.
  const top = d.height - 0.04;
  sink.add(
    'trim',
    box(0.2, 0.045, 0.04),
    [d.to - 0.24, top, face - 0.02],
    hex(0x4a4643),
  );
  sink.add(
    'metal',
    box(0.17, 0.005, 0.014),
    [d.to - 0.19, top + 0.033, face - 0.075],
    STEEL,
    [0, 0.55, 0],
  );
  sink.add(
    'metal',
    box(0.15, 0.005, 0.014),
    [d.to - 0.185, top + 0.039, face - 0.075],
    STEEL,
    [0, -0.5, 0],
  );
  sink.add(
    'metal',
    turned(0.009, 0.009, 0.016, 10),
    [d.to - 0.118, top + 0.036, face - 0.118],
    STEEL,
  );
}

/** Leads down behind the monitors to a grommet in the desk. */
export function monitorLeads(
  sink: PartSink,
  monitors: readonly number[],
  z: number,
): void {
  const top = OFFICE.desk.size.y,
    gx = (monitors[0] + monitors[1]) / 2,
    gz = OFFICE.desk.center.z + OFFICE.desk.size.z / 2 - 0.055;
  sink.add('trim', turned(0.028, 0.028, 0.004, 16), [gx, top + 0.002, gz], INK);
  for (const [i, x] of monitors.entries()) {
    const side = Math.sign(gx - x);
    sink.add(
      'trim',
      bentTube(
        [
          new THREE.Vector3(x + side * 0.06, top + 0.24, z + 0.034),
          new THREE.Vector3(x + side * 0.07, top + 0.1, z + 0.075),
          new THREE.Vector3(x + side * 0.14, top + 0.008, z + 0.1),
          new THREE.Vector3(
            gx - side * 0.008,
            top + 0.004,
            gz + (i - 0.5) * 0.012,
          ),
        ],
        0.0035,
        18,
        5,
      ),
      [0, 0, 0],
      INK,
    );
    // The stand's clamp plate, and four screws in it.
    sink.add(
      'trim',
      box(0.09, 0.09, 0.008),
      [x, top + 0.31, z + 0.036],
      hex(0x4a4643),
    );
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        sink.add(
          'metal',
          turned(0.004, 0.004, 0.003, 6),
          [x + sx * 0.034, top + 0.31 + sy * 0.034, z + 0.0415],
          STEEL,
          [Math.PI / 2, 0, 0],
        );
    for (let k = 0; k < 6; k++)
      sink.add(
        'trim',
        box(0.2, 0.004, 0.003),
        [x, top + 0.385 + k * 0.007, z + 0.0335],
        INK,
      );
  }
}

/** Hand holes in the cardboard boxes' ends, and a paper label. */
export function boxDetail(sink: PartSink): void {
  const c = OFFICE.boxes.center;
  sink.add(
    'trim',
    box(0.002, 0.026, 0.085),
    [c.x - 0.2405, 0.235, c.z],
    hex(0x4d3a26),
  );
  sink.add(
    'paper',
    box(0.12, 0.075, 0.0015),
    [c.x - 0.1, 0.1, c.z + 0.2005],
    hex(0xf3f1ea),
  );
  for (let i = 0; i < 3; i++)
    sink.add(
      'paper',
      box(0.085 - i * 0.02, 0.005, 0.001),
      [c.x - 0.11 - i * 0.01, 0.118 - i * 0.017, c.z + 0.2015],
      hex(0x7d8488),
    );
}

/**
 * The aquarium itself, in the tank's own frame (its base at y 0, its front at +z): a mitred trim
 * round the glass's foot and head, and a proper hood: a skirt over the rim, a hinged feeding flap
 * and service lid with finger notches, vents over the filter, a lamp under its own cover, and the
 * lead running down behind to the wall. No part of it crosses the glass the reef is seen through.
 */
export function aquariumHardware(
  add: (
    key: CraftKey,
    g: THREE.BufferGeometry,
    at: Triple,
    color: Color,
    rotation?: Triple,
  ) => void,
): void {
  const { x: sx, y: sy, z: sz } = TANK.size,
    shell = hex(0x2a302f),
    seam = hex(0x141817),
    lid = hex(0x353d3b),
    e = 0.012;
  // The glass's own edges: slim posts where panes meet, and trim at its foot and head.
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      add('trim', box(e, sy, e), [(x * sx) / 2, sy / 2, (z * sz) / 2], seam);
  for (const [y, h, out] of [
    [0.007, 0.014, 0.016],
    [sy - 0.008, 0.016, 0.018],
  ]) {
    for (const s of [-1, 1]) {
      add('trim', box(sx + out, h, out), [0, y, (s * sz) / 2], shell);
      add('trim', box(out, h, sz + out), [(s * sx) / 2, y, 0], shell);
    }
  }
  // The hood: a skirt, a sloped shoulder, and the deck its lids lie in.
  const w = sx + 0.03,
    d = sz + 0.03,
    foot = sy - 0.004;
  add('trim', box(w, 0.026, d), [0, foot + 0.013, 0], shell);
  const shoulder = new THREE.CylinderGeometry(
    Math.SQRT1_2 * 0.93,
    Math.SQRT1_2,
    0.02,
    4,
    1,
  );
  shoulder.rotateY(Math.PI / 4);
  shoulder.scale(w, 1, d);
  add('trim', shoulder.toNonIndexed(), [0, foot + 0.036, 0], shell);
  shoulder.dispose();
  const deck = foot + 0.046,
    flap = 0.17,
    rear = d * 0.43,
    front = d * 0.445;
  add('trim', box(w * 0.915, 0.003, d * 0.915), [0, deck, 0], seam);
  // Two feeding flaps at the front, the long service lid behind them.
  for (const s of [-1, 1]) {
    const cx = s * w * 0.228;
    add(
      'trim',
      box(w * 0.445, 0.008, flap),
      [cx, deck + 0.004, front - flap / 2],
      lid,
    );
    add(
      'trim',
      box(0.09, 0.0025, 0.02),
      [cx, deck + 0.0085, front - 0.016],
      seam,
    );
    add(
      'trim',
      box(0.07, 0.006, 0.008),
      [cx, deck + 0.0105, front - 0.027],
      shell,
    );
    for (const k of [-1, 1])
      add(
        'metal',
        turned(0.0042, 0.0042, 0.055, 8),
        [cx + k * w * 0.14, deck + 0.009, front - flap - 0.004],
        hex(0x8d8a85),
        [0, 0, Math.PI / 2],
      );
  }
  // The lamp: a raised housing with ribs for its heat, and light escaping along its front edge.
  const lampZ = front - flap - 0.055;
  add('trim', box(w * 0.9, 0.022, 0.075), [0, deck + 0.012, lampZ], shell);
  add(
    'glow',
    box(w * 0.84, 0.006, 0.003),
    [0, deck + 0.013, lampZ + 0.0385],
    [0.9, 0.95, 0.92],
  );
  for (let i = 0; i < 14; i++)
    add(
      'trim',
      box(0.022, 0.005, 0.05),
      [-w * 0.39 + (i * w * 0.78) / 13, deck + 0.0245, lampZ],
      lid,
    );
  const lidD = lampZ - 0.043 + rear;
  add(
    'trim',
    box(w * 0.9, 0.008, lidD),
    [0, deck + 0.004, -rear + lidD / 2],
    lid,
  );
  // Vents over the filter's corner, and the power lead leaving beside them.
  for (let i = 0; i < 9; i++)
    add(
      'trim',
      box(0.008, 0.002, lidD * 0.55),
      [w * 0.2 + i * 0.022, deck + 0.0085, -rear + lidD * 0.5],
      seam,
    );
  add(
    'trim',
    box(0.1, 0.0025, 0.022),
    [-w * 0.18, deck + 0.0085, -rear + 0.018],
    seam,
  );
  const px = w * 0.42,
    back = -d / 2;
  add(
    'trim',
    turned(0.009, 0.011, 0.016, 10),
    [px, foot + 0.014, back - 0.006],
    seam,
    [Math.PI / 2, 0, 0],
  );
  add(
    'trim',
    bentTube(
      [
        new THREE.Vector3(px, foot + 0.014, back - 0.01),
        new THREE.Vector3(px + 0.005, foot - 0.03, back - 0.024),
        new THREE.Vector3(px + 0.01, sy * 0.4, back - 0.02),
        new THREE.Vector3(px + 0.012, 0.004, back - 0.022),
      ],
      0.0035,
      20,
      5,
    ),
    [0, 0, 0],
    seam,
  );
}

/** The wall clock's case: a turned ring with a stepped bezel (its centre at the origin, facing +z). */
export function clockCase(radius: number): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(
    [
      [radius - 0.006, -0.002],
      [radius - 0.006, 0.008],
      [radius + 0.002, 0.018],
      [radius + 0.01, 0.018],
      [radius + 0.017, 0.008],
      [radius + 0.017, -0.028],
    ]
      // From the back forward to the dial, so its faces turn outward.
      .reverse()
      .map(([a, b]) => new THREE.Vector2(a, b)),
    40,
  );
  g.rotateX(Math.PI / 2);
  return g;
}
/** The second hand with its counterweight, and the cap that covers all three pivots. */
export function secondHand(length: number): THREE.BufferGeometry {
  const parts = [
    new THREE.BoxGeometry(0.003, length, 0.003).translate(
      0,
      length / 2 - 0.02,
      0,
    ),
    new THREE.BoxGeometry(0.009, 0.026, 0.003).translate(0, -0.03, 0),
    new THREE.CylinderGeometry(0.007, 0.008, 0.007, 14)
      .rotateX(Math.PI / 2)
      .translate(0, 0, 0.002),
  ];
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!g) throw Error('The clock hand could not be built');
  return g;
}
