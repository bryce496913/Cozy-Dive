import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { facetTerrain } from '../shared/TerrainFacets';
import {
  mix,
  painted,
  RUST,
  scale,
  settled,
  weathered,
  type RGB,
} from './ShipwreckModel';

/**
 * Astra A11: the ship's fittings as a kit of made parts (plates, castings, bars, rings, gauges,
 * handwheels, rivets), each in the wreck's own weathered colours. Low side counts and flat facets
 * throughout; everything collected here becomes one mesh.
 */
export const COLOURS = {
  machine: [0.3, 0.38, 0.32],
  casting: [0.3, 0.3, 0.29],
  brass: [0.6, 0.46, 0.22],
  copper: [0.3, 0.45, 0.38],
  dial: [0.74, 0.7, 0.57],
  signal: [0.55, 0.17, 0.12],
  canvas: [0.62, 0.58, 0.47],
  teak: [0.38, 0.27, 0.16],
  rope: [0.5, 0.42, 0.28],
  green: [0.16, 0.42, 0.26],
  glass: [0.1, 0.17, 0.18],
} as const satisfies Record<string, RGB>;

export type Point = readonly [number, number, number];
export type Axis = 'x' | 'y' | 'z';

/** A made thing's colour: its paint, worn unevenly to rust, with silt on what faces up. */
const aged =
  (base: RGB, wear = 1) =>
  (x: number, y: number, z: number, up = 0): RGB => {
    const patch =
        Math.sin(x * 4.1 + z * 2.3 + y) * Math.sin(y * 5.3 - z * 3.1) - 0.45,
      tone = 0.9 + 0.1 * Math.sin(x * 7.3 + y * 6.1 + z * 5.7);
    return settled(
      scale(
        mix(base, RUST, Math.max(0, Math.min(0.75, patch * 1.5 * wear))),
        tone,
      ),
      x,
      z,
      up,
    );
  };

const UP = new THREE.Vector3(0, 1, 0);

export class Fittings {
  private readonly parts: THREE.BufferGeometry[] = [];
  /** Where parts are being put together (a sub-assembly's place in the ship). */
  private readonly place = new THREE.Matrix4();

