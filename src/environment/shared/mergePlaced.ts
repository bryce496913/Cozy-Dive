import * as THREE from 'three';
import { inUnitRange } from './packAttributes';
import { numbersOf } from './rawAttributes';

/** One copy of a shape, where it stands. */
export interface PlacedShape {
  /** Not indexed; positions, normals and colours, and any further attributes. Not changed. */
  readonly geometry: THREE.BufferGeometry;
  readonly matrix: THREE.Matrix4;
  /** Multiplies its colours. */
  readonly tint?: THREE.Color;
}

/**
 * Model and performance pass: one mesh of many placed copies, written straight into its arrays. The
 * same as cloning, transforming and merging a geometry for each (which made five short-lived
 * copies of every colony), for shapes with positions, normals and colours. `packed` stores normals
 * and colours as `packAttributes` does. Further attributes are carried over as they are.
 * `eachBox` is told every copy's bounds, in order.
 */
export function mergePlaced(
  parts: readonly PlacedShape[],
  packed: boolean,
  eachBox?: (box: THREE.Box3) => void,
): THREE.BufferGeometry {
  let count = 0;
  for (const { geometry } of parts)
    count += geometry.getAttribute('position').count;
  const position = new Float32Array(count * 3),
    normal = packed ? new Int8Array(count * 3) : new Float32Array(count * 3),
    color = new Float32Array(count * 3),
    turn = new THREE.Matrix3(),
    box = new THREE.Box3(),
    extra = new Map<string, { to: Float32Array; size: number }>();
  let o = 0;
  for (const { geometry, matrix, tint } of parts) {
    if (geometry.index) throw Error('Placed shapes are merged unindexed');
    const p = numbersOf(geometry.getAttribute('position')),
      n = numbersOf(geometry.getAttribute('normal')),
      c = numbersOf(geometry.getAttribute('color')),
      m = matrix.elements,
      t = turn.getNormalMatrix(matrix).elements,
      r = tint?.r ?? 1,
      g = tint?.g ?? 1,
      b = tint?.b ?? 1;
    let x0 = Infinity,
      y0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity,
      z1 = -Infinity;
    for (let i = 0; i < p.length; i += 3, o += 3) {
      const px = p[i],
        py = p[i + 1],
        pz = p[i + 2],
        x = (position[o] = m[0] * px + m[4] * py + m[8] * pz + m[12]),
        y = (position[o + 1] = m[1] * px + m[5] * py + m[9] * pz + m[13]),
        z = (position[o + 2] = m[2] * px + m[6] * py + m[10] * pz + m[14]);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
      const nx = n[i],
        ny = n[i + 1],
        nz = n[i + 2],
        ax = t[0] * nx + t[3] * ny + t[6] * nz,
        ay = t[1] * nx + t[4] * ny + t[7] * nz,
        az = t[2] * nx + t[5] * ny + t[8] * nz,
        k = (packed ? 127 : 1) / (Math.sqrt(ax * ax + ay * ay + az * az) || 1);
      normal[o] = packed ? Math.round(ax * k) : ax * k;
      normal[o + 1] = packed ? Math.round(ay * k) : ay * k;
      normal[o + 2] = packed ? Math.round(az * k) : az * k;
      color[o] = c[i] * r;
      color[o + 1] = c[i + 1] * g;
      color[o + 2] = c[i + 2] * b;
    }
    if (eachBox) {
      box.min.set(x0, y0, z0);
      box.max.set(x1, y1, z1);
      eachBox(box);
    }
    for (const name of Object.keys(geometry.attributes)) {
      if (name === 'position' || name === 'normal' || name === 'color')
        continue;
      const from = geometry.getAttribute(name),
        size = from.itemSize;
      let into = extra.get(name);
      if (!into)
        extra.set(name, (into = { to: new Float32Array(count * size), size }));
      into.to.set(numbersOf(from), (o / 3 - from.count) * size);
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3, packed));
  if (packed && inUnitRange(color)) {
    const bytes = new Uint8Array(color.length);
    for (let i = 0; i < color.length; i++)
      bytes[i] = Math.round(color[i] * 255);
    merged.setAttribute('color', new THREE.BufferAttribute(bytes, 3, true));
  } else if (packed) {
    const half = new Uint16Array(color.length);
    for (let i = 0; i < color.length; i++)
      half[i] = THREE.DataUtils.toHalfFloat(color[i]);
    merged.setAttribute('color', new THREE.Float16BufferAttribute(half, 3));
  } else merged.setAttribute('color', new THREE.BufferAttribute(color, 3));
  for (const [name, { to, size }] of extra)
    merged.setAttribute(name, new THREE.BufferAttribute(to, size));
  return merged;
}
