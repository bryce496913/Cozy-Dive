import * as THREE from 'three';

/**
 * Beta playtest (iPhone reloads): store a finished mesh's normals and colours as 8-bit values
 * instead of 32-bit floats. A flat-shaded low-poly facet needs no more precision than that, and
 * the GPU reads normalized bytes back as the same -1..1 or 0..1 floats, so nothing looks
 * different. Positions stay full floats (collision and raycasts read them).
 *
 * Only for geometry that is complete: a packed attribute can no longer be merged with float ones.
 * Colours outside 0..1 become half floats instead. Returns the bytes saved.
 */
export function packAttributes(geometry: THREE.BufferGeometry): number {
  let saved = 0;
  const normal = geometry.getAttribute('normal');
  if (
    normal instanceof THREE.BufferAttribute &&
    normal.array instanceof Float32Array &&
    normal.itemSize === 3
  ) {
    const src = normal.array,
      out = new Int8Array(src.length);
    for (let i = 0; i < src.length; i++)
      out[i] = Math.round(Math.max(-1, Math.min(1, src[i])) * 127);
    geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3, true));
    saved += src.byteLength - out.byteLength;
  }
  const color = geometry.getAttribute('color');
  if (
    color instanceof THREE.BufferAttribute &&
    color.array instanceof Float32Array
  ) {
    const src = color.array;
    let packed: THREE.BufferAttribute;
    if (inUnitRange(src)) {
      const out = new Uint8Array(src.length);
      for (let i = 0; i < src.length; i++) out[i] = Math.round(src[i] * 255);
      packed = new THREE.BufferAttribute(out, color.itemSize, true);
    } else {
      // Tints beyond 0..1 (glowing ice) keep their range as half floats.
      // (The constructor copies raw numbers, so each value is encoded here.)
      const out = new Uint16Array(src.length);
      for (let i = 0; i < src.length; i++)
        out[i] = THREE.DataUtils.toHalfFloat(src[i]);
      packed = new THREE.Float16BufferAttribute(out, color.itemSize);
    }
    geometry.setAttribute('color', packed);
    saved += src.byteLength - packed.array.byteLength;
  }
  return saved;
}

/** Whether every value fits a normalized byte. */
export function inUnitRange(values: Float32Array): boolean {
  for (let i = 0; i < values.length; i++)
    if (!(values[i] >= 0 && values[i] <= 1)) return false;
  return true;
}

/**
 * Pack every large finished mesh under `root` (procedural terrain: seabeds, walls, icebergs, the
 * hull). Call it once a world has been built and before anything has been drawn, so no float
 * copy is ever uploaded. The size floor keeps it to generated terrain: every authored model mesh
 * is smaller, and those may be shared with worlds already on screen. Returns the bytes saved.
 */
export const PACK_MIN_VERTICES = 45000;
export function packLargeGeometry(
  root: THREE.Object3D,
  minVertices = PACK_MIN_VERTICES,
): number {
  const seen = new Set<THREE.BufferGeometry>();
  let saved = 0;
  root.traverse((object) => {
    if (
      !(object instanceof THREE.Mesh) ||
      object instanceof THREE.SkinnedMesh ||
      object.morphTargetInfluences
    )
      return;
    const geometry: THREE.BufferGeometry = object.geometry;
    if (seen.has(geometry)) return;
    seen.add(geometry);
    const position = geometry.getAttribute('position');
    if (position && position.count >= minVertices)
      saved += packAttributes(geometry);
  });
  return saved;
}
