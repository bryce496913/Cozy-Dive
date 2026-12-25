import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothed } from './organicGeometry';

/**
 * Model and performance pass: small props drawn many times whose authored shapes were the weakest
 * in their scenes, rebuilt facet by facet: the sea star (blunt slabs), the krill (loose eyes, stick
 * legs), the glass sponge (a creased can), the Antarctic soft coral (a bunch of maces), the cave's
 * hanging formations and stalagmites (a layered plate over ball-tipped drips, at thousands of
 * triangles each) and the kelp forest's cobbles and anemone columns. Each stands in the frame, size
 * and colours of the shape it replaces, and is caller-owned: unindexed, position, normal, color.
 */
type RGB = readonly [number, number, number];
type Point = readonly [number, number, number];
/** A point's place round a ring (radians) and along a loft (0..1), for its colour. */
type Paint = (u: number, a: number) => RGB;

/** Collects flat facets, each one clean colour. */
class Facets {
  private readonly position: number[] = [];
  private readonly color: number[] = [];
  tri(a: Point, b: Point, c: Point, rgb: RGB): this {
    this.position.push(...a, ...b, ...c);
    this.color.push(...rgb, ...rgb, ...rgb);
    return this;
  }
  /** Corners in order round the face, seen from outside anticlockwise. */
  quad(a: Point, b: Point, c: Point, d: Point, rgb: RGB): this {
    return this.tri(a, b, c, rgb).tri(a, c, d, rgb);
  }
  /**
   * A skin over rings of the same number of points (each anticlockwise seen from the end the loft
   * runs to), closed by a fan at either end where a cap point is given.
   */
  loft(
    rings: readonly (readonly Point[])[],
    paint: Paint,
    caps: { readonly start?: Point; readonly end?: Point } = {},
  ): this {
    const last = rings.length - 1;
    for (let i = 0; i < last; i++)
      rings[i].forEach((_, j) => {
        const k = (j + 1) % rings[i].length,
          a = ((j + 0.5) / rings[i].length) * Math.PI * 2;
        this.quad(
          rings[i][j],
          rings[i][k],
          rings[i + 1][k],
          rings[i + 1][j],
          paint((i + 0.5) / last, a),
        );
      });
    for (const [cap, ring, end] of [
      [caps.start, rings[0], false],
      [caps.end, rings[last], true],
    ] as const)
      if (cap)
        ring.forEach((_, j) => {
          const k = (j + 1) % ring.length,
            rgb = paint(end ? 1 : 0, ((j + 0.5) / ring.length) * Math.PI * 2);
          if (end) this.tri(ring[j], ring[k], cap, rgb);
          else this.tri(ring[k], ring[j], cap, rgb);
        });
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(this.position, 3),
    );
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.computeVertexNormals();
    return g;
  }
}

const TAU = Math.PI * 2,
  tone = (c: RGB, k: number): RGB => [
    Math.min(1, c[0] * k),
    Math.min(1, c[1] * k),
    Math.min(1, c[2] * k),
  ],
  random = (seed: number) => {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };
