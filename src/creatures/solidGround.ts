import type { ConvexCollider } from '../player/collision';

/**
 * Astra creature baseline: the scenery as the animals that rest, graze or dive among it need to
 * know it. The geology passes reshaped the rocks, and animals steering by rough stand-ins for the
 * old ones ended up inside the new. This reads the same hulls the swimmer collides with, so it
 * cannot drift from what is drawn. Pure; each half-metre cell is worked out once, when first asked.
 */
export interface SolidGround {
  /** The highest solid thing standing on the seabed within `radius` m of (x, z); the seabed if none. */
  top(x: number, z: number, radius: number): number;
  /** True where nothing solid stands on the seabed within `radius` m. */
  open(x: number, z: number, radius: number): boolean;
}
const CELL = 0.5;
/** Rock starting no more than this far above what is under it (m) stands on it; higher, it is overhead. */
const RESTS = 1;
/** Points tried in a cell (fractions of it), so a narrow stone is not missed. */
const POINTS = [
  [0.5, 0.5],
  [0.1, 0.1],
  [0.9, 0.1],
  [0.1, 0.9],
  [0.9, 0.9],
] as const;

export function solidGround(
  floor: (x: number, z: number) => number,
  colliders: readonly ConvexCollider[],
): SolidGround {
  // Lowest first, so a column built of stacked pieces adds up.
  const hulls = [...colliders].sort((a, b) => a.min.y - b.min.y),
    // The rise over the seabed in each cell visited so far.
    rises = new Map<number, number>();
  const topAt = (x: number, z: number): number => {
    let top = floor(x, z);
    for (const c of hulls) {
      if (x < c.min.x || x > c.max.x || z < c.min.z || z > c.max.z) continue;
      let high = c.max.y,
        low = c.min.y;
      for (const p of c.planes) {
        const rest = p.offset - p.x * x - p.z * z;
        if (p.y > 1e-6) high = Math.min(high, rest / p.y);
        else if (p.y < -1e-6) low = Math.max(low, rest / p.y);
        else if (rest < 0) high = -Infinity;
      }
      if (high > top && high >= low && low <= top + RESTS) top = high;
    }
    return top;
  };
  const rise = (i: number, k: number): number => {
    const key = (i + 4096) * 8192 + k + 4096;
    let value = rises.get(key);
    if (value === undefined) {
      value = 0;
      for (const [u, v] of POINTS) {
        const x = (i + u) * CELL,
          z = (k + v) * CELL;
        value = Math.max(value, topAt(x, z) - floor(x, z));
      }
      rises.set(key, value);
    }
    return value;
  };
  const highest = (x: number, z: number, radius: number): number => {
    let most = 0;
    const i1 = Math.floor((x + radius) / CELL),
      k1 = Math.floor((z + radius) / CELL);
    for (let i = Math.floor((x - radius) / CELL); i <= i1; i++)
      for (let k = Math.floor((z - radius) / CELL); k <= k1; k++)
        most = Math.max(most, rise(i, k));
    return most;
  };
  return {
    top: (x, z, radius) => floor(x, z) + highest(x, z, radius),
    // A stone's buried skirt a few centimetres proud of the sand is not in the way.
    open: (x, z, radius) => highest(x, z, radius) < 0.05,
  };
}
