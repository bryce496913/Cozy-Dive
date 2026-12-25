import * as THREE from 'three';
import type { SpeciesId } from '../FishSpecies';

/** A point in the fish's side view: x in body lengths (head +0.5), y in body depths. */
type Spot = readonly [x: number, y: number];
export interface Marking {
  /** Index into the species' palette, or `GILL` or `SHEEN`: the flank colour, darker or lighter. */
  readonly tone: number;
  /** A convex outline in the side view, on both flanks. */
  readonly outline: readonly Spot[];
  /** A small mark is laid just over the skin; a large region is cut into it. */
  readonly over?: boolean;
  /** Too fine for the distant model. */
  readonly near?: boolean;
}
/** Which palette tone each row of body facets takes, so shading runs cleanly from nose to tail. */
export interface Shading {
  readonly back: number;
  readonly flank: number;
  readonly belly: number;
  /** A stripe along the lateral line. */
  readonly line?: number;
}
export const GILL = -1;
export const SHEEN = -2;

/** A bar from (xs at the top) to (xs at the bottom), so it can lean or taper. */
const bar = (
  tone: number,
  [t0, t1]: Spot,
  [b0, b1]: Spot,
  top = 0.6,
  bottom = -0.6,
  near = false,
): Marking => ({
  tone,
  near,
  outline: [
    [t0, top],
    [t1, top],
    [b1, bottom],
    [b0, bottom],
  ],
});
const spot = (
  tone: number,
  x: number,
  y: number,
  rx: number,
  ry: number,
  sides = 6,
  turn = 0,
  near = false,
): Marking => ({
  tone,
  near,
  over: true,
  outline: Array.from({ length: sides }, (_, i): Spot => {
    const a = turn + (2 * Math.PI * i) / sides;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  }),
});
/** A thin line between two points, `w` wide along the body. */
const stroke = (tone: number, a: Spot, b: Spot, w: number): Marking => ({
  ...bar(tone, [a[0] - w, a[0] + w], [b[0] - w, b[0] + w], a[1], b[1], true),
  over: true,
});
/** The gill cover's edge, bent back at the lateral line. */
const GILLS: readonly Marking[] = [
  stroke(GILL, [0.274, 0.23], [0.25, 0], 0.006),
  stroke(GILL, [0.25, 0], [0.268, -0.24], 0.006),
];
/** A white band edged in black. Both are cut in: stacked layers would part as the body bends. */
const clownBand = (outline: readonly Spot[], middle: number): Marking[] => [
  {
    tone: 2,
    near: true,
    outline: outline.map(([x, y]) => [x + (x > middle ? 0.013 : -0.013), y]),
  },
  { tone: 3, outline },
];

