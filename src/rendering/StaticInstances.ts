import * as THREE from 'three';

/** Snapshot after surface attachment. Keep one draw per template and compact in
 * original order only when membership changes. Bounds are in mesh space. */
export class StaticInstances {
  private readonly transforms: Float32Array;
  private readonly boxes: THREE.Box3[] = [];
  private readonly included: Uint8Array;
  constructor(
    private readonly mesh: THREE.InstancedMesh,
    localMargin: THREE.Vector3,
    push: number,
  ) {
    this.transforms = new Float32Array(
      mesh.instanceMatrix.array.subarray(0, mesh.count * 16),
    );
    this.included = new Uint8Array(mesh.count).fill(1);
    const geometry = mesh.geometry,
      matrix = new THREE.Matrix4();
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!.clone().expandByVector(localMargin);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      this.boxes.push(box.clone().applyMatrix4(matrix).expandByScalar(push));
    }
    mesh.frustumCulled = false;
  }
  update(frustum: THREE.Frustum): void {
    let changed = false,
      count = 0;
    for (let i = 0; i < this.boxes.length; i++) {
      const visible = frustum.intersectsBox(this.boxes[i]) ? 1 : 0;
      if (this.included[i] !== visible) {
        changed = true;
        this.included[i] = visible;
      }
      if (!visible) continue;
      if (changed)
        for (let k = 0; k < 16; k++)
          this.mesh.instanceMatrix.array[count * 16 + k] =
            this.transforms[i * 16 + k];
      count++;
    }
    if (!changed) return;
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
