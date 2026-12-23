import * as THREE from 'three';

/** Snapshot after surface attachment. Keep one draw per template and compact in
 * original order only when membership changes. Bounds are in mesh space. */
export class StaticInstances {
  private readonly transforms: Float32Array;
  private readonly colors?: Float32Array;
  private readonly boxes: THREE.Box3[] = [];
  private readonly included: Uint8Array;
  private readonly far?: THREE.InstancedMesh;
  private readonly distant?: Uint8Array;
  private readonly diameter: number[] = [];
  constructor(
    private readonly mesh: THREE.InstancedMesh,
    localMargin: THREE.Vector3,
    push: number,
    distantGeometry?: THREE.BufferGeometry,
    /**
     * A09: switch by distance (m) instead of by size on screen: `[back to near, out to distant]`.
     * For plants taller than the view, whose parts are small long before the whole plant is.
     */
    private readonly range?: readonly [number, number],
  ) {
    if (
      distantGeometry &&
      mesh.parent &&
      !Array.isArray(mesh.material) &&
      !mesh.material.transparent
    ) {
      const far = (this.far = new THREE.InstancedMesh(
        distantGeometry,
        mesh.material,
        mesh.count,
      ));
      far.name = mesh.name + ' distant';
      far.matrixAutoUpdate = false;
      if (mesh.matrixAutoUpdate) mesh.updateMatrix();
      far.matrix.copy(mesh.matrix);
      far.frustumCulled = false;
      far.visible = false;
      far.count = 0;
      if (mesh.instanceColor)
        far.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(mesh.count * 3),
          3,
        );
      mesh.parent.add(far);
      this.distant = new Uint8Array(mesh.count);
    }
    this.transforms = new Float32Array(
      mesh.instanceMatrix.array.subarray(0, mesh.count * 16),
    );
    if (mesh.instanceColor)
      this.colors = new Float32Array(
        mesh.instanceColor.array.subarray(0, mesh.count * 3),
      );
    this.included = new Uint8Array(mesh.count).fill(1);
    const geometry = mesh.geometry,
      matrix = new THREE.Matrix4();
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!.clone().expandByVector(localMargin);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      // Attachment can withhold an instance by setting all three scales to zero.
      const bounds = box.clone().applyMatrix4(matrix).expandByScalar(push);
      if (!matrix.getMaxScaleOnAxis()) bounds.makeEmpty();
      this.boxes.push(bounds);
      if (this.far)
        this.diameter.push(bounds.getSize(new THREE.Vector3()).length());
    }
    mesh.frustumCulled = false;
  }
  update(
    frustum: THREE.Frustum,
    eye?: THREE.Vector3,
    projection = 1,
    unculled = false,
  ): void {
    let changed = false,
      nearCount = 0,
      farCount = 0;
    for (let i = 0; i < this.boxes.length; i++) {
      const box = this.boxes[i];
      let tier = 0;
      if (!box.isEmpty() && (unculled || frustum.intersectsBox(box))) {
        tier = 1;
        if (this.distant && eye) {
          // Switch only when the entire colony is small. Retain the previous
          // tier in the transition band, even during a brief offscreen turn.
          const distance = box.distanceToPoint(eye);
          const threshold = this.distant[i] ? 0.12 : 0.09;
          this.distant[i] = (
            this.range
              ? distance > this.range[this.distant[i] ? 0 : 1]
              : distance > 3 &&
                this.diameter[i] * projection < distance * threshold
          )
            ? 1
            : 0;
          tier += this.distant[i];
        }
      }
      if (this.included[i] !== tier) {
        changed = true;
        this.included[i] = tier;
      }
      if (!tier) continue;
      const target = tier === 2 ? this.far! : this.mesh;
      const count = tier === 2 ? farCount++ : nearCount++;
      if (!changed) continue;
      for (let k = 0; k < 16; k++)
        target.instanceMatrix.array[count * 16 + k] =
          this.transforms[i * 16 + k];
      if (this.colors && target.instanceColor)
        for (let k = 0; k < 3; k++)
          target.instanceColor.array[count * 3 + k] = this.colors[i * 3 + k];
    }
    if (!changed) return;
    this.publish(this.mesh, nearCount);
    if (this.far) this.publish(this.far, farCount);
  }
  /** A09: show one distant copy for the warm-up, so its first real draw uploads nothing. */
  prime(): void {
    if (this.far) this.publish(this.far, 1);
    // No such tier: the next update packs every copy again.
    this.included.fill(255);
  }
  private publish(mesh: THREE.InstancedMesh, count: number) {
    mesh.count = count;
    mesh.visible = count > 0;
    if (count) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  dispose(): void {
    this.far?.removeFromParent();
    this.far?.dispose();
  }
}

/** Immutable attached growth only. Use each batch's local frustum so a translated
 * parent or rotated wreck cannot invalidate the precomputed placement bounds. */
export class GrowthVisibility {
  private readonly clip = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly groups: {
    mesh: THREE.InstancedMesh;
    batch: StaticInstances;
  }[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly inverse = new THREE.Matrix4();
  constructor(
    meshes: readonly THREE.InstancedMesh[],
    tiers?: ReadonlyMap<THREE.InstancedMesh, THREE.BufferGeometry>,
  ) {
    for (const mesh of meshes) {
      if (!mesh.visible || mesh.morphTexture) continue;
      // A09: growth that moves in the current declares how far its tips can go.
      const reach: unknown = mesh.userData.currentReach,
        margin = new THREE.Vector3().setScalar(
          0.01 + (typeof reach === 'number' ? reach : 0),
        );
      this.groups.push({
        mesh,
        batch: new StaticInstances(mesh, margin, 0, tiers?.get(mesh)),
      });
    }
  }
  update(camera: THREE.Camera, unculled = false): void {
    camera.updateWorldMatrix(true, false);
    this.clip.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    for (const { mesh, batch } of this.groups) {
      mesh.updateWorldMatrix(true, false);
      this.frustum.setFromProjectionMatrix(
        this.local.multiplyMatrices(this.clip, mesh.matrixWorld),
      );
      this.eye
        .setFromMatrixPosition(camera.matrixWorld)
        .applyMatrix4(this.inverse.copy(mesh.matrixWorld).invert());
      batch.update(
        this.frustum,
        this.eye,
        camera.projectionMatrix.elements[5],
        unculled,
      );
    }
  }
  dispose(): void {
    for (const { batch } of this.groups) batch.dispose();
    this.groups.length = 0;
  }
}
