import * as THREE from 'three';
import { numbersOf } from '../shared/rawAttributes';

/** A point on a surface (world space) and its outward unit normal. */
export interface Seat {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Surface normal there (unit). */
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
}

/** The ellipsoid a boulder's seats are addressed on: centre and radii (m). */
export interface BoulderFrame {
  readonly x: number;
  readonly cy: number;
  readonly z: number;
  /** Horizontal and vertical radii. */
  readonly rx: number;
  readonly ry: number;
}

const AZ = 32,
  EL = 12,
  EL_MIN = -0.4,
  EL_MAX = Math.PI / 2;

const triangle = new THREE.Triangle(),
  normal = new THREE.Vector3(),
  seatNormal = new THREE.Vector3(),
  point = new THREE.Vector3(),
  near = new THREE.Vector3(),
  spot = new THREE.Vector3(),
  facing = new THREE.Vector3(),
  lie = new THREE.Vector3();
/** Read face `t` into `triangle` and `normal`. */
function face(
  p: ArrayLike<number>,
  index: ArrayLike<number> | undefined,
  t: number,
): void {
  const corner = (k: number, out: THREE.Vector3) => {
    const i = (index ? index[t * 3 + k] : t * 3 + k) * 3;
    out.set(p[i], p[i + 1], p[i + 2]);
  };
  corner(0, triangle.a);
  corner(1, triangle.b);
  corner(2, triangle.c);
  triangle.getNormal(normal);
}
/** A ball round every face (x, y, z, radius): most are passed over by it alone. */
function faceBalls(
  p: ArrayLike<number>,
  index: ArrayLike<number> | undefined,
  count: number,
): Float32Array {
  const out = new Float32Array(count * 4);
  for (let t = 0; t < count; t++) {
    face(p, index, t);
    triangle.getMidpoint(near);
    out[t * 4] = near.x;
    out[t * 4 + 1] = near.y;
    out[t * 4 + 2] = near.z;
    out[t * 4 + 3] = Math.max(
      near.distanceTo(triangle.a),
      near.distanceTo(triangle.b),
      near.distanceTo(triangle.c),
    );
  }
  return out;
}
/** The least distance (m) from `at` to anything in face `t`'s ball. */
function ballDistance(
  balls: Float32Array,
  t: number,
  at: THREE.Vector3,
): number {
  const x = balls[t * 4] - at.x,
    y = balls[t * 4 + 1] - at.y,
    z = balls[t * 4 + 2] - at.z;
  return Math.sqrt(x * x + y * y + z * z) - balls[t * 4 + 3];
}

/**
 * V0.8 Pass 091: an authored rock's outer surface, for seating life on it. The kelp forest's sea
 * stars, anemones and nudibranchs are addressed by (azimuth, elevation) on an ellipsoid round each
 * boulder; on the code-built ovoids that ellipsoid was the rock. The authored rock is fractured,
 * stepped and undercut, so this samples its real outer surface once at build time: the placed
 * mesh's vertices binned by direction from the frame's centre (in the ellipsoid's normalized space,
 * so a bin's elevation is the ellipsoid's), keeping the outermost radius and the normals there.
 * A lookup is a bilinear blend of four bins, allocation-free, so creeping nudibranchs can follow it
 * every frame.
 */
export class BoulderSurface {
  private readonly radius = new Float32Array(AZ * EL);
  private readonly normal = new Float32Array(AZ * EL * 3);
  /** The rock itself and a ball round each of its faces, for `settle`, until `release`. */
  private rock?: THREE.BufferGeometry;
  private balls?: Float32Array;

