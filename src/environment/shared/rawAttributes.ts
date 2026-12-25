import * as THREE from 'three';

/**
 * Model and performance pass: a vector attribute's numbers, read straight from its array where
 * they are stored as they are (building a place reads millions; the accessors cost more than the
 * sums). Interleaved or normalized ones are copied out. Never written to.
 */
export function numbersOf(
  a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
): ArrayLike<number> {
  if (
    a instanceof THREE.BufferAttribute &&
    a.array instanceof Float32Array &&
    !a.normalized
  )
    return a.array;
  const n = a.itemSize,
    out = new Float64Array(a.count * n);
  for (let i = 0; i < a.count; i++)
    for (let k = 0; k < n; k++) out[i * n + k] = a.getComponent(i, k);
  return out;
}
