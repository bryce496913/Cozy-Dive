import * as THREE from 'three';
import { numbersOf } from '../environment/shared/rawAttributes';

/**
 * Model and performance pass: a world's largest one-piece models (icebergs, seabeds, walls, the
 * hull) were drawn whole from everywhere, most of them behind the swimmer or facing away for good.
 * Each is cut into tiles the frustum test can leave out, less the triangles that no eye inside the
 * swimming space can ever see the front of. Every triangle that can be seen is kept exactly.
 */
export interface TileOptions {
  /** Metres across a tile (x and z). */
  readonly cell: number;
  /** Every place the eye can be (world space); its margin is added here. None: keep every face. */
  readonly eye?: THREE.Box3;
}
/** How far past the swimming bounds the eye may stray (m): the camera's own bob and sway. */
export const EYE_MARGIN = 1;

/** Which triangles of `geometry` could face an eye somewhere in `eye` (front faces only). */
export function facingTriangles(
  geometry: THREE.BufferGeometry,
  eye: THREE.Box3,
  matrix = new THREE.Matrix4(),
): Uint8Array {
  const position = geometry.getAttribute('position'),
    p = numbersOf(position),
    index = geometry.index?.array,
    corners = index ? index.length : position.count,
    out = new Uint8Array(corners / 3),
    m = matrix.elements,
    centre = eye.getCenter(new THREE.Vector3()),
    half = eye.getSize(new THREE.Vector3()).multiplyScalar(0.5),
    // The three corners in turn.
    v = new Float64Array(9);
  for (let t = 0; t < corners; t += 3) {
    for (let k = 0; k < 3; k++) {
      const i = (index ? index[t + k] : t + k) * 3,
        x = p[i],
        y = p[i + 1],
        z = p[i + 2];
      v[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
      v[k * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      v[k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    const ux = v[3] - v[0],
      uy = v[4] - v[1],
      uz = v[5] - v[2],
      wx = v[6] - v[0],
      wy = v[7] - v[1],
      wz = v[8] - v[2],
      nx = uy * wz - uz * wy,
      ny = uz * wx - ux * wz,
      nz = ux * wy - uy * wx,
      // The largest height of any point of the box over the triangle's plane.
      reach =
        nx * (centre.x - v[0]) +
        ny * (centre.y - v[1]) +
        nz * (centre.z - v[2]) +
        Math.abs(nx) * half.x +
        Math.abs(ny) * half.y +
        Math.abs(nz) * half.z;
    out[t / 3] = reach > 0 ? 1 : 0;
  }
  return out;
}

/** The tiles of a geometry (caller-owned), each with its own vertices; the source is untouched. */
export function tileGeometry(
  source: THREE.BufferGeometry,
  cell: number,
  keep?: Uint8Array,
): THREE.BufferGeometry[] {
  const position = source.getAttribute('position'),
    p = numbersOf(position),
    index = source.index?.array,
    count = (index ? index.length : position.count) / 3,
    tiles = new Map<number, number[]>();
  for (let t = 0; t < count; t++) {
    if (keep && !keep[t]) continue;
    let x = 0,
      z = 0;
    for (let k = t * 3; k < t * 3 + 3; k++) {
      const i = (index ? index[k] : k) * 3;
      x += p[i] / 3;
      z += p[i + 2] / 3;
    }
    const key = Math.floor(x / cell) * 65536 + Math.floor(z / cell);
    let list = tiles.get(key);
    if (!list) tiles.set(key, (list = []));
    list.push(t);
  }
  // Where each shared vertex went in the tile now being made (0: not yet).
  const slots = new Uint32Array(index ? position.count : 0);
  return [...tiles.values()].map((triangles) => {
    const used: number[] = [],
      order: number[] = [];
    for (const t of triangles)
      for (let k = t * 3; k < t * 3 + 3; k++) {
        if (!index) used.push(k);
        else {
          const v = index[k];
          if (!slots[v]) slots[v] = used.push(v);
          order.push(slots[v] - 1);
        }
      }
    if (index) for (const v of used) slots[v] = 0;
    const g = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(source.attributes)) {
      if (!(attribute instanceof THREE.BufferAttribute))
        throw Error(`Cannot tile interleaved ${name}`);
      const size = attribute.itemSize,
        from = attribute.array,
        to = from.slice(0, used.length * size);
      used.forEach((v, i) => {
        for (let k = 0; k < size; k++) to[i * size + k] = from[v * size + k];
      });
      g.setAttribute(
        name,
        attribute instanceof THREE.Float16BufferAttribute
          ? new THREE.Float16BufferAttribute(to, size, attribute.normalized)
          : new THREE.BufferAttribute(to, size, attribute.normalized),
      );
    }
    if (index) g.setIndex(order);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  });
}

/** Owns the tiles that stand in for a world's one-piece scenery. */
export class SceneryTiles {
  private readonly geometries: THREE.BufferGeometry[] = [];
  readonly meshes: THREE.Mesh[] = [];
  /**
   * Replace each mesh by its tiles, beside it under the same parent. Call it when the world is
   * complete: nothing may still be attached to, raycast against or moved with these meshes.
   */
  constructor(meshes: readonly THREE.Mesh[], { cell, eye }: TileOptions) {
    const seen = eye?.clone().expandByScalar(EYE_MARGIN);
    for (const mesh of meshes) {
      const parent = mesh.parent,
        material: THREE.Material | THREE.Material[] = mesh.material;
      if (!parent || Array.isArray(material) || mesh.children.length)
        throw Error(`${mesh.name} cannot be tiled`);
      mesh.updateWorldMatrix(true, false);
      const keep =
        seen &&
        material.side === THREE.FrontSide &&
        mesh.matrixWorld.determinant() > 0
          ? facingTriangles(mesh.geometry, seen, mesh.matrixWorld)
          : undefined;
      for (const geometry of tileGeometry(mesh.geometry, cell, keep)) {
        const tile = new THREE.Mesh(geometry, material);
        tile.name = mesh.name;
        tile.position.copy(mesh.position);
        tile.quaternion.copy(mesh.quaternion);
        tile.scale.copy(mesh.scale);
        tile.matrixAutoUpdate = mesh.matrixAutoUpdate;
        tile.matrix.copy(mesh.matrix);
        tile.renderOrder = mesh.renderOrder;
        tile.layers.mask = mesh.layers.mask;
        parent.add(tile);
        this.geometries.push(geometry);
        this.meshes.push(tile);
      }
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
  dispose(): void {
    for (const mesh of this.meshes) mesh.removeFromParent();
    this.geometries.forEach((g) => g.dispose());
    this.meshes.length = 0;
    this.geometries.length = 0;
  }
}
