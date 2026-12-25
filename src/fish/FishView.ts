import * as THREE from 'three';

/** A fish's reach round its own middle, in body lengths: fins, stroke and roll included. */
export const FISH_REACH = 1;

/**
 * Model and performance pass: which fish of a school can be seen. A school is one draw wherever it
 * swims, so until now every fish was posed and drawn even behind the viewer. The camera must
 * already be where this frame is drawn from.
 */
export class FishView {
  private readonly frustum = new THREE.Frustum();
  private readonly clip = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  look(camera: THREE.Camera): void {
    // This frame's turn, not the last one drawn.
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
  }
  /** Whether any of a fish `length` metres long at `centre` (world space) is in view. */
  sees(centre: THREE.Vector3, length: number): boolean {
    this.sphere.center.copy(centre);
    this.sphere.radius = length * FISH_REACH;
    return this.frustum.intersectsSphere(this.sphere);
  }
}
