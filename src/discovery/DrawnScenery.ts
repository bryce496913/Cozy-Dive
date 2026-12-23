import * as THREE from 'three';
import type { Vec3 } from '../config/world';

export interface SceneryHit {
  readonly point: THREE.Vector3;
  /** World normal of the face struck. */
  readonly normal: THREE.Vector3;
  readonly name: string;
}
/**
 * Astra A11B: the scenery as it is drawn round one spot, asked whether something small can be seen
 * past it. The collision hulls a home is chosen by leave out thin or passable things (a coral's
 * plate, an alga's branches), so an animal could be placed where nothing solid was in the way and
 * still never be seen.
 *
 * Initialization only. The triangles within `radius` of `centre` are copied out once, in world
 * space: a reef is hundreds of thousands of triangles, and what is near one animal a few thousand.
 */
export class DrawnScenery {
  private readonly ray = new THREE.Raycaster();
  private readonly from = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly hits: THREE.Intersection[] = [];
  private readonly meshes: THREE.Mesh[] = [];
  private readonly box: THREE.Box3;

  /** `skip`: things that do not hide anything (water, light, small swimmers), by mesh name. */
  constructor(
    roots: readonly THREE.Object3D[],
    centre: Readonly<Vec3>,
    radius: number,
    skip?: RegExp,
  ) {
    const at = new THREE.Vector3(centre.x, centre.y, centre.z),
      size = radius * 2,
      matrix = new THREE.Matrix4(),
      sphere = new THREE.Sphere();
    this.box = new THREE.Box3().setFromCenterAndSize(
      at,
      new THREE.Vector3(size, size, size),
    );
    for (const root of roots) {
      root.updateWorldMatrix(true, true);
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || skip?.test(o.name)) return;
        const g = o.geometry as THREE.BufferGeometry,
          instanced = o instanceof THREE.InstancedMesh;
        if (!g.boundingSphere) g.computeBoundingSphere();
        for (let i = 0; i < (instanced ? o.count : 1); i++) {
          matrix.copy(o.matrixWorld);
          if (instanced) {
            const own = new THREE.Matrix4();
            o.getMatrixAt(i, own);
            matrix.multiply(own);
          }
          if (
            this.box.intersectsSphere(
              sphere.copy(g.boundingSphere!).applyMatrix4(matrix),
            )
          )
            this.crop(g, matrix, o.name);
        }
      });
    }
  }
  /** The part of `g` in the box, as one mesh of its own (never drawn, nothing on the GPU). */
  private crop(
    g: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    name: string,
  ): void {
    const p = g.getAttribute('position'),
      count = g.index?.count ?? p.count,
      face = new THREE.Triangle(),
      corner = (k: number, out: THREE.Vector3) =>
        out
          .fromBufferAttribute(p, g.index ? g.index.getX(k) : k)
          .applyMatrix4(matrix),
      { min, max } = this.box,
      kept: number[] = [];
    for (let i = 0; i + 2 < count; i += 3) {
      const a = corner(i, face.a),
        b = corner(i + 1, face.b),
        c = corner(i + 2, face.c);
      if (
        Math.max(a.x, b.x, c.x) < min.x ||
        Math.min(a.x, b.x, c.x) > max.x ||
        Math.max(a.y, b.y, c.y) < min.y ||
        Math.min(a.y, b.y, c.y) > max.y ||
        Math.max(a.z, b.z, c.z) < min.z ||
        Math.min(a.z, b.z, c.z) > max.z
      )
        continue;
      kept.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
    if (!kept.length) return;
    const local = new THREE.BufferGeometry();
    local.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
    const mesh = new THREE.Mesh(local, SOLID);
    mesh.name = name;
    this.meshes.push(mesh);
  }
  private cast(far: number): THREE.Intersection | undefined {
    this.ray.set(this.from, this.along);
    this.ray.far = far;
    this.hits.length = 0;
    this.ray.intersectObjects(this.meshes, false, this.hits);
    return this.hits[0];
  }
  /** Whether `target` is in plain sight of `eye` (to within `margin` of it, m). */
  clear(eye: Readonly<Vec3>, target: Readonly<Vec3>, margin = 0.02): boolean {
    this.from.set(eye.x, eye.y, eye.z);
    this.along.set(target.x, target.y, target.z).sub(this.from);
    const distance = this.along.length();
    this.along.divideScalar(distance);
    return !this.cast(distance - margin);
  }
  /** The first drawn surface straight below `at`, within `depth` m. */
  below(at: Readonly<Vec3>, depth: number): SceneryHit | undefined {
    this.from.set(at.x, at.y, at.z);
    this.along.set(0, -1, 0);
    const hit = this.cast(depth);
    if (!hit?.face) return undefined;
    const normal = hit.face.normal.clone();
    return {
      name: hit.object.name,
      point: hit.point.clone(),
      // Thin forms are drawn from both sides: the side struck is the one that faces up the ray.
      normal: normal.y < 0 ? normal.negate() : normal,
    };
  }
}
/** Either side of a face hides what is behind it. */
const SOLID = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
