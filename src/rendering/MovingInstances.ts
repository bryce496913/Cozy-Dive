import * as THREE from 'three';

const sphere = new THREE.Sphere(),
  matrix = new THREE.Matrix4();

/**
 * Model and performance pass: a crowd whose copies are posed afresh each frame (krill, clapping
 * scallops, swaying tentacles). Its owner goes on writing every copy into the mesh it built, which
 * is no longer drawn itself; each frame the copies in view are gathered from it into one full and
 * one distant draw, by their size on screen.
 */
export class MovingInstances {
  private readonly near: THREE.InstancedMesh;
  private readonly far?: THREE.InstancedMesh;
  /** 0 out of view, 1 full, 2 distant (as drawn last), and whether it was last seen distant. */
  private readonly tier: Uint8Array;
  private readonly distant: Uint8Array;
  private matrices = -1;
  private colors = -1;
  private readonly reach: THREE.Sphere;
  constructor(
    private readonly source: THREE.InstancedMesh,
    distantGeometry?: THREE.BufferGeometry,
  ) {
    const { geometry, material, count } = source;
    if (Array.isArray(material) || source.morphTexture || !source.parent)
      throw Error(`${source.name} cannot be gathered`);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    this.reach = geometry.boundingSphere!.clone();
    this.tier = new Uint8Array(count).fill(255);
    this.distant = new Uint8Array(count);
    const drawn = (shape: THREE.BufferGeometry, name: string) => {
      const mesh = new THREE.InstancedMesh(shape, material, count);
      mesh.name = name;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (source.instanceColor)
        mesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(count * 3),
          3,
        );
      mesh.frustumCulled = false;
      mesh.renderOrder = source.renderOrder;
      // The mesh it is gathered from still answers rays, with every copy in its place.
      mesh.raycast = () => {};
      mesh.position.copy(source.position);
      mesh.quaternion.copy(source.quaternion);
      mesh.scale.copy(source.scale);
      source.parent!.add(mesh);
      return mesh;
    };
    this.near = drawn(geometry, `${source.name} in view`);
    if (distantGeometry)
      this.far = drawn(distantGeometry, `${source.name} distant`);
    source.visible = false;
    this.prime();
  }
  /** One copy of each, for the loading warm-up; the next `update` gathers them again. */
  prime(): void {
    this.source.getMatrixAt(0, matrix);
    for (const mesh of [this.near, this.far]) {
      if (!mesh) continue;
      mesh.setMatrixAt(0, matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = 1;
      mesh.visible = true;
    }
    this.tier.fill(255);
  }
  update(
    frustum: THREE.Frustum,
    eye: THREE.Vector3,
    projection: number,
    unculled = false,
  ): void {
    const { source, near, far } = this,
      from = source.instanceMatrix.array;
    let changed = false,
      nearCount = 0,
      farCount = 0;
    // The owner may draw fewer than it has room for.
    const count = Math.min(source.count, this.tier.length);
    for (let i = 0; i < this.tier.length; i++) {
      let tier = 0;
      if (i < count) {
        source.getMatrixAt(i, matrix);
        sphere.copy(this.reach).applyMatrix4(matrix);
        if (
          sphere.radius > 0 &&
          (unculled || frustum.intersectsSphere(sphere))
        ) {
          tier = 1;
          if (far) {
            const distance = sphere.distanceToPoint(eye);
            this.distant[i] =
              distance > 3 &&
              sphere.radius * 2 * projection <
                distance * (this.distant[i] ? 0.12 : 0.09)
                ? 1
                : 0;
            tier += this.distant[i];
          }
        }
      }
      if (this.tier[i] !== tier) {
        this.tier[i] = tier;
        changed = true;
      }
      if (tier === 1) nearCount++;
      else if (tier === 2) farCount++;
    }
    const moved = source.instanceMatrix.version !== this.matrices,
      recolored =
        !!source.instanceColor && source.instanceColor.version !== this.colors;
    if (!changed && !moved && !recolored) return;
    let n = 0,
      f = 0;
    for (let i = 0; i < count; i++) {
      const tier = this.tier[i];
      if (!tier) continue;
      const mesh = tier === 2 ? far! : near,
        to = tier === 2 ? f++ : n++,
        out = mesh.instanceMatrix.array;
      for (let k = 0; k < 16; k++) out[to * 16 + k] = from[i * 16 + k];
      if (source.instanceColor && (changed || recolored))
        for (let k = 0; k < 3; k++)
          mesh.instanceColor!.array[to * 3 + k] =
            source.instanceColor.array[i * 3 + k];
    }
    publish(near, nearCount, changed || recolored);
    if (far) publish(far, farCount, changed || recolored);
    this.matrices = source.instanceMatrix.version;
    this.colors = source.instanceColor?.version ?? -1;
  }
  dispose(): void {
    this.source.visible = true;
    for (const mesh of [this.near, this.far]) {
      mesh?.removeFromParent();
      mesh?.dispose();
    }
  }
}

function publish(
  mesh: THREE.InstancedMesh,
  count: number,
  recolor: boolean,
): void {
  mesh.count = count;
  mesh.visible = count > 0;
  if (!count) return;
  const send = (a: THREE.BufferAttribute, size: number) => {
    a.clearUpdateRanges();
    a.addUpdateRange(0, count * size);
    a.needsUpdate = true;
  };
  send(mesh.instanceMatrix, 16);
  if (recolor && mesh.instanceColor) send(mesh.instanceColor, 3);
}
