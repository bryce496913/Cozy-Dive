import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Astra A14: loose shells and coral rubble that hold up close to. The library's coiled shell was
 * crushed by simplification and its rubble was cut open at both ends; the outer reef enlarges both
 * several times. The shell is redrawn to fill the same box and the rubble has its ends closed, so
 * every placement, seat and saved position stays as it was.
 */

/** One station along a swept piece: its centre, radius and turn about the axis. */
type Station = readonly [
  x: number,
  y: number,
  z: number,
  radius: number,
  turn?: number,
];

/** A closed tube through the stations, along x, with a point at each end. */
function swept(
  stations: readonly Station[],
  sides: number,
): THREE.BufferGeometry {
  const at: number[] = [],
    index: number[] = [],
    last = stations.length - 1;
  for (const [x, y, z, radius, turn = 0] of stations)
    for (let s = 0; s < sides; s++) {
      const a = turn + (s / sides) * Math.PI * 2;
      at.push(x, y + Math.sin(a) * radius, z + Math.cos(a) * radius);
    }
  for (let i = 0; i < last; i++)
    for (let s = 0; s < sides; s++) {
      const a = i * sides + s,
        b = i * sides + ((s + 1) % sides);
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  // Chipped ends: a shallow point just off centre.
  const cap = (ring: number, reach: number) => {
    const [x, y, z, radius] = stations[ring]!,
      tip = at.length / 3,
      base = ring * sides;
    at.push(x + reach * radius, y + radius * 0.15, z - radius * 0.1);
    for (let s = 0; s < sides; s++) {
      const a = base + s,
        b = base + ((s + 1) % sides);
      if (reach < 0) index.push(tip, a, b);
      else index.push(tip, b, a);
    }
  };
  cap(0, -0.3);
  cap(last, 0.3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

/** A spired shell on its side: three swelling whorls, each stepped in at its seam. */
function whelk(): THREE.BufferGeometry {
  const whorls: Station[] = [
    [0, 0, 0, 0.02],
    [0.1, 0, 0, 0.09],
    [0.19, 0, 0, 0.14],
    [0.22, 0, 0, 0.11],
    [0.34, 0, 0, 0.21],
    [0.42, 0, 0, 0.23],
    [0.46, 0, 0, 0.18],
    [0.62, 0, 0.02, 0.34],
    [0.74, 0, 0.03, 0.33],
    [0.88, 0, 0.05, 0.17],
    [1, 0, 0.07, 0.07],
  ];
  return swept(
    whorls.map(([x, y, z, r], i) => [x, y, z, r, i * 0.16] as const),
    8,
  );
}

/** Moves and stretches a shape to fill the box of the piece it replaces. */
function fitted(
  shape: THREE.BufferGeometry,
  source: THREE.BufferGeometry,
): THREE.BufferGeometry {
  source.computeBoundingBox();
  shape.computeBoundingBox();
  const to = source.boundingBox!,
    from = shape.boundingBox!,
    size = to.getSize(new THREE.Vector3()),
    middle = to.getCenter(new THREE.Vector3());
  shape.translate(
    -(from.min.x + from.max.x) / 2,
    -(from.min.y + from.max.y) / 2,
    -(from.min.z + from.max.z) / 2,
  );
  shape.scale(
    size.x / (from.max.x - from.min.x),
    size.y / (from.max.y - from.min.y),
    size.z / (from.max.z - from.min.z),
  );
  return shape.translate(middle.x, middle.y, middle.z);
}

/** The library's rubble with its cut ends closed by a flat facet; nothing else moves. */
function closed(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const bare = new THREE.BufferGeometry();
  bare.setAttribute('position', source.getAttribute('position').clone());
  if (source.index) bare.setIndex(source.index.clone());
  const welded = mergeVertices(bare, 1e-5),
    p = welded.getAttribute('position'),
    faces = welded.index!,
    index: number[] = [],
    next = new Map<number, number>();
  bare.dispose();
  for (let i = 0; i < faces.count; i += 3) {
    const [a, b, c] = [faces.getX(i), faces.getX(i + 1), faces.getX(i + 2)];
    if (a !== b && b !== c && c !== a) index.push(a, b, c);
  }
  // An edge used one way only is part of an open rim.
  const used = new Set<string>();
  for (let i = 0; i < index.length; i += 3)
    for (let k = 0; k < 3; k++)
      used.add(`${index[i + k]}>${index[i + ((k + 1) % 3)]}`);
  for (const edge of used) {
    const [a, b] = edge.split('>').map(Number) as [number, number];
    if (!used.has(`${b}>${a}`)) next.set(b, a);
  }
  const at = Array.from(p.array),
    centre = new THREE.Vector3(),
    v = new THREE.Vector3();
  while (next.size) {
    const rim: number[] = [];
    let i = next.keys().next().value!;
    while (next.has(i)) {
      rim.push(i);
      const to = next.get(i)!;
      next.delete(i);
      i = to;
    }
    centre.set(0, 0, 0);
    for (const r of rim) centre.add(v.fromBufferAttribute(p, r));
    centre.divideScalar(rim.length);
    const tip = at.length / 3;
    at.push(centre.x, centre.y, centre.z);
    rim.forEach((r, n) => index.push(r, rim[(n + 1) % rim.length]!, tip));
  }
  welded.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

/**
 * The clean shape for a library debris piece, in that piece's own box, or null for the pieces that
 * need none (the clam and the cowrie). Caller-owned.
 */
export function debrisGeometry(
  name: string,
  source: THREE.BufferGeometry,
): THREE.BufferGeometry | null {
  const shape =
    name === 'Shell_2'
      ? fitted(whelk(), source)
      : name.startsWith('Rubble_')
        ? closed(source)
        : null;
  if (!shape) return null;
  shape.computeVertexNormals();
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
  shape.name = `Debris ${name}`;
  return shape;
}
