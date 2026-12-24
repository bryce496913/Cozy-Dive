import * as THREE from 'three';
import type { AssetLease, AssetLoader } from '../../assets/AssetLoader';
import type { SightCandidate } from '../../discovery/journal';
import { animateWreckExtra } from '../wreck/WreckExtraAnimation';

export const REMORA_NODE = 'Remora';
export const REMORA_SIGHT = { id: 'species:remora', label: 'Remora' } as const;
export const REMORA_TUNING = {
  /** How often (s) to look for a host that has not appeared yet. */
  search: 1,
  /** The remora's length as a share of its host's, kept within these bounds (m). */
  share: 0.11,
  min: 0.3,
  max: 0.75,
  /** Where on the back it rides: behind the middle, a little off the midline (shares of size). */
  back: -0.18,
  side: 0.14,
  reach: 7,
  cone: 0.5,
} as const;

interface Rider {
  readonly host: string;
  mesh?: THREE.Mesh;
  readonly position: THREE.Vector3;
  readonly sight: SightCandidate;
}
const shown = (o: THREE.Object3D | null): boolean => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return !!o;
};

/**
 * Remoras riding on big animals. Each host is found by its root's name once it has loaded (big
 * visitors load late, or come and go), and a remora is seated on its back where a ray cast down
 * meets the body. It rides along with no route of its own; its tail beats gently.
 */
export class RemoraRiders {
  private readonly riders: Rider[];
  private template?: THREE.Mesh;
  private lease?: AssetLease;
  private loader?: Pick<AssetLoader, 'evictUnused'>;
  private pending?: Promise<boolean>;
  private readonly materials: THREE.Material[] = [];
  private wait = 0;
  private time = 0;
  private disposed = false;
  constructor(
    private readonly world: THREE.Object3D,
    hosts: readonly string[],
    /** The scene's own list: riders are added to it as they are seated. */
    readonly sightings: SightCandidate[],
  ) {
    this.riders = hosts.map((host) => {
      const position = new THREE.Vector3();
      const rider: Rider = {
        host,
        position,
        sight: {
          ...REMORA_SIGHT,
          position,
          radius: 0.25,
          reach: REMORA_TUNING.reach,
          cone: REMORA_TUNING.cone,
          visibleFrom: () => shown(rider.mesh ?? null),
        },
      };
      return rider;
    });
  }
  load(loader: Pick<AssetLoader, 'acquire' | 'evictUnused'>): Promise<boolean> {
    return (this.pending ??= this.loadModel(loader));
  }
  private async loadModel(
    loader: Pick<AssetLoader, 'acquire' | 'evictUnused'>,
  ): Promise<boolean> {
    let lease: AssetLease;
    try {
      lease = await loader.acquire('wreckExtras');
    } catch {
      return false;
    }
    const mesh = lease.model.getObjectByName(REMORA_NODE);
    if (this.disposed || !(mesh instanceof THREE.Mesh)) {
      lease.release();
      loader.evictUnused('wreckExtras');
      return false;
    }
    this.lease = lease;
    this.loader = loader;
    this.template = mesh;
    return true;
  }
  /** Seat a remora on `host` (exposed for tests). */
  attach(rider: Rider, host: THREE.Object3D, template: THREE.Mesh): void {
    host.updateWorldMatrix(true, true);
    const inverse = host.matrixWorld.clone().invert(),
      box = new THREE.Box3(),
      part = new THREE.Box3(),
      relative = new THREE.Matrix4(),
      bodies: THREE.Mesh[] = [];
    host.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.geometry) return;
      o.geometry.computeBoundingBox();
      relative.multiplyMatrices(inverse, o.matrixWorld);
      box.union(part.copy(o.geometry.boundingBox!).applyMatrix4(relative));
      bodies.push(o);
    });
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3()),
      centre = box.getCenter(new THREE.Vector3()),
      length = Math.max(size.x, size.z);
    const z = centre.z + size.z * REMORA_TUNING.back,
      ray = new THREE.Raycaster(),
      down = new THREE.Vector3(0, -1, 0).transformDirection(host.matrixWorld);
    let x = centre.x,
      hit: THREE.Intersection | undefined;
    // A slim host (the tiger shark) is narrower there than its fins suggest: try nearer the midline
    // until there is a back to sit on.
    for (const share of [1, 0.5, 0.25, 0]) {
      x = centre.x + size.x * REMORA_TUNING.side * share;
      ray.set(host.localToWorld(new THREE.Vector3(x, box.max.y + 1, z)), down);
      hit = ray.intersectObjects(bodies, false)[0];
      if (hit) break;
    }
    const seat = hit
      ? host.worldToLocal(hit.point.clone())
      : new THREE.Vector3(x, centre.y + size.y * 0.3, z);
    const mesh = template.clone();
    const own = (m: THREE.Material) => {
      const c = m.clone();
      this.materials.push(c);
      return c;
    };
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(own)
      : own(mesh.material);
    const hostScale = host.getWorldScale(new THREE.Vector3()).x || 1;
    template.geometry.computeBoundingBox();
    const own_length = template.geometry.boundingBox!.getSize(
      new THREE.Vector3(),
    ).z;
    const wanted = THREE.MathUtils.clamp(
      length * hostScale * REMORA_TUNING.share,
      REMORA_TUNING.min,
      REMORA_TUNING.max,
    );
    mesh.name = REMORA_NODE;
    mesh.scale.setScalar(wanted / Math.max(1e-3, own_length) / hostScale);
    mesh.position.copy(seat);
    // Lean with the curve of the back; it lies along its host, head forward.
    mesh.rotation.z = -Math.atan2(seat.x - centre.x, size.y) * 0.8;
    host.add(mesh);
    rider.mesh = mesh;
    if (!this.sightings.includes(rider.sight)) this.sightings.push(rider.sight);
  }
  update(dt: number, active: boolean, reduced: boolean): void {
    if (this.disposed || !this.template) return;
    const step = Math.min(0.1, Math.max(0, dt));
    if (active && !reduced) this.time += step;
    this.wait -= step;
    if (this.wait <= 0) {
      this.wait = REMORA_TUNING.search;
      for (const r of this.riders) {
        if (r.mesh?.parent) continue;
        const host = this.world.getObjectByName(r.host);
        if (host) this.attach(r, host, this.template);
      }
    }
    for (const r of this.riders)
      if (r.mesh) {
        animateWreckExtra(r.mesh, reduced ? 0 : this.time);
        r.mesh.getWorldPosition(r.position);
      }
  }
  get riding(): number {
    return this.riders.filter((r) => r.mesh?.parent).length;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const r of this.riders) {
      r.mesh?.removeFromParent();
      const i = this.sightings.indexOf(r.sight);
      if (i !== -1) this.sightings.splice(i, 1);
    }
    this.materials.forEach((m) => m.dispose());
    this.lease?.release();
    this.loader?.evictUnused('wreckExtras');
    this.lease = undefined;
  }
}
