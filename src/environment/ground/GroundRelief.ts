import type { GroundRelief } from './GroundProfile';

/** A repeatable hash of an integer lattice point and a seed (0..1). */
function hash(ix: number, iz: number, seed: number): number {
  const h = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
const fade = (t: number): number => t * t * (3 - 2 * t);
/** Smooth value noise (0..1) on a unit lattice. */
function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x),
    iz = Math.floor(z),
    fx = fade(x - ix),
    fz = fade(z - iz),
    a = hash(ix, iz, seed),
    b = hash(ix + 1, iz, seed),
    c = hash(ix, iz + 1, seed),
    d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/**
 * The extra height (m) of an area's ground at (x, z): broad mounds with smaller bumps over them.
 * Mounds rise above the base floor and dip a little below it (a mean near zero), so things placed
 * on the floor stay close to where they were. `weight` (0..1) scales it down where an area wants
 * flat ground (a lane, a doorway, a tunnel mouth).
 */
export function groundRelief(
  relief: GroundRelief,
  x: number,
  z: number,
  weight = 1,
): number {
  if (weight <= 0) return 0;
  const { mound, bump, seed } = relief,
    // Rotated sampling so the lattice never lines up with the world axes.
    mx = (x * 0.8 + z * 0.6) / mound.spacing,
    mz = (z * 0.8 - x * 0.6) / mound.spacing,
    m = valueNoise(mx, mz, seed),
    // Squaring the upper half rounds the mounds' tops and widens the hollows between.
    shaped = m > 0.5 ? 0.5 + 2 * (m - 0.5) ** 2 * 2 : m,
    b = valueNoise(x / bump.spacing, z / bump.spacing, seed + 101);
  return (
    weight * (mound.height * (shaped - 0.45) * 2 + bump.height * (b - 0.5) * 2)
  );
}