/** What makes each species itself. Every outline is drawn over the ones before it. */
const MARKINGS: Partial<Record<SpeciesId, readonly Marking[]>> = {
  'blue-green-chromis': GILLS,
  'yellow-assessor': GILLS,
  garibaldi: GILLS,
  'glassy-sweeper': GILLS,
  'antarctic-silverfish': GILLS,
  'pajama-cardinalfish': [
    bar(4, [0.1, 0.6], [0.085, 0.6]),
    bar(2, [-0.035, 0.1], [-0.045, 0.085]),
    ...[
      [-0.09, 0.2],
      [-0.1, 0.0],
      [-0.085, -0.19],
      [-0.165, 0.15],
      [-0.175, -0.05],
      [-0.155, -0.24],
      [-0.235, 0.08],
      [-0.24, -0.1],
    ].map(([x, y]) => spot(3, x, y, 0.017, 0.033, 6, 0, true)),
  ],
  'royal-gramma': [...GILLS, bar(3, [-0.6, -0.08], [-0.6, 0.03])],
  'ocellaris-clownfish': [
    ...clownBand(
      [
        [0.22, 0.6],
        [0.305, 0.6],
        [0.35, -0.6],
        [0.27, -0.6],
      ],
      0.285,
    ),
    // The middle band swells forwards along the flank.
    ...clownBand(
      [
        [-0.055, 0.6],
        [0.005, 0.6],
        [0.055, 0],
        [0.005, -0.6],
        [-0.055, -0.6],
      ],
      -0.03,
    ),
    ...clownBand(
      [
        [-0.6, 0.6],
        [-0.27, 0.6],
        [-0.27, -0.6],
        [-0.6, -0.6],
      ],
      -0.4,
    ),
  ],
  // Two staggered rows of pale patches along an olive back.
  'kelp-bass': [
    ...GILLS,
    spot(3, 0.19, 0.27, 0.034, 0.085, 5, 0.4),
    spot(3, 0.09, 0.3, 0.036, 0.09, 5, 1.7),
    spot(3, -0.02, 0.29, 0.034, 0.085, 5, 0.9),
    spot(3, -0.12, 0.23, 0.03, 0.075, 5, 2.4),
    spot(3, 0.14, 0.08, 0.032, 0.07, 5, 2.2),
    spot(3, 0.03, 0.08, 0.034, 0.075, 5, 0.2),
    spot(3, -0.075, 0.06, 0.031, 0.07, 5, 1.3),
    spot(3, -0.18, 0.05, 0.027, 0.06, 5, 0.5),
  ],
  blacksmith: [
    ...GILLS,
    ...[
      [-0.09, 0.17],
      [-0.15, 0.09],
      [-0.2, 0.17],
      [-0.24, 0.04],
      [-0.12, 0.0],
    ].map(([x, y]) => spot(2, x, y, 0.012, 0.032, 5, x * 9, true)),
  ],
  // The black smudge at the root of the tail.
  senorita: [
    ...GILLS,
    {
      tone: 3,
      outline: [
        [-0.42, 0.6],
        [-0.27, 0.6],
        [-0.205, 0],
        [-0.27, -0.6],
        [-0.42, -0.6],
      ],
    },
  ],
  soldierfish: [bar(2, [0.25, 0.28], [0.24, 0.256], 0.4, -0.16)],
  // The palette: dark from the eye along the back to the tail, round a blue island.
  'blue-tang': [
    {
      tone: 2,
      outline: [
        [0.35, 0.13],
        [0.24, 0.31],
        [0.08, 0.415],
        [-0.14, 0.415],
        [-0.4, 0.2],
        [-0.4, -0.05],
        [-0.12, -0.15],
        [0.05, -0.12],
        [0.2, 0.01],
      ],
    },
    {
      tone: 0,
      over: true,
      outline: [
        [0.2, 0.17],
        [0.13, 0.25],
        [0.02, 0.27],
        [-0.1, 0.2],
        [-0.17, 0.08],
        [-0.08, 0.0],
        [0.05, -0.01],
        [0.16, 0.07],
      ],
    },
    {
      tone: 3,
      outline: [
        [-0.22, 0],
        [-0.36, 0.2],
        [-0.45, 0],
        [-0.36, -0.2],
      ],
    },
  ],
  'threadfin-butterflyfish': [
    bar(3, [-0.6, -0.02], [-0.6, -0.17]),
    ...[0, 1, 2, 3].map((i) =>
      stroke(2, [0.05 - 0.065 * i, 0.4], [0.2 - 0.065 * i, 0.02], 0.0045),
    ),
    ...[0, 1, 2].map((i) =>
      stroke(2, [0.18 - 0.07 * i, -0.03], [0.05 - 0.07 * i, -0.33], 0.0045),
    ),
    bar(2, [0.285, 0.375], [0.39, 0.475]),
  ],
  'moorish-idol': [
    bar(3, [-0.05, 0.05], [0.0, 0.11]),
    bar(2, [-0.22, -0.05], [-0.13, 0.0]),
    bar(2, [0.12, 0.32], [0.25, 0.45]),
    bar(2, [-0.45, -0.29], [-0.45, -0.29]),
    spot(3, 0.468, 0.0, 0.024, 0.07, 6),
  ],
  'longfin-bannerfish': [
    bar(2, [0.08, 0.23], [0.21, 0.35]),
    bar(2, [-0.13, 0.03], [-0.29, -0.1]),
    bar(3, [-0.45, -0.29], [-0.45, -0.29]),
    bar(2, [0.36, 0.405], [0.38, 0.415], 0.6, 0.0),
  ],
  // The gill spot and the dark scutes down to the tail.
  'bigeye-trevally': [
    ...GILLS,
    spot(2, 0.234, 0.13, 0.014, 0.038, 5),
    bar(2, [-0.36, -0.04], [-0.36, -0.1], 0.028, -0.028),
  ],
  // The scribbles that run back from the eye, a pale jaw and soft bars on the flank.
  'humphead-wrasse': [
    {
      tone: 3,
      outline: [
        [0.6, 0.0],
        [0.33, -0.04],
        [0.25, -0.6],
        [0.6, -0.6],
      ],
    },
    ...[0.13, 0.07, 0.01, -0.05, -0.11, -0.17, -0.23].map((x, i) =>
      stroke(SHEEN, [x, 0.21 - (i % 2) * 0.03], [x - 0.012, -0.2], 0.008),
    ),
    {
      tone: 2,
      near: true,
      over: true,
      outline: [
        [0.37, 0.135],
        [0.24, 0.215],
        [0.235, 0.19],
        [0.365, 0.105],
      ],
    },
    {
      tone: 2,
      near: true,
      over: true,
      outline: [
        [0.37, 0.09],
        [0.23, 0.085],
        [0.235, 0.06],
        [0.37, 0.07],
      ],
    },
  ],
  // The glowing organ beneath the eye.
  'flashlight-fish': [spot(3, 0.385, -0.06, 0.052, 0.062, 8)],
  // Slanting bars hang from the back like teeth.
  'great-barracuda': [
    ...GILLS,
    ...[0.17, 0.1, 0.03, -0.04, -0.11, -0.18, -0.25].map((x) =>
      bar(2, [x - 0.03, x + 0.006], [x + 0.004, x + 0.014], 0.4, -0.08),
    ),
  ],
  // Dark wedges, broad on the back and narrow below.
  'blackfin-icefish': [
    [0.17, 0.05, 0.02],
    [0.04, 0.045, 0.012],
    [-0.08, 0.04, 0.016],
    [-0.19, 0.03, 0.01],
  ].map(([x, top, low]) =>
    bar(2, [x - top, x + top], [x - low + 0.02, x + low + 0.02], 0.45, -0.28),
  ),
  'bald-notothen': [
    ...GILLS,
    spot(2, 0.17, 0.13, 0.036, 0.15, 5, 0.3),
    spot(2, 0.07, 0.17, 0.034, 0.16, 5, 1.5),
    spot(2, -0.04, 0.15, 0.036, 0.15, 5, 0.8),
    spot(2, -0.14, 0.13, 0.03, 0.13, 5, 2.2),
    spot(2, 0.12, -0.14, 0.026, 0.09, 5, 1.1),
    spot(2, 0.01, -0.13, 0.028, 0.1, 5, 2.6),
    spot(2, -0.1, -0.12, 0.024, 0.085, 5, 0.2),
  ],
  // Broad clouds rather than bars.
  'antarctic-toothfish': [
    ...GILLS,
    spot(2, 0.13, 0.13, 0.07, 0.17, 7, 0.4),
    spot(2, -0.05, 0.14, 0.075, 0.16, 7, 1.2),
    spot(2, -0.21, 0.1, 0.05, 0.12, 6, 0.7),
    spot(3, 0.04, -0.1, 0.055, 0.08, 6, 0.2),
    spot(3, -0.12, -0.1, 0.045, 0.07, 6, 1.0),
  ],
  // Rows of round black spots on a grey flank.
  'giant-sea-bass': [
    ...GILLS,
    ...[
      [0.19, 0.14, 1],
      [0.09, 0.15, 1.1],
      [-0.02, 0.15, 1.1],
      [-0.125, 0.13, 1],
      [-0.215, 0.09, 0.8],
      [0.14, -0.03, 1.05],
      [0.035, -0.02, 1.15],
      [-0.075, -0.02, 1.05],
      [-0.17, -0.03, 0.85],
      [0.085, -0.2, 0.95],
      [-0.025, -0.19, 0.95],
      [-0.12, -0.17, 0.8],
    ].map(([x, y, k]) => spot(2, x, y, 0.027 * k, 0.06 * k, 7, x * 7)),
  ],
  // Broken, leaning mottles with pale flecks between them.
  'queensland-grouper': [
    ...GILLS,
    {
      tone: 2,
      outline: [
        [0.12, 0.4],
        [0.22, 0.4],
        [0.2, 0.12],
        [0.15, 0.02],
      ],
    },
    {
      tone: 2,
      outline: [
        [-0.03, 0.4],
        [0.07, 0.4],
        [0.1, 0.05],
        [0.06, -0.08],
        [0.0, 0.1],
      ],
    },
    {
      tone: 2,
      outline: [
        [-0.17, 0.4],
        [-0.08, 0.4],
        [-0.05, 0.12],
        [-0.1, -0.02],
        [-0.16, 0.12],
      ],
    },
    {
      tone: 2,
      outline: [
        [-0.31, 0.3],
        [-0.21, 0.3],
        [-0.2, 0.0],
        [-0.25, -0.06],
      ],
    },
    spot(2, 0.17, -0.18, 0.035, 0.07, 6, 0.5),
    spot(2, -0.03, -0.2, 0.04, 0.07, 6, 1.4),
    ...[
      [0.17, 0.27],
      [0.035, 0.22],
      [0.125, -0.06],
      [-0.115, 0.21],
      [-0.055, -0.07],
      [0.06, -0.2],
      [-0.15, -0.1],
    ].map(([x, y]) => spot(1, x, y, 0.011, 0.024, 5, x * 11, true)),
  ],
  // Black head and tail either side of the red, and a white chin.
  'california-sheephead': [
    bar(2, [0.235, 0.6], [0.31, 0.6]),
    bar(2, [-0.6, -0.17], [-0.6, -0.25]),
    {
      tone: 3,
      outline: [
        [0.6, -0.08],
        [0.4, -0.13],
        [0.335, -0.28],
        [0.33, -0.6],
        [0.6, -0.6],
      ],
    },
  ],
};
export const fishMarkings = (id: SpeciesId): readonly Marking[] =>
  MARKINGS[id] ?? [];

