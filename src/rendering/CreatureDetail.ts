import * as THREE from 'three';
import { packAttributes } from '../environment/shared/packAttributes';

/** Keep each face corner's palette and UV. Snap only positions and their
 * corresponding animation trajectories. No change to the source mesh. */
export function distantCreature(
  source: THREE.BufferGeometry,
  divisions = 36,
): THREE.BufferGeometry | undefined {
  const p = source.getAttribute('position'),
    poses = source.morphAttributes.position ?? [];
  if (
    !p ||
    source.groups.length ||
    !source.morphTargetsRelative ||
    !poses.length ||
    !Number.isFinite(divisions) ||
    divisions < 1
  )
    return;
  const box = new THREE.Box3().setFromBufferAttribute(
    p as THREE.BufferAttribute,
  );
  const size = box.getSize(new THREE.Vector3());
  const step = Math.max(size.x, size.y, size.z) / divisions;
  if (!step) return;
  const cell = new Map<number, number>(),
    representative = new Uint32Array(p.count);
  const span = divisions + 2;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) <= box.min.y + step) {
      representative[i] = i;
      continue;
    }
    const key =
      Math.round((p.getX(i) - box.min.x) / step) +
      span *
        (Math.round((p.getY(i) - box.min.y) / step) +
          span * Math.round((p.getZ(i) - box.min.z) / step));
    const first = cell.get(key);
    if (first === undefined) cell.set(key, i);
    // Different animated parts can touch in the rest pose. Never weld them.
    representative[i] =
      first !== undefined &&
      poses.every(
        (a) =>
          Math.abs(a.getX(first) - a.getX(i)) < step &&
          Math.abs(a.getY(first) - a.getY(i)) < step &&
          Math.abs(a.getZ(first) - a.getZ(i)) < step,
      )
        ? first
        : i;
  }
  const indices: number[] = [],
    kept: number[] = [],
    slots = new Map<number, number>();
  const at = (i: number) => source.index?.getX(i) ?? i;
  const keep = (i: number) => {
    let slot = slots.get(i);
    if (slot === undefined) {
      slot = kept.length;
      kept.push(i);
      slots.set(i, slot);
    }
    indices.push(slot);
  };
  const count = source.index?.count ?? p.count;
  for (let i = 0; i < count; i += 3) {
    const a = at(i),
      b = at(i + 1),
      c = at(i + 2);
    if (
      representative[a] === representative[b] ||
      representative[a] === representative[c] ||
      representative[b] === representative[c]
    )
      continue;
    keep(a);
    keep(b);
    keep(c);
  }
  if (indices.length < 36 || indices.length > count * 0.95) return;
  const far = new THREE.BufferGeometry();
  const copy = (
    attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
    snap: boolean,
  ) => {
    const data = new Float32Array(kept.length * attr.itemSize);
    for (let j = 0; j < kept.length; j++) {
      const i = snap ? representative[kept[j]] : kept[j];
      for (let k = 0; k < attr.itemSize; k++)
        data[j * attr.itemSize + k] =
          attr instanceof THREE.Float16BufferAttribute
            ? THREE.DataUtils.fromHalfFloat(attr.array[i * attr.itemSize + k])
            : attr.getComponent(i, k);
    }
    const result = new THREE.BufferAttribute(data, attr.itemSize);
    result.name = attr.name;
    return result;
  };
  for (const [key, attr] of Object.entries(source.attributes))
    far.setAttribute(key, copy(attr, key === 'position'));
  far.setIndex(indices);
  far.morphTargetsRelative = true;
  for (const key of ['position', 'normal', 'color'] as const) {
    const targets = source.morphAttributes[key];
    if (targets)
      far.morphAttributes[key] = targets.map((a) =>
        copy(a, key === 'position'),
      );
  }
  packAttributes(far);
  far.boundingBox = source.boundingBox?.clone() ?? null;
  far.boundingSphere = source.boundingSphere?.clone() ?? null;
  return far;
}

/** Scene-owned detail for solitary animals. Keep the same object, skeleton,
 * morph weights, attachment transform and discovery target at every distance. */
export class SmallCreatureDetail {
  private readonly entries: {
    mesh: THREE.Mesh;
    near: THREE.BufferGeometry;
    far: THREE.BufferGeometry;
    length: number;
  }[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  add(mesh: THREE.Mesh): void {
    const near: THREE.BufferGeometry = mesh.geometry;
    const far = distantCreature(near, 32);
    if (!far) return;
    const size = new THREE.Box3()
      .setFromBufferAttribute(near.attributes.position as THREE.BufferAttribute)
      .getSize(this.point);
    this.entries.push({
      mesh,
      near,
      far,
      length: Math.max(size.x, size.y, size.z),
    });
  }
  update(camera: THREE.Camera): void {
    camera.getWorldPosition(this.eye);
    for (const e of this.entries) {
      e.mesh.getWorldPosition(this.point);
      const reach =
        e.length *
        e.mesh.matrixWorld.getMaxScaleOnAxis() *
        camera.projectionMatrix.elements[5];
      const threshold = reach * (e.mesh.geometry === e.near ? 10 : 8);
      e.mesh.geometry =
        this.point.distanceToSquared(this.eye) > threshold * threshold
          ? e.far
          : e.near;
    }
  }
  dispose(): void {
    for (const e of this.entries) {
      e.mesh.geometry = e.near;
      e.far.dispose();
    }
    this.entries.length = 0;
  }
}
