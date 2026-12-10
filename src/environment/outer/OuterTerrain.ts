import { GROUND_PROFILES } from '../ground/GroundProfile';
import { groundRelief } from '../ground/GroundRelief';
import { OUTER } from '../../config/passage';
import type { Vec3 } from '../../config/world';

/**
 * v0.4 Pass 024: the outer reef's seabed and its soft edges, as pure functions shared by the
 * terrain mesh, the swimmer's floor, the fish's substrate and the reef layout.
 */
const smooth = (t: number): number => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** Centre of the winding sand channel at depth `z` (x). */
export function channelCentre(z: number): number {
  const c = OUTER.channel;
  return (
    c.amplitude * Math.sin(((z - OUTER.cliffZ) / c.wavelength) * Math.PI * 2)
  );
}
/** 0 outside the channel, 1 on its centreline. */
export function channelWeight(x: number, z: number): number {
  if (z > OUTER.cliffZ + 1) return 0;
  const d = Math.abs(x - channelCentre(z)) / OUTER.channel.halfWidth;
  return 1 - smooth(d);
}
/** How far over the drop-off `z` is (0 on the reef, 1 at the bottom of the wall). */
export function dropWeight(z: number): number {
  const d = OUTER.dropOff;
  return smooth((d.start - z) / (d.start - d.end));
}

/** Pass 026: how far the bottom keeps falling beyond the wall's foot (m). */
function abyssFall(z: number): number {
  const a = OUTER.abyss,
    past = OUTER.dropOff.end - z;
  return past > 0 ? Math.min(a.depth, past * a.slope) : 0;
}
/**
 * Playtest: inside the back glass the wall levels onto a sandy shelf (the swimmer's floor, so the
 * descent ends); just past the glass the bottom falls away into the dark as before.
 */
// Playtest: the ground runs level to the glass at the main area's depth; only past it does the
// bottom fall away.
const SHELF_DEPTH = 0;
/** Where the level shelf ends and the bottom falls away at once (just short of the glass). */
export const SHELF_EDGE_Z = OUTER.glass.z - 0.3;
function fall(z: number): number {
  const drop = OUTER.dropOff.depth * dropWeight(z) + abyssFall(z);
  return z > SHELF_EDGE_Z ? Math.min(drop, SHELF_DEPTH) : drop;
}
/** Seabed height (m) at (x, z). */
export function seabedHeight(x: number, z: number): number {
  // Gentle sandy undulation and a low rise towards the sides of the reef.
  const swell =
      0.35 * Math.sin(x * 0.11 + z * 0.05) +
      0.22 * Math.sin(x * 0.047 - z * 0.083 + 1.3),
    sides = 0.7 * smooth((Math.abs(x) - (OUTER.glass.halfWidth - 5)) / 5),
    // The display floor ends at the side panes too: beyond them the bottom falls into the same
    // darkness as the back drop-off, rather than continuing as a broad hidden shelf.
    sideFall =
      OUTER.dropOff.depth * smooth((Math.abs(x) - OUTER.glass.halfWidth) / 8);
  return (
    OUTER.floorY -
    0.3 +
    swell +
    sides -
    OUTER.channel.depth * channelWeight(x, z) -
    fall(z) -
    sideFall +
    // Playtest: the shared ground system's mounds and bumps, heaped by the open sea's swell, on
    // the reef top only (they fade out before the lip).
    groundRelief(
      GROUND_PROFILES.outer.relief,
      x,
      z,
      smooth((z - OUTER.dropOff.start) / 4) * (1 - 0.6 * channelWeight(x, z)),
    )
  );
}

/** How far swimming has eased off at a limit: 1 inside it, `crawl` over its band, then 0. */
export function easeFactor(past: number, band: number): number {
  const r = OUTER.reach;
  if (past <= 0) return 1;
  if (past < band) return 1 - (1 - r.crawl) * smooth(past / band);
  return r.crawl * (1 - smooth((past - band) / r.stop));
}
/**
 * Pass 026: soft limits that slow the swimmer instead of pushing them back. Near each limit the
 * outward part of the swimming direction `dir` is scaled down smoothly (to almost nothing, then
 * nothing); movement along or back from a limit is untouched. `dir` is changed in place.
 */
export function easeAtEdges(p: Vec3, dir: Vec3): Vec3 {
  const r = OUTER.reach;
  // v0.6 Pass 036: out over the blue to the back glass, slowing gently just before it.
  if (dir.z < 0) {
    const g = OUTER.glass,
      left = p.z - (g.z + g.gap);
    dir.z *= Math.max(0.15, Math.min(1, left / g.ease));
  }
  // Down the wall.
  if (dir.y < 0) dir.y *= easeFactor(r.down - p.y, r.depth);
  // Up towards the far surface.
  if (dir.y > 0) dir.y *= easeFactor(p.y - r.up, r.rise);
  // The sides of the reef.
  if (dir.x * p.x > 0) dir.x *= easeFactor(Math.abs(p.x) - r.halfWidth, r.side);
  return dir;
}
