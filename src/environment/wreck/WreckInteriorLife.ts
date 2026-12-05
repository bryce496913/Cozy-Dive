import * as THREE from 'three';
import { BLENDER_SMALL_MESHES_B7 } from '../../creatures/lowPoly/blender/smallMeshesB7';
import { blenderGeometry } from '../../creatures/lowPoly/blender/blenderGeometry';
import type { PlayerPresence } from '../../fish/FishDiverReaction';
import { CaveCrabs } from '../cave/CaveCrabs';
import { HOLD_CARGO, SHIP, fromShip, toShip } from './WreckLayout';

/**
 * Playtest: small life inside the wreck: crabs picking their way round the cargo on the hold's
 * floor, and shrimp clinging along its frames, beams and bulkheads, only seen once the torch
 * finds them. Ambient (no sightings: the wreck's own crab and shrimp are found outside).
 */
const SHRIMP = { count: 36, scale: 0.9 };
const local = { x: 0, y: 0, z: 0 },
  placed = { x: 0, y: 0, z: 0 };
/** The hold floor's height in the cavern at (x, z), where the ship lies listed. */
function holdFloor(x: number, z: number): number {
  toShip({ x, y: 2, z }, local);
  return fromShip({ x: local.x, y: SHIP.hold.floor + 0.02, z: local.z }, placed)
    .y;
}

export class WreckInteriorLife {
  readonly root = new THREE.Group();
  private readonly crabs: CaveCrabs;
  private readonly shrimp: THREE.InstancedMesh;
  private readonly shrimpMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    color: 0xffc8b0,
  });
  private readonly spots: { p: THREE.Vector3; yaw: number; phase: number }[] =
    [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly size = new THREE.Vector3().setScalar(SHRIMP.scale);
  private time = 0;
  constructor() {
    this.root.name = 'Wreck interior life';
    // Crabs round the crates and drums on the hold floor (only those standing on it).
    const rocks = HOLD_CARGO.filter(
      (k) => k.at.y - k.half.y < SHIP.hold.floor + 0.3,
    ).map((k) => {
      const c = fromShip(k.at, { x: 0, y: 0, z: 0 });
      return {
        x: c.x,
        z: c.z,
        size: Math.max(k.half.x, k.half.z) * 2,
        height: k.half.y * 2,
        yaw: 0,
      };
    });
    this.crabs = new CaveCrabs(rocks, 10, {
      floor: holdFloor,
      sight: null,
      name: 'Wreck hold crabs',
    });
    // Shrimp along both sides of the hold, low on the frames and under the deck beams.
    let seed = 90211;
    const random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const inner = SHIP.half - SHIP.shell - 0.3,
      hold = SHIP.hold;
    for (let i = 0; i < SHRIMP.count; i++) {
      const side = i % 2 ? 1 : -1,
        z = hold.foreZ + 1 + random() * (hold.aftZ - hold.foreZ - 2),
        y = hold.floor + 0.25 + random() * (SHIP.deck - hold.floor - 0.8),
        at = fromShip(
          { x: side * (inner - random() * 0.15), y, z },
          { x: 0, y: 0, z: 0 },
        );
      this.spots.push({
        p: new THREE.Vector3(at.x, at.y, at.z),
        yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
        phase: random() * 6.3,
      });
    }
    this.shrimp = new THREE.InstancedMesh(
      blenderGeometry(BLENDER_SMALL_MESHES_B7.shrimp),
      this.shrimpMaterial,
      this.spots.length,
    );
    this.shrimp.name = 'Wreck hold shrimp';
    this.place();
    this.root.add(this.crabs.root, this.shrimp);
  }
  private place(): void {
    this.spots.forEach((s, i) => {
      // A gentle twitch on the steel: antennae-led, never leaving its spot.
      const t = this.time + s.phase;
      this.e.set(0.05 * Math.sin(t * 1.7), s.yaw + 0.25 * Math.sin(t * 0.4), 0);
      this.q.setFromEuler(this.e);
      this.p.copy(s.p);
      this.p.y += 0.02 * Math.sin(t * 2.3);
      this.m.compose(this.p, this.q, this.size);
      this.shrimp.setMatrixAt(i, this.m);
    });
    this.shrimp.instanceMatrix.needsUpdate = true;
  }
  update(
    dt: number,
    active: boolean,
    reducedMotion: boolean,
    player: PlayerPresence,
  ): void {
    if (!active || !(dt > 0)) return;
    this.crabs.update(dt, active, reducedMotion, player);
    if (!reducedMotion) {
      this.time += Math.min(dt, 0.1);
      this.place();
    }
  }
  dispose(): void {
    this.crabs.dispose();
    this.shrimp.geometry.dispose();
    this.shrimp.dispose();
    this.shrimpMaterial.dispose();
    this.root.removeFromParent();
  }
}
