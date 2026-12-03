import { CLEFT } from '../../config/passage';
import type { ConvexCollider } from '../../player/collision';
import { TurnedCrevice, turnedCollider } from '../passage/TurnedCrevice';
import { rockLibraryGeometry } from '../shared/RockLibrary';
import * as THREE from 'three';

/**
 * v0.6 Pass 032: a convex collider from the tank's crevice coordinates into the outer waters: the
 * half turn about y flips x and z of every plane normal, and the shift moves each plane along it.
 */
export function cleftCollider(c: ConvexCollider): ConvexCollider {
  return turnedCollider(c, CLEFT.offset);
}

/**
 * v0.6 Pass 032: the second passage, at the foot of the outer reef's cliff. It is the tank's own
 * crevice (the same boulders, rock tube and darkness veils, so it reads as kin to the crack in the
 * tank), turned so its glass side lies against the cliff and its mouth faces west, away from the
 * tunnel. Owns the crevice it builds.
 */
export class OuterCleft extends TurnedCrevice {
  private readonly frameGeometries: THREE.BufferGeometry[] = [];
  private readonly frameMaterial = new THREE.MeshStandardMaterial({
    color: 0x6f7f78,
    roughness: 0.96,
    metalness: 0,
  });
  private readonly frameRocks: THREE.Mesh[] = [];
  constructor() {
    super(CLEFT.offset, 'Cleft to the kelp forest');
    // Hide the aquarium-specific scattered outcrop, retaining its tube, darkness and collision.
    for (const mesh of this.crevice.rocks)
      if (mesh.name.startsWith('Crevice rock ')) mesh.visible = false;
    // A compact grounded frame around the local crevice mouth. It inherits the root's half-turn,
    // so it matches the main tunnel entrance after placement in the outer reef.
    const frame = [
      [5.0, 0.5, -14.0, 1.25, 2.1, 1.1],
      [5.0, 0.5, -10.2, 1.25, 2.1, 1.1],
      [5.0, 2.3, -13.8, 1.35, 1.8, 1.2],
      [5.0, 2.3, -10.4, 1.35, 1.8, 1.2],
      [5.0, 3.15, -13.0, 1.3, 1.25, 1.25],
      [5.0, 3.4, -12.1, 1.45, 1.25, 1.3],
      [5.0, 3.15, -11.2, 1.3, 1.25, 1.25],
    ] as const;
    frame.forEach(([x, y, z, sx, sy, sz], i) => {
      const geometry = rockLibraryGeometry({
          family: (['boulder', 'layered', 'chiselled'] as const)[i % 3],
          variant: 8200 + i,
          nonIndexed: true,
        }),
        mesh = new THREE.Mesh(geometry, this.frameMaterial);
      mesh.name = `Cleft entrance rock ${i}`;
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.rotation.x = (i % 2 ? 1 : -1) * 0.08;
      mesh.rotation.y = i * 0.63;
      this.frameGeometries.push(geometry);
      this.frameRocks.push(mesh);
      this.root.add(mesh);
    });
  }
  override get rocks(): readonly THREE.Mesh[] {
    return [
      ...this.crevice.rocks.filter(
        (mesh) => !mesh.name.startsWith('Crevice rock '),
      ),
      ...this.frameRocks,
    ];
  }
  override dispose(): void {
    super.dispose();
    this.frameGeometries.forEach((geometry) => geometry.dispose());
    this.frameMaterial.dispose();
  }
}