type Corner = readonly [number, number, number];
interface Piece {
  readonly corners: readonly Corner[];
  readonly tone: number;
}
const side = (p: Corner, a: Spot, b: Spot, depth: number): number =>
  (b[0] - a[0]) * (p[1] / depth - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

/** Split a flat piece along one edge of an outline: what lies inside it, and what lies out. */
function split(
  corners: readonly Corner[],
  a: Spot,
  b: Spot,
  depth: number,
): [Corner[], Corner[]] {
  const inner: Corner[] = [],
    outer: Corner[] = [];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length],
      s = side(p, a, b, depth),
      t = side(q, a, b, depth);
    if (s >= 0) inner.push(p);
    if (s <= 0) outer.push(p);
    if (s * t < 0) {
      // Measured from the same end whichever facet asks, so neighbours meet exactly.
      const forward = p[0] < q[0] || (p[0] === q[0] && p[2] <= q[2]),
        [from, to, f] = forward ? [p, q, s / (s - t)] : [q, p, t / (t - s)],
        cut: Corner = [
          from[0] + (to[0] - from[0]) * f,
          from[1] + (to[1] - from[1]) * f,
          from[2] + (to[2] - from[2]) * f,
        ];
      inner.push(cut);
      outer.push(cut);
    }
  });
  return [inner, outer];
}
function area(c: readonly Corner[]): number {
  let x = 0,
    y = 0,
    z = 0;
  for (let i = 1; i < c.length - 1; i++) {
    const [a, b, d] = [c[0], c[i], c[i + 1]],
      u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    x += u[1] * v[2] - u[2] * v[1];
    y += u[2] * v[0] - u[0] * v[2];
    z += u[0] * v[1] - u[1] * v[0];
  }
  return Math.hypot(x, y, z) / 2;
}
/** Pieces smaller than this (in body lengths squared) are left out: they cannot be seen. */
const SLIVER = 4e-7;
/** How far a small mark stands off the skin: about a millimetre on a half-metre fish. */
const LIFT = 1.016;

