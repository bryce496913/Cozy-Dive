import {
  DISTANCE_STEPS,
  KEY_CHECK,
  NORMAL_STEPS,
  NO_VALUE,
  REJECTIONS,
  SEATED,
  SURFACE_CHECK,
  VALUE,
  type PackedPlacements,
  type Rejection,
  type Settled,
  type Unpacked,
} from '../../src/environment/shared/PackedPlacements';

/** Which reason a failed request is remembered by (as `placeAsset` reports it). */
function informative({ last, reasons = {} }: Settled): Rejection {
  const [most] = Object.entries(reasons)
    .filter(([reason]) => reason !== 'noSurface')
    .sort((a, b) => b[1] - a[1]);
  return most ? (most[0] as Rejection) : last;
}

/**
 * Model and performance pass: pack a place's memory (`PlacementMemo.contents()`, worked out
 * afresh) into the string its code ships with. Runs in the page that worked it out
 * (`tools/art/lowpoly/bake_placements.mjs`) and in tests; never in the game.
 */
export function packPlacements({
  surfaces,
  keys,
  values,
}: Unpacked): PackedPlacements {
  const bytes: number[] = [],
    outcomes: number[] = [],
    data: number[] = [];
  const count = (to: number[], value: number) => {
    let n = value;
    while (n > 127) {
      to.push((n % 128) + 128);
      n = Math.floor(n / 128);
    }
    to.push(n);
  };
  let tries = 0;
  for (const value of values) {
    if (value === undefined) outcomes.push(NO_VALUE);
    else if (typeof value === 'number') {
      const n = Math.round(value * DISTANCE_STEPS);
      outcomes.push(VALUE);
      count(data, n < 0 ? -2 * n - 1 : 2 * n);
    } else {
      const settled = value as Settled,
        { seat } = settled;
      if (!seat) {
        if (tries && tries !== settled.attempts)
          throw Error('Failed requests differ in how often they tried');
        tries = settled.attempts;
        outcomes.push(REJECTIONS.indexOf(informative(settled)));
        continue;
      }
      if (seat.support < 0) throw Error('Growth on a support never added');
      outcomes.push(SEATED + seat.attempt);
      count(data, seat.support);
      count(data, Math.round(seat.distance * DISTANCE_STEPS));
      const [u, v] = packNormal(seat.normal);
      data.push(u & 255, (u >> 8) | ((v & 15) << 4), v >> 4);
    }
  }
  bytes.push(tries);
  count(bytes, surfaces.length);
  for (const print of surfaces) {
    const check = print % SURFACE_CHECK;
    bytes.push(check & 255, check >> 8);
  }
  count(bytes, keys.length);
  for (const key of keys) bytes.push(key % KEY_CHECK);
  let text = '';
  for (const list of [bytes, outcomes, data])
    for (const b of list) text += String.fromCharCode(b);
  return btoa(text);
}
/** A direction as two coordinates on an unfolded octahedron, 12 bits each. */
function packNormal(n: readonly number[]): [number, number] {
  const sum = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]);
  let x = n[0] / sum,
    z = n[2] / sum;
  if (n[1] < 0) {
    const fold = x;
    x = (1 - Math.abs(z)) * (x < 0 ? -1 : 1);
    z = (1 - Math.abs(fold)) * (z < 0 ? -1 : 1);
  }
  return [
    Math.round((x + 1) * NORMAL_STEPS),
    Math.round((z + 1) * NORMAL_STEPS),
  ];
}