/** Fit into an exact box, so seats, spacing and scales stay those of the shape replaced. */
function fit(
  g: THREE.BufferGeometry,
  lo: Point,
  hi: Point,
): THREE.BufferGeometry {
  g.computeBoundingBox();
  const b = g.boundingBox!,
    p = g.getAttribute('position'),
    from = [b.min.toArray(), b.max.toArray()];
  for (let i = 0; i < p.count; i++)
    for (let k = 0; k < 3; k++)
      p.setComponent(
        i,
        k,
        lo[k] +
          ((p.getComponent(i, k) - from[0][k]) / (from[1][k] - from[0][k])) *
            (hi[k] - lo[k]),
      );
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * A sea star lying on y 0, about 0.22 m across: a low domed disc and five arms that swell a little
 * before tapering to a rounded, faintly lifted tip, each roofed by a pale keel of plates between
 * two flanks, with a darker margin where it grips the rock.
 */
export function craftedSeaStar(): THREE.BufferGeometry {
  const keel: RGB = [0.8, 0.255, 0.075],
    flank: RGB = [0.776, 0.17, 0.045],
    margin: RGB = [0.56, 0.078, 0.028],
    f = new Facets(),
    at = (angle: number, r: number, side: number, y: number): Point => [
      Math.cos(angle) * r - Math.sin(angle) * side,
      y,
      Math.sin(angle) * r + Math.cos(angle) * side,
    ];
  // Along an arm: how far out, half its width at the ground and at the shoulder, their heights.
  const spans = [
      [0.4, 0.2, 0.155, 0.13, 0.225, 0.05],
      [0.58, 0.155, 0.12, 0.115, 0.19, 0.045],
      [0.78, 0.112, 0.085, 0.095, 0.15, 0.045],
      [0.94, 0.06, 0.044, 0.075, 0.108, 0.05],
    ] as const,
    centre: Point = [0, 0.27, 0];
  const section = (arm: number, s: (typeof spans)[number]): Point[] => {
    // The arms bend a little, each its own way.
    const angle =
      arm * (TAU / 5) + 0.3 + 0.09 * Math.sin(arm * 2.3) * s[0] * s[0];
    return [
      at(angle, s[0], -s[1], 0),
      at(angle, s[0], -s[2], s[3]),
      at(angle, s[0], 0, s[4]),
      at(angle, s[0], s[2], s[3]),
      at(angle, s[0], s[1], 0),
    ];
  };
  for (let arm = 0; arm < 5; arm++) {
    const rows = spans.map((s) => section(arm, s)),
      next = section((arm + 1) % 5, spans[0]),
      angle = arm * (TAU / 5) + 0.3 + 0.09 * Math.sin(arm * 2.3),
      tip = at(angle, 1.02, 0, 0.055);
    for (let i = 0; i + 1 < rows.length; i++)
      for (let j = 0; j < 4; j++)
        f.quad(
          rows[i][j],
          rows[i][j + 1],
          rows[i + 1][j + 1],
          rows[i + 1][j],
          j === 0 || j === 3
            ? margin
            : tone(i % 2 ? flank : keel, (arm + i) % 2 ? 1.05 : 0.97),
        );
    const end = rows[rows.length - 1];
    for (let j = 0; j < 4; j++)
      f.tri(end[j], end[j + 1], tip, j === 0 || j === 3 ? margin : keel);
    // The disc: plates from the middle down to each arm's root and the valley beside it.
    const root = rows[0],
      valley = angle + TAU / 10,
      low = at(valley, 0.3, 0, 0),
      high = at(valley, 0.24, 0, 0.17);
    f.tri(centre, root[2], root[1], keel).tri(centre, root[3], root[2], keel);
    f.tri(centre, high, root[3], flank).tri(centre, next[1], high, flank);
    f.quad(root[3], high, low, root[4], margin);
    f.quad(high, next[1], next[0], low, margin);
  }
  return fit(f.build(), [-0.101, 0, -0.096], [0.1133, 0.0472, 0.1079]);
}

/**
 * A krill (and mysid) facing +z, about 8 cm long as drawn: an arched body of a deep carapace and
 * four overlapping tail segments, paler beneath, a spread tail fan, black eyes seated in the head's
 * sides, two pairs of feelers and a fringe of swimming legs.
 */
export function craftedKrill(): THREE.BufferGeometry {
  const shell: RGB = [0.871, 0.195, 0.102],
    belly: RGB = [0.922, 0.533, 0.392],
    joint: RGB = [0.8, 0.155, 0.08],
    pale: RGB = [0.896, 0.445, 0.352],
    f = new Facets(),
    // Back to front: z, height of the middle, half width, half height.
    spine = [
      [-0.78, 0.02, 0.05, 0.05],
      [-0.6, 0.13, 0.085, 0.1],
      [-0.4, 0.2, 0.11, 0.135],
      [-0.18, 0.24, 0.13, 0.16],
      [0.06, 0.24, 0.15, 0.185],
      [0.34, 0.2, 0.15, 0.18],
      [0.62, 0.13, 0.095, 0.115],
    ] as const,
    sides = 6,
    rings = spine.map(([z, y, w, h]) =>
      Array.from({ length: sides }, (_, j): Point => {
        const a = (j / sides) * TAU + TAU / 12;
        return [Math.cos(a) * w, y + Math.sin(a) * h, z];
      }),
    );
  f.loft(
    rings,
    (u, a) => {
      const under = Math.sin(a) < -0.6,
        i = Math.floor(u * (spine.length - 1));
      return under ? belly : tone(i % 2 && i < 4 ? joint : shell, 1);
    },
    { start: [0, 0, -0.84], end: [0, 0.15, 0.8] },
  );
  // The tail fan: a middle blade and two either side, seen from above and below.
  for (const [x, z, w] of [
    [0, -1.12, 0.07],
    [0.15, -1.06, 0.08],
    [-0.15, -1.06, 0.08],
  ]) {
    const root: Point = [x * 0.15, 0.015, -0.76],
      l: Point = [x - w, 0.03, z],
      r: Point = [x + w, 0.03, z];
    f.tri(root, r, l, pale).tri(root, l, r, pale);
  }
  for (const s of [-1, 1]) {
    // An eye: a black bead half sunk in the side of the head.
    const e: Point = [s * 0.085, 0.215, 0.62],
      r = 0.062,
      ring: Point[] = [0, 1, 2, 3].map((k) => [
        e[0] + s * r * 0.35,
        e[1] + Math.sin((k / 4) * TAU) * r,
        e[2] + Math.cos((k / 4) * TAU) * r * s,
      ]);
    ring.forEach((q, k) =>
      f.tri(
        q,
        ring[(k + 1) % 4],
        [e[0] + s * r * 1.15, e[1], e[2]],
        [0.007, 0.005, 0.005],
      ),
    );
    // Feelers sweep forward and out; both faces, a hair wide.
    for (const [ox, oy, oz] of [
      [0.2, 0.2, 1.32],
      [0.11, 0.33, 1.14],
    ]) {
      const a: Point = [s * 0.03, 0.17, 0.74],
        b: Point = [s * 0.055, 0.14, 0.74],
        t: Point = [s * ox, oy, oz];
      f.tri(a, b, t, pale).tri(b, a, t, pale);
    }
    // Legs: a fringe of leaning blades, the first five under the carapace, the rest the paddles.
    for (let k = 0; k < 8; k++) {
      const z = 0.44 - k * 0.135,
        y = 0.09 - 0.012 * Math.abs(k - 3) - (k > 5 ? 0.02 : 0),
        a: Point = [s * 0.055, y, z + 0.035],
        b: Point = [s * 0.055, y, z - 0.035],
        t: Point = [
          s * 0.085,
          y - (k < 5 ? 0.2 : 0.14),
          z - (k < 5 ? 0.02 : 0.07),
        ];
      f.tri(a, b, t, pale).tri(b, a, t, pale);
    }
  }
  return fit(f.build(), [-0.0065, -0.0076, -0.0354], [0.0064, 0.0051, 0.0421]);
}

/**
 * A glass sponge (unit height, before `fit`): a vase swelling from a narrow foot and opening to a
 * rolled, uneven rim round a dark atrium, its wall in broad ribs, silted toward the foot.
 */
export function craftedGlassSponge(): THREE.BufferGeometry {
  const sides = 10,
    f = new Facets(),
    ring = (y: number, r: number, wave = 0): Point[] =>
      Array.from({ length: sides }, (_, j) => {
        // Ribs: every other corner stands proud; the vase leans a little as it rises.
        const a = (j / sides) * TAU,
          k =
            r *
            (1 + (j % 2 ? 0.055 : -0.035)) *
            (1 + 0.05 * Math.sin(a * 2 + y * 3));
        return [
          Math.cos(a) * k + 0.05 * y * y,
          y + wave * (Math.sin(a * 2 + 0.6) + 0.5 * Math.sin(a * 3 + 2)),
          0.02 * y - Math.sin(a) * k,
        ];
      }),
    wall = [
      ring(-0.04, 0.3),
      ring(0.07, 0.235),
      ring(0.34, 0.33),
      ring(0.66, 0.4),
      ring(0.95, 0.375, 0.02),
    ],
    lip = ring(1.03, 0.4, 0.028),
    rim = ring(1.02, 0.31, 0.028),
    inner = [rim, ring(0.72, 0.29), ring(0.3, 0.2)];
  f.loft(wall, (u, a) => {
    const rib = Math.round((a / TAU) * sides - 0.5) % 2 ? 0.045 : -0.045,
      k = u < 0.25 ? 0.5 : 0.625 + 0.13 * u + rib;
    return [k, k, k];
  });
  f.loft([wall[wall.length - 1], lip], () => [0.86, 0.86, 0.86]);
  f.loft([lip, rim], () => [0.9, 0.9, 0.9]);
  f.loft(
    inner,
    (u) => {
      const k = u < 0.5 ? 0.24 : 0.09;
      return [k, k, k];
    },
    { end: [0.02, 0.24, 0.01] },
  );
  return fit(f.build(), [-0.4365, -0.04, -0.4165], [0.4735, 1.088, 0.4295]);
}

/** A faceted bead: a five-sided double cone with a belt, 20 triangles. */
function bead(
  f: Facets,
  c: Point,
  r: number,
  up: THREE.Vector3,
  rgb: (k: number) => RGB,
): void {
  const n = up.clone().normalize(),
    u = new THREE.Vector3(0, 1, 0).cross(n).addScalar(1e-4).normalize(),
    w = n.clone().cross(u).normalize(),
    at = (h: number, q: number, k: number, turn: number): Point => {
      const a = (k / 5) * TAU + turn;
      return [
        c[0] + n.x * h + (u.x * Math.cos(a) + w.x * Math.sin(a)) * q,
        c[1] + n.y * h + (u.y * Math.cos(a) + w.y * Math.sin(a)) * q,
        c[2] + n.z * h + (u.z * Math.cos(a) + w.z * Math.sin(a)) * q,
      ];
    },
    lower = [0, 1, 2, 3, 4].map((k) => at(-r * 0.4, r * 0.92, k, 0)),
    upper = [0, 1, 2, 3, 4].map((k) => at(r * 0.42, r * 0.86, k, TAU / 10)),
    top = at(r * 0.95, 0, 0, 0),
    foot = at(-r * 0.8, 0, 0, 0);
  for (let k = 0; k < 5; k++) {
    const j = (k + 1) % 5;
    f.tri(lower[k], lower[j], upper[k], rgb(0.45));
    f.tri(lower[j], upper[j], upper[k], rgb(0.6));
    f.tri(upper[k], upper[j], top, rgb(1));
    f.tri(lower[j], lower[k], foot, rgb(0.2));
  }
}

/**
 * An Antarctic soft coral (unit height, before `fit`): a stout ridged trunk flaring where it grips
 * the seabed, dividing into short branches that each carry a head of clustered polyps. Its white,
 * pink and orange are tinted per colony; the vertices only shade it.
 */
export function craftedSoftCoral(): THREE.BufferGeometry {
  const f = new Facets(),
    rand = random(46211),
    grey = (k: number): RGB => [k, k, k],
    tube = (
      from: THREE.Vector3,
      to: THREE.Vector3,
      r0: number,
      r1: number,
      sides: number,
      shade: number,
    ) => {
      const d = to.clone().sub(from).normalize(),
        u = new THREE.Vector3(0.3, 0, 1).cross(d).normalize(),
        w = d.clone().cross(u).normalize(),
        ring = (t: number, r: number): Point[] =>
          Array.from({ length: sides }, (_, j) => {
            const a = (j / sides) * TAU,
              k = r * (j % 2 ? 1.08 : 0.94);
            return [
              from.x +
                (to.x - from.x) * t +
                (u.x * Math.cos(a) + w.x * Math.sin(a)) * k,
              from.y +
                (to.y - from.y) * t +
                (u.y * Math.cos(a) + w.y * Math.sin(a)) * k,
              from.z +
                (to.z - from.z) * t +
                (u.z * Math.cos(a) + w.z * Math.sin(a)) * k,
            ];
          });
      f.loft([ring(0, r0), ring(1, r1)], (_, a) =>
        grey(shade * (1 + 0.07 * Math.sin(a * 3))),
      );
    },
    v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  tube(v(0, 0, 0), v(0.005, 0.08, 0), 0.135, 0.088, 8, 0.7);
  tube(v(0.005, 0.08, 0), v(0, 0.26, 0.005), 0.088, 0.078, 8, 0.77);
  const heads = 7;
  for (let i = 0; i < heads; i++) {
    // One upright leader, the rest leaning out round it at different heights.
    const a = (i / (heads - 1)) * TAU + 0.4 * rand(),
      lean = i ? 0.5 + 0.35 * rand() : 0.06,
      long = i ? 0.24 + 0.16 * rand() : 0.4,
      from = v(0, i ? 0.15 + 0.1 * rand() : 0.24, 0),
      dir = v(
        Math.sin(lean) * Math.cos(a),
        Math.cos(lean),
        Math.sin(lean) * Math.sin(a),
      ),
      bend = from.clone().addScaledVector(dir, long * 0.55),
      to = bend.clone().addScaledVector(
        dir
          .clone()
          .add(v(0, 0.45, 0))
          .normalize(),
        long * 0.45,
      );
    tube(from, bend, 0.05, 0.04, 5, 0.8);
    tube(bend, to, 0.04, 0.05, 5, 0.86);
    const r = 0.066 + 0.014 * rand(),
      polyp = (k: number): RGB => grey(0.8 + 0.18 * k);
    bead(f, to.toArray(), r, dir, polyp);
    for (let k = 0; k < 4; k++) {
      const b = (k / 4) * TAU + i,
        out = v(Math.cos(b), 0.42, Math.sin(b)).normalize();
      bead(
        f,
        to
          .clone()
          .addScaledVector(out, r * 0.78)
          .toArray(),
        r * (0.56 + 0.12 * rand()),
        out,
        polyp,
      );
    }
  }
  return fit(f.build(), [-0.2102, 0, -0.2374], [0.2102, 0.8904, 0.2374]);
}

/** Limestone, as the formations' material tints it: warm grey, ochre stain, wet pale calcite. */
const LIMESTONE: RGB = [0.8, 0.79, 0.76],
  OCHRE: RGB = [0.74, 0.6, 0.42],
  CALCITE: RGB = [0.96, 0.95, 0.92];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** Softly rounded limestone: rings [height, radius], lobed and stained, welded then creased. */
function flowstone(
  x: number,
  z: number,
  profile: readonly (readonly [number, number])[],
  sides: number,
  seed: number,
  lean: readonly [number, number] = [0, 0],
): THREE.BufferGeometry {
  const rand = random(seed),
    lobe = rand() * TAU,
    down = profile[profile.length - 1][0] < profile[0][0],
    position: number[] = [],
    color: number[] = [],
    index: number[] = [],
    span = Math.abs(profile[profile.length - 1][0] - profile[0][0]);
  profile.forEach(([y, r], i) => {
    const t = Math.abs(y - profile[0][0]) / span,
      stain = 0.55 * Math.max(0, Math.sin(seed * 1.7 + i * 2.1)),
      wet = t ** 2;
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU,
        // Flutes run down the form; no two sides stand out alike.
        k =
          r *
          (1 +
            0.1 * Math.sin(a * 2 + lobe) +
            0.09 * Math.sin(a * 3 + lobe * 2 + t * 1.5)),
        groove = 0.92 + 0.08 * Math.sin(a * 3 + lobe * 2 + t * 1.5),
        c = tone(
          mix(mix(LIMESTONE, OCHRE, stain * (1 - wet)), CALCITE, wet),
          groove,
        );
      position.push(
        x + Math.cos(a) * k + lean[0] * t,
        y,
        z + Math.sin(a) * k + lean[1] * t,
      );
      color.push(...c);
    }
  });
  const rings = profile.length;
  for (let i = 0; i + 1 < rings; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides),
        c = a + sides,
        d = b + sides;
      if (down) index.push(a, b, d, a, d, c);
      else index.push(a, d, b, a, c, d);
    }
  // Closed at the free end; the other is inside the rock.
  const [y, r] = profile[rings - 1],
    tip = rings * sides;
  position.push(x + lean[0], y + (down ? -1 : 1) * r * 1.1, z + lean[1]);
  color.push(...CALCITE);
  for (let j = 0; j < sides; j++) {
    const a = (rings - 1) * sides + j,
      b = (rings - 1) * sides + ((j + 1) % sides);
    if (down) index.push(a, b, tip);
    else index.push(b, a, tip);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed(),
    tones = flat.getAttribute('color');
  g.dispose();
  const out = smoothed(flat);
  out.setAttribute('color', tones);
  return out;
}
function together(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!g) throw Error('A formation could not be built');
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
/** A stalactite from the roof (y 0.04) down to `-long`, flaring where it grows out of the rock. */
const stalactite = (
  x: number,
  z: number,
  r: number,
  long: number,
  seed: number,
  sides: number,
  flare = 2.2,
): THREE.BufferGeometry => {
  const wave = 0.06 * Math.sin(seed * 3.1),
    lean: [number, number] = [
      0.05 * Math.sin(seed * 1.3) * long,
      0.05 * Math.cos(seed * 2.2) * long,
    ];
  return flowstone(
    x,
    z,
    [
      [0.04, r * flare],
      [-long * 0.12, r * (1.32 + wave)],
      [-long * 0.34, r * (1.02 - wave)],
      [-long * 0.42, r * (1.06 + wave)],
      [-long * 0.68, r * (0.6 - wave)],
      [-long * 0.97, r * 0.17],
    ],
    sides,
    seed,
    lean,
  );
};
/** A soda straw: a thin, straight tube of new calcite. */
const straw = (x: number, z: number, long: number, seed: number) =>
  flowstone(
    x,
    z,
    [
      [0.02, 0.03],
      [-long, 0.016],
    ],
    4,
    seed,
  );

