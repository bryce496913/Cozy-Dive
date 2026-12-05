import { COLLISION, type Vec3 } from '../config/world';

/** A large creature's body, as a sphere the swimmer cannot pass into (its centre and radius). */
export interface Blocker {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}

/**
 * Playtest: large creatures are solid. After the swimmer's move, push them out of any creature's
 * body (to its surface plus the swimmer's radius) and take away the part of their velocity that
 * heads into it, so they slide round a passing shark or turtle rather than through it.
 */
export function pushOutOfBlockers(
  state: { position: Vec3; velocity: Vec3 },
  blockers: readonly Blocker[],
  radius = COLLISION.playerRadius,
): boolean {
  const p = state.position,
    v = state.velocity;
  let moved = false;
  for (const b of blockers) {
    const dx = p.x - b.x,
      dy = p.y - b.y,
      dz = p.z - b.z,
      reach = b.r + radius,
      d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= reach * reach) continue;
    const d = Math.sqrt(d2);
    // Straight out from its centre (upwards if exactly at it).
    const nx = d > 1e-6 ? dx / d : 0,
      ny = d > 1e-6 ? dy / d : 1,
      nz = d > 1e-6 ? dz / d : 0;
    p.x = b.x + nx * reach;
    p.y = b.y + ny * reach;
    p.z = b.z + nz * reach;
    const into = v.x * nx + v.y * ny + v.z * nz;
    if (into < 0) {
      v.x -= into * nx;
      v.y -= into * ny;
      v.z -= into * nz;
    }
    moved = true;
  }
  return moved;
}

/** A reusable list of blockers, refilled each frame without allocating. */
export class BlockerPool {
  private readonly store: { x: number; y: number; z: number; r: number }[] = [];
  private readonly view: { x: number; y: number; z: number; r: number }[] = [];
  private n = 0;
  reset(): this {
    this.n = 0;
    return this;
  }
  add(p: Readonly<Vec3>, r: number): this {
    let b = this.store[this.n];
    if (!b) this.store.push((b = { x: 0, y: 0, z: 0, r: 0 }));
    b.x = p.x;
    b.y = p.y;
    b.z = p.z;
    b.r = r;
    this.view[this.n++] = b;
    return this;
  }
  get list(): readonly Blocker[] {
    this.view.length = this.n;
    return this.view;
  }
}
