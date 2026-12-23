import * as THREE from 'three';

/** Cluster sub-pixel vertices for the office pass. Keep complete attributes
 * together (including motion, tint and UV). Never change the original buffer. */
export function miniatureGeometry(
  source: THREE.BufferGeometry,
  cell: number,
): THREE.BufferGeometry | undefined {
  const p = source.getAttribute('position');
  if (
    !p ||
    !Number.isFinite(cell) ||
    cell <= 0 ||
    source.groups.length ||
    Object.keys(source.morphAttributes).length
  )
    return;
  if (!source.boundingBox) source.computeBoundingBox();
  const box = source.boundingBox!,
    size = box.getSize(new THREE.Vector3());
  const nx = 1 + Math.floor(size.x / cell),
    ny = 1 + Math.floor(size.y / cell);
  const cells = new Map<number, number>(),
    ids = new Uint32Array(p.count),
    vertices: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = Math.floor((p.getX(i) - box.min.x) / cell),
      y = Math.floor((p.getY(i) - box.min.y) / cell),
      z = Math.floor((p.getZ(i) - box.min.z) / cell);
    const key = x + nx * (y + ny * z);
    let id = cells.get(key);
    if (id === undefined) {
      id = vertices.length;
      cells.set(key, id);
      vertices.push(i);
    }
    ids[i] = id;
  }
  const indices: number[] = [],
    count = source.index?.count ?? p.count;
  const index = (i: number) => ids[source.index ? source.index.getX(i) : i];
  for (let i = 0; i < count; i += 3) {
    const a = index(i),
      b = index(i + 1),
      c = index(i + 2);
    if (a !== b && a !== c && b !== c) indices.push(a, b, c);
  }
  if (indices.length < 12 || indices.length >= count * 0.9) return;
  // Preserve the garden's packed normals and colour encoding. A Float16
  // attribute's raw components are bit patterns, not linear colour values.
  const attributes = Object.entries(source.attributes);
  const proxy = new THREE.BufferGeometry();
  for (const [key, attr] of attributes) {
    if (!(attr instanceof THREE.BufferAttribute)) return;
    const data = attr.array.slice(0, vertices.length * attr.itemSize);
    for (let i = 0; i < vertices.length; i++)
      for (let j = 0; j < attr.itemSize; j++)
        data[i * attr.itemSize + j] =
          attr.array[vertices[i] * attr.itemSize + j];
    const packed =
      attr instanceof THREE.Float16BufferAttribute &&
      data instanceof Uint16Array
        ? new THREE.Float16BufferAttribute(data, attr.itemSize, attr.normalized)
        : new THREE.BufferAttribute(data, attr.itemSize, attr.normalized);
    proxy.setAttribute(key, packed);
  }
  proxy.setIndex(indices);
  proxy.boundingBox = box.clone();
  proxy.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return proxy;
}

/** Only built-in static scenery is eligible. Editable colonies, creatures,
 * collision meshes and near garden tiers always keep their own geometry. */
export class MiniatureDetail {
  private readonly entries: {
    mesh: THREE.Mesh;
    original: THREE.BufferGeometry;
    proxy: THREE.BufferGeometry;
  }[] = [];
  prepare(scene: THREE.Scene): void {
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const plant =
        o instanceof THREE.InstancedMesh &&
        /^Reef (habitat|benchmark) /.test(o.name) &&
        o.geometry.hasAttribute('plantMotion');
      const garden =
        o.parent instanceof THREE.LOD &&
        o.parent.name.startsWith('Coral garden aquarium-') &&
        o.parent.levels.at(-1)?.object === o;
      if (!plant && !garden) return;
      const original: THREE.BufferGeometry = o.geometry;
      const proxy = miniatureGeometry(original, garden ? 0.12 : 0.1);
      if (proxy) this.entries.push({ mesh: o, original, proxy });
    });
  }
  apply(far: boolean): void {
    for (const entry of this.entries)
      entry.mesh.geometry = far ? entry.proxy : entry.original;
  }
  dispose(): void {
    for (const entry of this.entries) entry.proxy.dispose();
    this.entries.length = 0;
  }
}
