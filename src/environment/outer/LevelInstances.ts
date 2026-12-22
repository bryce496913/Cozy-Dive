import * as THREE from 'three';

/**
 * v0.4 Pass 024: many copies of one library piece at several detail levels. Each level is one
 * instanced draw; every few frames each copy is written into the level its distance from the eye
 * calls for (compacted), so far copies cost a fraction of the triangles and the draw count stays
 * one per level. No allocation per update.
 */
export interface DetailLevel {
  /** Null: copies at this distance are not drawn at all (small pieces far away). */
  readonly geometry: THREE.BufferGeometry | null;
  /** Copies nearer than this (m) use this level; the last level takes everything beyond. */
  readonly until: number;
}
export class LevelInstances {
  /** One instanced mesh per drawn level (null where a level is not drawn). */
  readonly meshes: readonly (THREE.InstancedMesh | null)[];
  private readonly dirty: Uint8Array;
  private readonly matrices: Float32Array;
  private readonly level: Uint8Array;
  constructor(
    name: string,
    readonly levels: readonly DetailLevel[],
    material: THREE.Material,
    matrices: readonly THREE.Matrix4[],
  ) {
    // Snapshot immutable placements once at the same precision as instanceMatrix.
    this.matrices = new Float32Array(matrices.length * 16);
    matrices.forEach((m, i) => m.toArray(this.matrices, i * 16));
    this.level = new Uint8Array(matrices.length).fill(255);
    this.dirty = new Uint8Array(levels.length).fill(1);
    this.meshes = levels.map((l, i) => {
      if (!l.geometry) return null;
      const mesh = new THREE.InstancedMesh(
        l.geometry,
        material,
        Math.max(1, matrices.length),
      );
      mesh.name = `${name} (detail ${i})`;
      mesh.count = 0;
      // The compacted population and its bounds change whenever the eye crosses an LOD band.
      // Three's instanced frustum test can otherwise use a sphere from the preceding population
      // for one frame, making a whole coral/plant group blink during camera rotation.
      mesh.frustumCulled = false;
      return mesh;
    });
  }
  get count(): number {
    return this.level.length;
  }
  /** Re-sort copies into levels for an eye at (x, y, z). */
  update(x: number, y: number, z: number): void {
    const last = this.levels.length - 1;
    for (let i = 0; i < this.count; i++) {
      const at = i * 16 + 12,
        dx = this.matrices[at] - x,
        dy = this.matrices[at + 1] - y,
        dz = this.matrices[at + 2] - z,
        distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      let l = 0;
      while (l < last && distance >= this.levels[l].until) l++;
      if (this.level[i] === l) continue;
      if (this.level[i] !== 255) this.dirty[this.level[i]] = 1;
      this.dirty[l] = 1;
      this.level[i] = l;
    }
    // A swap can change membership without changing counts. Repack both affected
    // bands in placement order and leave all other GPU buffers and bounds intact.
    if (!this.dirty.includes(1)) return;
    for (let l = 0; l < this.meshes.length; l++) {
      const mesh = this.meshes[l];
      if (mesh && this.dirty[l]) mesh.count = 0;
    }
    for (let i = 0; i < this.count; i++) {
      const l = this.level[i],
        mesh = this.meshes[l];
      if (!mesh || !this.dirty[l]) continue;
      const dest = mesh.count++ * 16;
      for (let k = 0; k < 16; k++)
        mesh.instanceMatrix.array[dest + k] = this.matrices[i * 16 + k];
    }
    for (let l = 0; l < this.meshes.length; l++) {
      const mesh = this.meshes[l];
      if (!mesh || !this.dirty[l]) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = mesh.count > 0;
      if (mesh.count) mesh.computeBoundingSphere();
    }
    this.dirty.fill(0);
  }
  /**
   * v0.6 Pass 041: show one copy at every level, so a warm-up draw uploads each level's geometry
   * and instance buffer before the swimmer can see it (a level first drawn mid-swim popped in).
   * The next `update` sorts the copies properly again.
   */
  primeAll(): void {
    if (!this.count) return;
    this.dirty.fill(1);
    for (const mesh of this.meshes) {
      if (!mesh) continue;
      mesh.instanceMatrix.array.set(this.matrices.subarray(0, 16));
      mesh.count = 1;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = true;
      mesh.computeBoundingSphere();
    }
  }
  /** Copies currently drawn at each level (for budgets and tests). */
  counts(): number[] {
    return this.meshes.map((m) => m?.count ?? 0);
  }
  /** The meshes that exist (to add to a scene). */
  get drawn(): THREE.InstancedMesh[] {
    return this.meshes.filter((m): m is THREE.InstancedMesh => !!m);
  }
  dispose(): void {
    for (const m of this.drawn) {
      m.removeFromParent();
      m.dispose();
    }
  }
}
