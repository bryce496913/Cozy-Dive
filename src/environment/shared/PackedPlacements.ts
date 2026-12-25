import type { FootprintResult } from './SurfaceAttachment';

/**
 * Model and performance pass: a place's growth as shipped. Working out where every colony attaches
 * was up to half of a place's first load, and the answer never changes, so it is worked out once
 * (`tools/art/lowpoly/bake_placements.mjs`) and read back through `PlacementMemo`, which checks it
 * against the surfaces it finds.
 *
 * One base64 string per place: the surfaces' checks, then every request in order with a check of
 * its own, its outcome, and for growth that took hold the seat it found. A seat is where the
 * search met the surface and the surface's slope, never a transform: the same sum that seats new
 * growth (`seatedAt`) turns it into one, so a colony cannot be shipped off its rock.
 */
export type PackedPlacements = string;

/** Why a candidate was rejected (diagnostics). In the packed order: add to the end only. */
export const REJECTIONS = [
  'noSurface',
  'substrate',
  'slope',
  'facing',
  'unsupported',
  'penetration',
  'animation',
  'occupied',
] as const;
export type Rejection = (typeof REJECTIONS)[number];

/** Where growth took hold: which candidate, on which support, how far along, and its slope. */
export interface Seat {
  readonly attempt: number;
  /** The support by the order it joined (ids change between visits). */
  readonly support: number;
  readonly distance: number;
  readonly normal: readonly number[];
}
/** One request settled, as the place's memory keeps it. */
export interface Settled {
  readonly last: Rejection;
  readonly attempts: number;
  /** Every candidate's reason (not packed). */
  readonly reasons?: Record<string, number>;
  readonly seat?: Seat;
  /** What the checks measured (not packed; diagnostics only). */
  readonly detail?: {
    readonly normal: readonly number[];
    readonly support01: number;
    readonly gap: number;
    readonly penetration: number;
    readonly animation: number;
    readonly footprint?: FootprintResult;
  };
}

/** Prints are packed as their remainders: one byte a request, two a surface. */
export const KEY_CHECK = 251;
export const SURFACE_CHECK = 65521;
/** Outcome codes: a rejection (by `REJECTIONS`), no measurement, a measurement, then attempts. */
export const NO_VALUE = 8;
export const VALUE = 9;
export const SEATED = 10;
/** Steps to a metre for packed distances (an eighth of a millimetre), and across a normal. */
export const DISTANCE_STEPS = 8192;
export const NORMAL_STEPS = 2047;

export interface Unpacked {
  readonly surfaces: readonly number[];
  readonly keys: readonly number[];
  readonly values: readonly unknown[];
}
/** Read a packed place back (see `packPlacements` in tools/build for the other way). */
export function unpackPlacements(packed: PackedPlacements): Unpacked {
  const text = atob(packed),
    surfaces: number[] = [],
    keys: number[] = [],
    values: unknown[] = [];
  let at = 0;
  const byte = () => text.charCodeAt(at++),
    count = () => {
      let n = 0,
        scale = 1;
      for (;;) {
        const b = byte();
        n += (b & 127) * scale;
        if (b < 128) return n;
        scale *= 128;
      }
    },
    signed = () => {
      const n = count();
      return n % 2 ? -(n + 1) / 2 : n / 2;
    };
  // Every try of a kind that failed is the same answer.
  const attempts = byte(),
    rejected = REJECTIONS.map((last): Settled => ({ last, attempts }));
  for (let n = count(); n > 0; n--) surfaces.push(byte() + byte() * 256);
  const requests = count(),
    checks = at,
    outcomes = checks + requests;
  at = outcomes + requests;
  for (let i = 0; i < requests; i++) {
    keys.push(text.charCodeAt(checks + i));
    const outcome = text.charCodeAt(outcomes + i);
    if (outcome < REJECTIONS.length) values.push(rejected[outcome]);
    else if (outcome === NO_VALUE) values.push(undefined);
    else if (outcome === VALUE) values.push(signed() / DISTANCE_STEPS);
    else {
      const attempt = outcome - SEATED,
        support = count(),
        distance = count() / DISTANCE_STEPS,
        a = byte(),
        b = byte(),
        c = byte();
      values.push({
        last: 'noSurface',
        attempts: attempt + 1,
        seat: {
          attempt,
          support,
          distance,
          normal: unpackNormal(a + (b & 15) * 256, (b >> 4) + c * 16),
        },
      } satisfies Settled);
    }
  }
  return { surfaces, keys, values };
}
/** A direction from its two coordinates on an unfolded octahedron. */
function unpackNormal(u: number, v: number): number[] {
  let x = u / NORMAL_STEPS - 1,
    z = v / NORMAL_STEPS - 1;
  const y = 1 - Math.abs(x) - Math.abs(z);
  if (y < 0) {
    const fold = x;
    x = (1 - Math.abs(z)) * (x < 0 ? -1 : 1);
    z = (1 - Math.abs(fold)) * (z < 0 ? -1 : 1);
  }
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}