  constructor(
    geometry: THREE.BufferGeometry,
    private readonly frame: BoulderFrame,
  ) {
    this.rock = geometry;
    const p = geometry.getAttribute('position'),
      n = geometry.getAttribute('normal'),
      bins = new Int32Array(p.count).fill(-1),
      rs = new Float32Array(p.count);
    const { x, cy, z, rx, ry } = frame;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) - x) / rx,
        v = (p.getY(i) - cy) / ry,
        w = (p.getZ(i) - z) / rx,
        e = Math.atan2(v, Math.hypot(u, w));
      if (e < EL_MIN) continue;
      const a = Math.atan2(w, u),
        ai = Math.floor(((a + Math.PI) / (Math.PI * 2)) * AZ) % AZ,
        ei = Math.min(
          EL - 1,
          Math.floor(((e - EL_MIN) / (EL_MAX - EL_MIN)) * EL),
        ),
        k = ei * AZ + ai;
      bins[i] = k;
      rs[i] = Math.hypot(u, v, w);
      if (rs[i] > this.radius[k]) this.radius[k] = rs[i];
    }
    // Normals of the outer skin only (within 8% of the bin's outermost), not of cavities behind it.
    for (let i = 0; i < p.count; i++) {
      const k = bins[i];
      if (k < 0 || rs[i] < this.radius[k] * 0.92) continue;
      this.normal[k * 3] += n.getX(i);
      this.normal[k * 3 + 1] += n.getY(i);
      this.normal[k * 3 + 2] += n.getZ(i);
    }
    this.fillGaps();
  }

  /** The surface point in direction (azimuth a, elevation e) and its normal. */
  seat(a: number, e: number): Seat {
    const fa = (((a + Math.PI) / (Math.PI * 2)) * AZ - 0.5 + AZ * 4) % AZ,
      fe = Math.min(
        EL - 1,
        Math.max(0, ((e - EL_MIN) / (EL_MAX - EL_MIN)) * EL - 0.5),
      ),
      a0 = Math.floor(fa),
      e0 = Math.floor(fe),
      ta = fa - a0,
      te = fe - e0,
      a1 = (a0 + 1) % AZ,
      e1 = Math.min(EL - 1, e0 + 1);
    const k00 = e0 * AZ + a0,
      k01 = e0 * AZ + a1,
      k10 = e1 * AZ + a0,
      k11 = e1 * AZ + a1,
      w00 = (1 - ta) * (1 - te),
      w01 = ta * (1 - te),
      w10 = (1 - ta) * te,
      w11 = ta * te,
      R = this.radius,
      N = this.normal,
      r = R[k00] * w00 + R[k01] * w01 + R[k10] * w10 + R[k11] * w11,
      nx =
        N[k00 * 3] * w00 +
        N[k01 * 3] * w01 +
        N[k10 * 3] * w10 +
        N[k11 * 3] * w11,
      ny =
        N[k00 * 3 + 1] * w00 +
        N[k01 * 3 + 1] * w01 +
        N[k10 * 3 + 1] * w10 +
        N[k11 * 3 + 1] * w11,
      nz =
        N[k00 * 3 + 2] * w00 +
        N[k01 * 3 + 2] * w01 +
        N[k10 * 3 + 2] * w10 +
        N[k11 * 3 + 2] * w11;
    const l = Math.hypot(nx, ny, nz) || 1,
      { x, cy, z, rx, ry } = this.frame,
      ce = Math.cos(e);
    return {
      x: x + rx * r * ce * Math.cos(a),
      y: cy + ry * r * Math.sin(e),
      z: z + rx * r * ce * Math.sin(a),
      nx: nx / l,
      ny: ny / l,
      nz: nz / l,
    };
  }

  /**
   * The spot of the drawn rock nearest to a seat, and how the rock lies there within `reach` m.
   * Model and performance pass: between two bins the blend can stand well clear of a stepped,
   * undercut rock, and what was seated there hung in the water beside it. For what never moves:
   * it looks at every face, so call it while the place is built, then `release`.
   */
  settle(seat: Seat, reach: number): Seat {
    const rock = this.rock;
    if (!rock) throw Error('The rock has been released');
    const p = numbersOf(rock.getAttribute('position')),
      index = rock.index?.array,
      count = (index ? index.length : p.length / 3) / 3,
      balls = (this.balls ??= faceBalls(p, index, count));
    point.set(seat.x, seat.y, seat.z);
    let best = Infinity,
      found = false;
    // Faces that look the seat's way, not the underside of the ledge it lies on.
    for (let t = 0; t < count; t++) {
      if (ballDistance(balls, t, point) >= best) continue;
      face(p, index, t);
      if (normal.dot(seatNormal.set(seat.nx, seat.ny, seat.nz)) < -0.2)
        continue;
      triangle.closestPointToPoint(point, near);
      const d = near.distanceTo(point);
      if (d < best) {
        best = d;
        found = true;
        spot.copy(near);
        facing.copy(normal);
      }
    }
    if (!found) return seat;
    // Lie on the faces round it, the nearer and larger the more.
    lie.set(0, 0, 0);
    for (let t = 0; t < count; t++) {
      if (ballDistance(balls, t, spot) >= reach) continue;
      face(p, index, t);
      if (normal.dot(facing) <= 0) continue;
      triangle.closestPointToPoint(spot, near);
      const d = near.distanceTo(spot);
      if (d < reach)
        lie.addScaledVector(
          normal,
          (1 - d / reach) * Math.min(triangle.getArea(), reach * reach),
        );
    }
    if (lie.lengthSq() < 1e-12) lie.copy(facing);
    lie.normalize();
    return {
      x: spot.x,
      y: spot.y,
      z: spot.z,
      nx: lie.x,
      ny: lie.y,
      nz: lie.z,
    };
  }
  /** Forget the rock's faces: nothing more will be settled on it. */
  release(): void {
    this.rock = this.balls = undefined;
  }

  /** Bins no vertex fell in take their neighbours' average; normals are made unit. */
  private fillGaps(): void {
    for (let pass = 0; pass < 8; pass++) {
      let empty = 0;
      for (let ei = 0; ei < EL; ei++)
        for (let ai = 0; ai < AZ; ai++) {
          const k = ei * AZ + ai;
          if (this.radius[k] > 0) continue;
          let r = 0,
            c = 0;
          for (const [da, de] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const e2 = ei + de;
            if (e2 < 0 || e2 >= EL) continue;
            const j = e2 * AZ + ((ai + da + AZ) % AZ);
            if (this.radius[j] <= 0) continue;
            r += this.radius[j];
            for (let d = 0; d < 3; d++)
              this.normal[k * 3 + d] += this.normal[j * 3 + d];
            c++;
          }
          if (c) this.radius[k] = r / c;
          else empty++;
        }
      if (!empty) break;
    }
    for (let k = 0; k < AZ * EL; k++) {
      if (this.radius[k] <= 0) this.radius[k] = 1;
      const l = Math.hypot(
        this.normal[k * 3],
        this.normal[k * 3 + 1],
        this.normal[k * 3 + 2],
      );
      if (l > 0) for (let d = 0; d < 3; d++) this.normal[k * 3 + d] /= l;
      else this.normal[k * 3 + 1] = 1;
    }
  }
}