/** Part a flat piece along an outline: `inner` is null where the outline misses it. */
function divide(
  corners: readonly Corner[],
  outline: readonly Spot[],
  depth: number,
): { inner: readonly Corner[] | null; rest: Corner[][] } {
  // Outlines may be written either way round.
  const turn = outline.reduce((sum, [x, y], i) => {
      const [u, v] = outline[(i + 1) % outline.length];
      return sum + x * v - u * y;
    }, 0),
    edges = turn > 0 ? outline : [...outline].reverse(),
    rest: Corner[][] = [];
  let inner = corners;
  for (let i = 0; i < edges.length && inner.length > 2; i++) {
    const [within, out] = split(
      inner,
      edges[i],
      edges[(i + 1) % edges.length],
      depth,
    );
    inner = within;
    if (out.length > 2) rest.push(out);
  }
  return {
    inner: inner.length > 2 && area(inner) >= SLIVER ? inner : null,
    rest,
  };
}

/** Join each pair of triangles that makes one panel of the body, so a cut crosses it once. */
function panels(facets: readonly Piece[]): Piece[] {
  const out: Piece[] = [],
    same = (a: Corner, b: Corner) =>
      a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  for (let i = 0; i < facets.length; i++) {
    const { corners: one, tone } = facets[i],
      two = facets[i + 1]?.tone === tone ? facets[i + 1].corners : [],
      extra = two.filter((q) => !one.some((p) => same(p, q))),
      // The edge they share is the one whose far corner the second triangle lacks.
      apex = one.findIndex((p) => !two.some((q) => same(p, q)));
    if (extra.length === 1 && apex >= 0) {
      // Starting on the shared edge keeps the panel's own fold.
      const a = one[(apex + 1) % 3],
        b = one[(apex + 2) % 3];
      out.push({ corners: [b, one[apex], a, extra[0]], tone });
      i++;
    } else out.push(facets[i]);
  }
  return out;
}

