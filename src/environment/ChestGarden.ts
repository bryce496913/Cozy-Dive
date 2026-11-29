import * as THREE from 'three';
import { authoredPlantGeometry } from './AuthoredReef';
import { substrateHeight } from './HabitatRegions';
import type { OrnamentModel } from './ornaments/OrnamentGeometry';
import { plantGeometry, type PlantKind } from './shared/VegetationLibrary';

/**
 * Pass 026: the treasure chest framed by a small planted bed. Tall seagrass behind it, lower
 * caulerpa and red algae at its back corners, short grass at its sides; its front (the approach and
 * the lid's swing) stays open sand. Plants only, so no collider changes; a few instanced draws using
 * the tank's own swaying plant material (owned by the plant system, never by this garden).
 */
interface Tuft {
  /** Position in the chest's frame (+z is its front), as a fraction beyond its footprint. */
  readonly at: readonly [number, number];
  readonly kind: PlantKind;
  readonly height: number;
  readonly width: number;
}
export const CHEST_GARDEN: readonly Tuft[] = [
  { at: [-1.0, -1.3], kind: 'seagrass', height: 1.7, width: 0.9 },
  { at: [-0.3, -1.55], kind: 'seagrass', height: 2.0, width: 1.0 },
  { at: [0.45, -1.45], kind: 'seagrass', height: 1.6, width: 0.85 },
  { at: [1.1, -1.25], kind: 'seagrass', height: 1.35, width: 0.8 },
  { at: [-1.55, -0.75], kind: 'caulerpa', height: 0.7, width: 0.9 },
  { at: [1.6, -0.8], kind: 'redAlga', height: 0.85, width: 0.85 },
  { at: [0.0, -2.0], kind: 'redAlga', height: 0.7, width: 0.8 },
  { at: [-1.7, 0.05], kind: 'seagrassShort', height: 0.6, width: 0.7 },
  { at: [1.75, 0.15], kind: 'seagrassShort', height: 0.55, width: 0.7 },
  { at: [-1.45, 0.75], kind: 'caulerpa', height: 0.4, width: 0.6 },
];

export class ChestGarden {
  readonly root = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private disposed = false;

  constructor(chest: OrnamentModel, material: THREE.Material) {
    this.root.name = 'Chest garden';
    chest.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(chest.root),
      half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5),
      centre = box.getCenter(new THREE.Vector3()),
      yaw = new THREE.Euler().setFromQuaternion(
        chest.root.getWorldQuaternion(new THREE.Quaternion()),
        'YXZ',
      ).y,
      reach = Math.max(half.x, half.z),
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0);
    // The tank's plant shader is instanced (each instance's origin sets its sway phase): one
    // instanced draw per kind, one instance per tuft.
    const kinds = [...new Set(CHEST_GARDEN.map((t) => t.kind))];
    kinds.forEach((kind, k) => {
      const tufts = CHEST_GARDEN.map((t, i) => ({ t, i })).filter(
          ({ t }) => t.kind === kind,
        ),
        source = plantGeometry(kind, 2600 + k * 37),
        geometry = authoredPlantGeometry(source, {
          sway: 0.05,
          frequency: 0.55,
        });
      source.dispose();
      this.geometries.push(geometry);
      const mesh = new THREE.InstancedMesh(geometry, material, tufts.length);
      mesh.name = `Chest garden ${kind}`;
      tufts.forEach(({ t, i }, n) => {
        const lx = t.at[0] * reach,
          lz = t.at[1] * reach,
          x = centre.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
          z = centre.z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
        m.compose(
          new THREE.Vector3(x, substrateHeight(x, z) - 0.02, z),
          q.setFromAxisAngle(up, yaw + i * 1.7),
          new THREE.Vector3(t.width, t.height, t.width),
        );
        mesh.setMatrixAt(n, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.root.add(mesh);
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    for (const g of this.geometries) g.dispose();
  }
}
