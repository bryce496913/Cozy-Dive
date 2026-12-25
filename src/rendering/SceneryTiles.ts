import * as THREE from 'three';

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
  const p = geometry.getAttribute('position'),
    index = geometry.index,
    count = (index ? index.count : p.count) / 3,
    out = new Uint8Array(count),
    [a, b, c, n, centre, half] = Array.from(
      { length: 6 },
      () => new THREE.Vector3(),
    );
  eye.getCenter(centre);
  eye.getSize(half).multiplyScalar(0.5);
  for (let t = 0; t < count; t++) {
    const at = (k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);
    a.fromBufferAttribute(p, at(0)).applyMatrix4(matrix);
    b.fromBufferAttribute(p, at(1)).applyMatrix4(matrix).sub(a);
    c.fromBufferAttribute(p, at(2)).applyMatrix4(matrix).sub(a);
    n.crossVectors(b, c);
    // The largest height of any point of the box over the triangle's plane.
    const reach =
      n.dot(centre) -
      n.dot(a) +
      Math.abs(n.x) * half.x +
      Math.abs(n.y) * half.y +
      Math.abs(n.z) * half.z;
    out[t] = reach > 0 ? 1 : 0;
  }
  return out;
}

/** The tiles of a geometry (caller-owned), each with its own vertices; the source is untouched. */
export function tileGeometry(
  source: THREE.BufferGeometry,
  cell: number,
  keep?: Uint8Array,
): THREE.BufferGeometry[] {
  const p = source.getAttribute('position'),
    index = source.index,
    count = (index ? index.count : p.count) / 3,
    at = (i: number) => (index ? index.getX(i) : i),
    tiles = new Map<string, number[]>();
  for (let t = 0; t < count; t++) {
    if (keep && !keep[t]) continue;
    let x = 0,
      z = 0;
    for (let k = 0; k < 3; k++) {
      x += p.getX(at(t * 3 + k)) / 3;
      z += p.getZ(at(t * 3 + k)) / 3;
    }
    const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    let list = tiles.get(key);
    if (!list) tiles.set(key, (list = []));
    list.push(t);
  }
  return [...tiles.values()].map((triangles) => {
    const slots = new Map<number, number>(),
      used: number[] = [],
      order: number[] = [];
    for (const t of triangles)
      for (let k = 0; k < 3; k++) {
        const v = at(t * 3 + k);
        let slot = index ? slots.get(v) : undefined;
        if (slot === undefined) {
          slot = used.length;
          used.push(v);
          if (index) slots.set(v, slot);
        }
        order.push(slot);
      }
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