/**
 * A cluster hanging from the roof (its top at y 0.04, its longest tip near y -1.07), one of three:
 * a slender group, one great stalactite with its neighbours grown into it, and a row fused into a
 * curtain. The roots flare and run together where they leave the rock, so nothing hangs from a
 * plate.
 */
export function craftedHanging(kind = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  if (kind === 0) {
    parts.push(
      stalactite(0.02, -0.03, 0.135, 1.04, 11, 8, 2.6),
      stalactite(-0.24, 0.12, 0.09, 0.62, 12, 7, 2.6),
      stalactite(0.22, 0.2, 0.075, 0.44, 13, 6, 2.8),
      stalactite(0.24, -0.24, 0.06, 0.32, 14, 6, 2.8),
      straw(-0.1, -0.3, 0.5, 15),
      straw(-0.36, -0.12, 0.34, 16),
    );
  } else if (kind === 1) {
    parts.push(
      stalactite(0, 0, 0.2, 1.03, 21, 9, 2.2),
      stalactite(0.2, 0.13, 0.12, 0.7, 22, 7, 2.3),
      stalactite(-0.21, -0.12, 0.105, 0.55, 23, 7, 2.5),
      stalactite(-0.1, 0.29, 0.07, 0.36, 24, 6, 2.8),
      stalactite(0.17, -0.31, 0.06, 0.26, 25, 6, 2.8),
      straw(0.38, -0.08, 0.42, 26),
      straw(-0.36, 0.16, 0.3, 27),
    );
  } else {
    // The curtain: a rippled sheet of flowstone with drips along its hem.
    const n = 9,
      rows = 3,
      sheet = new Facets(),
      at = (i: number, j: number, side: number): Point => {
        const u = i / n,
          t = j / rows,
          x = (u - 0.5) * 0.98,
          hem = -0.46 - 0.2 * Math.sin(u * 3.1 + 0.4) - 0.07 * Math.sin(u * 17);
        return [
          x,
          0.04 + (hem - 0.04) * t,
          0.12 * Math.sin(u * 8.4) * (0.35 + 0.65 * t) +
            side * (0.13 * (1 - t) ** 2 + 0.02),
        ];
      },
      shade = (i: number, j: number): RGB =>
        tone(
          mix(
            mix(LIMESTONE, OCHRE, i % 3 === 1 ? 0.6 : 0.1),
            CALCITE,
            j / rows,
          ),
          0.94 + 0.06 * Math.sin(i * 1.9),
        );
    for (let i = 0; i < n; i++)
      for (let j = 0; j < rows; j++) {
        sheet.quad(
          at(i, j, 1),
          at(i, j + 1, 1),
          at(i + 1, j + 1, 1),
          at(i + 1, j, 1),
          shade(i, j),
        );
        sheet.quad(
          at(i + 1, j, -1),
          at(i + 1, j + 1, -1),
          at(i, j + 1, -1),
          at(i, j, -1),
          shade(i, j),
        );
      }
    for (let i = 0; i < n; i++)
      sheet.quad(
        at(i, rows, 1),
        at(i, rows, -1),
        at(i + 1, rows, -1),
        at(i + 1, rows, 1),
        CALCITE,
      );
    for (const i of [0, n])
      for (let j = 0; j < rows; j++) {
        const q = [
          at(i, j, 1),
          at(i, j, -1),
          at(i, j + 1, -1),
          at(i, j + 1, 1),
        ] as const;
        if (i) sheet.quad(q[3], q[2], q[1], q[0], shade(i, j));
        else sheet.quad(q[0], q[1], q[2], q[3], shade(i, j));
      }
    const flat = sheet.build(),
      tones = flat.getAttribute('color'),
      curtain = smoothed(flat);
    curtain.setAttribute('color', tones);
    parts.push(
      curtain,
      stalactite(0.14, 0.05, 0.135, 1.04, 31, 8, 2.4),
      stalactite(-0.27, 0.03, 0.1, 0.76, 32, 7, 2.4),
      stalactite(0.36, -0.2, 0.06, 0.36, 33, 6, 2.6),
      straw(-0.08, -0.27, 0.3, 34),
    );
  }
  return together(parts);
}
/**
 * A stalagmite standing on y -0.04, about 1.07 m to its tip: a heaped foot of flowstone, terraces
 * stepping in as it rises, a rounded crown splashed pale by the drip above, and two lesser ones
 * grown into its side.
 */