/**
 * Colour a surface by facet, then add each marking along its own outline. Every mark follows
 * the facets, so the shape does not change and it bends with the body when it swims.
 */
export function drawMarkings(
  source: THREE.BufferGeometry,
  palette: readonly string[],
  depth: number,
  tone: (triangle: number) => number,
  markings: readonly Marking[],
  /** The surface is rings of four-cornered panels, as a body is and a fin is not. */
  panelled = false,
): THREE.BufferGeometry {
  const p = source.getAttribute('position'),
    index = source.index;
  const at = (i: number): Corner => {
    const k = index ? index.getX(i) : i;
    return [p.getX(k), p.getY(k), p.getZ(k)];
  };
  const facets: Piece[] = [];
  for (let i = 0; i < (index?.count ?? p.count); i += 3)
    facets.push({ corners: [at(i), at(i + 1), at(i + 2)], tone: tone(i / 3) });
  let pieces = panelled ? panels(facets) : facets;
  const over: Piece[] = [];
  for (const { outline, tone: mark, over: laid } of markings) {
    if (laid) {
      for (const { corners } of facets) {
        const { inner } = divide(corners, outline, depth);
        // Raised about the centre line, so a mark that crosses a ridge stays in one piece.
        if (inner)
          over.push({
            corners: inner.map(([x, y, z]) => [x, y * LIFT, z * LIFT]),
            tone: mark,
          });
      }
      continue;
    }
    pieces = pieces.flatMap((piece) => {
      if (piece.tone === mark) return [piece];
      const { inner, rest } = divide(piece.corners, outline, depth);
      return inner
        ? [
            { corners: inner, tone: mark },
            ...rest.map((corners) => ({ corners, tone: piece.tone })),
          ]
        : [piece];
    });
  }
  const colors = palette.map((c) => new THREE.Color(c)),
    gill = colors[0].clone().multiplyScalar(0.62),
    sheen = colors[0].clone().lerp(new THREE.Color('#ffffff'), 0.16),
    position: number[] = [],
    color: number[] = [];
  for (const { corners, tone: t } of [...pieces, ...over]) {
    const c = t === GILL ? gill : t === SHEEN ? sheen : colors[t];
    for (let i = 1; i < corners.length - 1; i++) {
      const triangle = [corners[0], corners[i], corners[i + 1]];
      if (area(triangle) < SLIVER / 4) continue;
      for (const q of triangle) {
        position.push(...q);
        color.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  source.dispose();
  return g;
}