  /** Build a sub-assembly at a point and yaw (about y); parts inside are given in its own frame. */
  within(at: Point, yaw: number, build: () => void): void {
    this.place.makeRotationY(yaw).setPosition(at[0], at[1], at[2]);
    build();
    this.place.identity();
  }
  add(g: THREE.BufferGeometry, colour: RGB, wear = 1): void {
    g.applyMatrix4(this.place);
    this.parts.push(painted(g, aged(colour, wear)));
  }
  /** Big plating, coloured by the hull's own weathering, in panels of about a metre. */
  plate(from: Point, to: Point, colour: RGB): void {
    const size = to.map((v, i) => v - from[i]),
      cells = size.map((v) => Math.max(1, Math.round(v / 1.1))),
      g = new THREE.BoxGeometry(
        size[0],
        size[1],
        size[2],
        cells[0],
        cells[1],
        cells[2],
      );
    g.translate(
      (from[0] + to[0]) / 2,
      (from[1] + to[1]) / 2,
      (from[2] + to[2]) / 2,
    );
    this.parts.push(painted(g, weathered(colour)));
  }
  /** A box between two corners; `bevel` (m) cuts one plane off each edge, as on a casting. */
  box(from: Point, to: Point, colour: RGB, bevel = 0, wear = 1): void {
    const [x0, y0, z0] = from,
      [x1, y1, z1] = to;
    let g: THREE.BufferGeometry;
    if (bevel > 0) {
      const points: THREE.Vector3[] = [];
      for (const [x, ix] of [
        [x0, x0 + bevel],
        [x1, x1 - bevel],
      ])
        for (const [y, iy] of [
          [y0, y0 + bevel],
          [y1, y1 - bevel],
        ])
          for (const [z, iz] of [
            [z0, z0 + bevel],
            [z1, z1 - bevel],
          ])
            points.push(
              new THREE.Vector3(x, iy, iz),
              new THREE.Vector3(ix, y, iz),
              new THREE.Vector3(ix, iy, z),
            );
      g = new ConvexGeometry(points);
    } else {
      g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    }
    this.add(g, colour, wear);
  }
  /** A turned part centred at `at`, along an axis; `top` is the radius at its + end. */
  drum(
    axis: Axis,
    at: Point,
    radius: number,
    length: number,
    colour: RGB,
    sides = 10,
    top = radius,
    open = false,
  ): void {
    const g = new THREE.CylinderGeometry(top, radius, length, sides, 1, open);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(at[0], at[1], at[2]);
    this.add(g, colour);
  }
  ring(
    axis: Axis,
    at: Point,
    radius: number,
    thickness: number,
    colour: RGB,
    around = 12,
    sides = 4,
    arc: readonly [number, number] = [0, Math.PI * 2],
  ): void {
    const g = new THREE.TorusGeometry(
      radius,
      thickness,
      sides,
      around,
      arc[1] - arc[0],
    );
    g.rotateZ(arc[0]);
    if (axis === 'x') g.rotateY(Math.PI / 2);
    if (axis === 'y') g.rotateX(Math.PI / 2);
    g.translate(at[0], at[1], at[2]);
    this.add(g, colour);
  }
  /** A straight bar or pipe; its ends are left open (they always meet something). */
  bar(a: Point, b: Point, radius: number, colour: RGB, sides = 6): void {
    const from = new THREE.Vector3(...a),
      along = new THREE.Vector3(...b).sub(from),
      length = along.length(),
      g = new THREE.CylinderGeometry(radius, radius, length, sides, 1, true);
    g.translate(0, length / 2, 0);
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()),
    );
    g.translate(from.x, from.y, from.z);
    this.add(g, colour);
  }
  /** A pipe through points, with a joint at every bend. */
  pipe(points: readonly Point[], radius: number, colour: RGB, sides = 6): void {
    for (let i = 0; i + 1 < points.length; i++) {
      this.bar(points[i], points[i + 1], radius, colour, sides);
      if (i) {
        const g = new THREE.IcosahedronGeometry(radius * 1.35, 0);
        g.translate(...(points[i] as [number, number, number]));
        this.add(g, colour);
      }
    }
  }
  /** A dial in a brass case facing along `axis` (`out` is +1 or -1), its needle at `turn`. */
  gauge(axis: 'x' | 'z', at: Point, out: number, r: number, turn = 0.8): void {
    const step = (d: number): Point =>
      axis === 'x'
        ? [at[0] + out * d, at[1], at[2]]
        : [at[0], at[1], at[2] + out * d];
    this.drum(axis, step(0.02), r, 0.05, COLOURS.brass, 10);
    this.drum(axis, step(0.047), r * 0.8, 0.01, COLOURS.dial, 10);
    const needle = new THREE.BoxGeometry(r * 0.12, r * 0.75, 0.008);
    needle.translate(0, r * 0.28, 0);
    needle.rotateZ(turn);
    if (axis === 'x') needle.rotateY(Math.PI / 2);
    needle.translate(...(step(0.056) as [number, number, number]));
    this.add(needle, COLOURS.signal, 0);
  }
  /** A valve's handwheel on its spindle, standing off along `axis`. */
  handwheel(
    axis: Axis,
    at: Point,
    r: number,
    colour: RGB = COLOURS.signal,
  ): void {
    this.ring(axis, at, r, r * 0.12, colour, 10, 4);
    const i = { x: 0, y: 1, z: 2 }[axis];
    for (const angle of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      const d: [number, number, number] = [0, 0, 0];
      d[(i + 1) % 3] = Math.cos(angle) * r;
      d[(i + 2) % 3] = Math.sin(angle) * r;
      this.bar(
        [at[0] - d[0], at[1] - d[1], at[2] - d[2]],
        [at[0] + d[0], at[1] + d[1], at[2] + d[2]],
        r * 0.08,
        colour,
        4,
      );
    }
  }
  /** Rivet heads: four small facets each, standing on a surface with normal `n`. */
  rivets(points: readonly Point[], n: Point, r: number, colour: RGB): void {
    if (!points.length) return;
    const out = new THREE.Vector3(...n).normalize(),
      side = new THREE.Vector3(0, 1, 0.01).cross(out).normalize(),
      rise = out.clone().cross(side),
      p: number[] = [],
      v = new THREE.Vector3();
    for (const at of points)
      for (let i = 0; i < 4; i++) {
        for (const k of [i, i + 1]) {
          const a = (k * Math.PI) / 2;
          v.set(...at)
            .addScaledVector(side, Math.cos(a) * r)
            .addScaledVector(rise, Math.sin(a) * r);
          p.push(v.x, v.y, v.z);
        }
        v.set(...at).addScaledVector(out, r * 0.7);
        p.push(v.x, v.y, v.z);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(new Float32Array(p.length), 3),
    );
    this.add(g, colour);
  }
  /** Everything collected, as one faceted geometry (the parts are released). */
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((part) => part.dispose());
    this.parts.length = 0;
    if (!g) throw Error('The wreck fittings could not be built');
    return facetTerrain(g);
  }
}