export function craftedStalagmite(): THREE.BufferGeometry {
  const one = (
    x: number,
    z: number,
    r: number,
    tall: number,
    seed: number,
    sides: number,
  ) =>
    flowstone(
      x,
      z,
      [
        [-0.04, r * 1.3],
        [tall * 0.07, r * 1.02],
        [tall * (0.15 + 0.03 * Math.sin(seed)), r * 0.77],
        [tall * 0.36, r * 0.66],
        [tall * 0.43, r * 0.56],
        [tall * (0.68 + 0.03 * Math.cos(seed)), r * 0.44],
        [tall * 0.93, r * 0.26],
      ],
      sides,
      seed,
      [0.03 * Math.sin(seed), 0.03 * Math.cos(seed)],
    );
  return together([
    one(0, 0, 0.33, 1.05, 41, 10),
    one(0.27, 0.17, 0.2, 0.5, 42, 8),
    one(-0.24, 0.22, 0.17, 0.33, 43, 7),
  ]);
}

/** A sea-worn cobble in a 1 m box standing on y 0: rounded, a little flattened, no two sides alike. */
export function craftedCobble(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1),
    p = g.getAttribute('position'),
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k =
      1 +
      0.13 * Math.sin(v.x * 2.1 + 0.8) * Math.cos(v.z * 1.7 - 0.4) +
      0.09 * Math.sin(v.y * 2.7 + v.x * 1.3) -
      0.1 * Math.max(0, v.x * 0.5 + v.y * 0.62 + v.z * 0.6) ** 2;
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y * 0.92, v.z);
  }
  const out = smoothed(g),
    n = out.getAttribute('normal'),
    q = out.getAttribute('position'),
    c = new Float32Array(q.count * 3);
  for (let i = 0; i < q.count; i++) {
    const k =
      0.87 +
      0.09 * n.getY(i) +
      0.05 * Math.sin(q.getX(i) * 3.3 + q.getZ(i) * 2.1);
    c.set([k, k * 0.985, k * 0.965], i * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  out.computeBoundingBox();
  const b = out.boundingBox!,
    size = b.getSize(new THREE.Vector3());
  out.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  out.scale(1 / size.x, 1 / size.y, 1 / size.z);
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * A kelp-forest anemone's column (0.18 m across): a foot spread over the rock, a waist, a fluted
 * collar and a dished oral disc for the tentacles to stand round.
 */
export function craftedAnemoneColumn(
  lo: Point,
  hi: Point,
): THREE.BufferGeometry {
  const sides = 10,
    ring = (y: number, r: number, flute = 0): Point[] =>
      Array.from({ length: sides }, (_, j) => {
        const a = (j / sides) * TAU,
          k = r * (1 + (j % 2 ? flute : -flute));
        return [Math.cos(a) * k, y, -Math.sin(a) * k];
      }),
    body: RGB = [0.552, 0.521, 0.445],
    disc: RGB = [0.687, 0.658, 0.578],
    f = new Facets(),
    collar = ring(0.94, 0.9, 0.03);
  f.loft(
    [ring(0, 1), ring(0.16, 0.84, 0.03), ring(0.6, 0.76, 0.04), collar],
    (u, a) =>
      tone(body, 0.94 + 0.1 * u + 0.05 * Math.sin(a * 5) * (u > 0.3 ? 1 : 0)),
  );
  f.loft([collar, ring(1, 0.72)], () => tone(body, 1.12));
  f.loft([ring(1, 0.72), ring(0.9, 0.3)], () => disc, {
    end: [0, 0.8, 0],
  });
  return fit(f.build(), lo, hi);
}
