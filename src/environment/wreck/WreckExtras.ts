import { ENCOUNTERS } from '../../config/encounters';
import type { VisitRoll } from '../../creatures/visitRoll';
import * as THREE from 'three';
import type { AssetLease, AssetLoader } from '../../assets/AssetLoader';
import type { Vec3 } from '../../config/world';
import type { SightCandidate } from '../../discovery/journal';
import { WRECK_SIGHTS } from '../../discovery/sights';
import type { PlayerPresence } from '../../fish/FishDiverReaction';
import {
  DECK_TOP,
  SHIP,
  SHIP_POSE,
  fromShip,
  hullX,
  wreckFloor,
} from './WreckLayout';
import { animateWreckExtra, type WreckExtraState } from './WreckExtraAnimation';

/** V0.9: ten more wreck creatures, authored in Blender (`tools/art/pass110`). */
export const WRECK_EXTRA_NODES = {
  anemone: 'Plumose_Anemone',
  star: 'Sunflower_Sea_Star',
  scorpion: 'Scorpionfish',
  tiger: 'Tiger_Shark',
  batfish: 'Batfish',
  cuttlefish: 'Broadclub_Cuttlefish',
  conger: 'Conger_Eel',
  mantis: 'Peacock_Mantis_Shrimp',
  ray: 'Bluespotted_Ribbontail_Ray',
  remora: 'Remora',
} as const;
export type WreckExtraKind = Exclude<keyof typeof WRECK_EXTRA_NODES, 'remora'>;
/** The tiger shark's root name: the remora riders look for it. */
export const TIGER_SHARK_NAME = 'Tiger shark';

export const WRECK_EXTRA_TUNING = {
  /** Small animals are seen close and looked at; the shark from anywhere near. */
  reach: 3.5,
  cone: 0.5,
  /** The tiger shark's patrol round the whole ship: half-axes (m), depth, speed (m/s). */
  // Playtest: rare, and further off the wreck: a wide lap out in the murk near the walls, on the
  // visits it comes (`odds`), starting and ending at least `hidden` m from the diver.
  patrol: {
    rx: 21,
    rz: 27,
    y: 6.5,
    centreZ: -33,
    speed: 1.1,
    hidden: 20,
    odds: ENCOUNTERS.shipwreck['tiger-shark'],
  },
  /** The ray: how near the diver may come (m), its swimming speed (m/s), its arc's height. */
  ray: { flee: 2.5, speed: 1.3, arc: 0.9, settle: 1.5 },
  /** Grown batfish stand taller than the library's juvenile proportions. */
  batfishScale: 1.5,
  /**
   * The wreck's sharks are drawn large (its blacktips are 3 m, about twice life size); at 1.35 the
   * 4.1 m model is a 5.5 m tiger shark, clearly the biggest shark here, as a tiger is beside a blacktip.
   */
  tigerScale: 1.35,
  /** Conger and mantis shrimp: how near before they pull back, and how fast. */
  shy: { near: 1.6, rate: 2.2 },
} as const;
/** Where the ray rests: open sand off the reef, clear of the hull (world x, z). */
export const RAY_SPOTS: readonly (readonly [number, number])[] = [
  [12, -20],
  [13.5, -27],
  [14.5, -35],
  [12.5, -42],
  [11.5, -49],
  [-13, -17],
  [-12.5, -24],
];

/** Round footprints (x, z, radius) of the scattered scenery on the cavern floor. */
export function sceneryFootprints(root: THREE.Object3D): number[][] {
  const out: number[][] = [],
    m = new THREE.Matrix4(),
    world = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh)) return;
    o.geometry.computeBoundingSphere();
    const r = o.geometry.boundingSphere!.radius;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      world.multiplyMatrices(o.matrixWorld, m).decompose(p, q, s);
      out.push([p.x, p.z, r * Math.max(s.x, s.z)]);
    }
  });
  return out;
}
const clearOf = (
  footprints: readonly number[][],
  x: number,
  z: number,
  room: number,
) => footprints.every(([fx, fz, r]) => Math.hypot(fx - x, fz - z) > r + room);

interface Seat {
  readonly kind: WreckExtraKind;
  readonly position: Vec3;
  readonly yaw: number;
  /** Local offset of the mesh in its root (shifts the conger's head into the opening). */
  readonly shift?: number;
}
const ship = (x: number, y: number, z: number): Vec3 =>
  fromShip({ x, y, z }, { x: 0, y: 0, z: 0 });
const onSand = (x: number, z: number): Vec3 => ({
  x,
  y: wreckFloor(x, z) + 0.01,
  z,
});

/** Every fixed seat, deterministic. The shark and the ray move from theirs. */
export function wreckExtraSeats(
  footprints: readonly number[][] = [],
): readonly Seat[] {
  const edge = SHIP.half - 0.75,
    breachZ = SHIP.serviceBreach.foreZ + 0.7,
    breachY = SHIP.serviceBreach.low + 0.35,
    mantis = ship(-7.4, 0, -27.5);
  // Nudged along the hull until its patch of sand is clear of rock and growth.
  for (let i = 0; i < 24 && !clearOf(footprints, mantis.x, mantis.z, 0.6); i++)
    mantis.z += i % 2 ? -0.5 * (i + 1) : 0.5 * (i + 1);
  return [
    // Plumose anemones in a little stand along the port bulwark, one starboard.
    { kind: 'anemone', position: ship(-edge, DECK_TOP, -42.2), yaw: 0 },
    { kind: 'anemone', position: ship(-edge + 0.35, DECK_TOP, -41.5), yaw: 1 },
    { kind: 'anemone', position: ship(edge, DECK_TOP, -25.4), yaw: 2 },
    { kind: 'star', position: ship(-3.1, DECK_TOP, -29.6), yaw: 0.6 },
    // Beside the hatch coaming, where a lurking fish would wait.
    { kind: 'scorpion', position: ship(2.75, DECK_TOP, -35.2), yaw: -2.6 },
    // A little group hanging in the shade off the stern.
    { kind: 'batfish', position: ship(-1.4, 4.2, SHIP.sternZ + 3.4), yaw: 2.8 },
    { kind: 'batfish', position: ship(0.6, 4.9, SHIP.sternZ + 4.1), yaw: 3.3 },
    { kind: 'batfish', position: ship(1.9, 3.9, SHIP.sternZ + 3.0), yaw: 3.0 },
    {
      kind: 'cuttlefish',
      position: ship(0, DECK_TOP + SHIP.forecastle.rise + 2.6, -50.5),
      yaw: 0.4,
    },
    // Its head out of the service breach, its body inside the hull.
    {
      kind: 'conger',
      position: ship(hullX(breachZ, breachY) - 0.05, breachY, breachZ),
      yaw: Math.PI / 2,
      shift: -0.5,
    },
    {
      kind: 'mantis',
      position: onSand(mantis.x, mantis.z),
      yaw: 1.1,
    },
    {
      kind: 'tiger',
      position: { x: 0, y: WRECK_EXTRA_TUNING.patrol.y, z: 0 },
      yaw: 0,
    },
    {
      kind: 'ray',
      position: { x: 0, y: 0, z: 0 },
      yaw: 0.8,
    },
  ];
}

/**
 * The tiger shark's visits: away and hidden, or on one lap round the ship. A lap starts at the point
 * of its route farthest from the diver and goes on until it is out of their sight again.
 */
export class TigerPass {
  passing = false;
  readonly position: Vec3 = { x: 0, y: 0, z: 0 };
  yaw = 0;
  /** Where on its route it is (rad), which way round, and how far round it has come. */
  private angle = -Math.PI / 2;
  private dir = 1;
  private turned = 0;
  private wait = Infinity;
  private roll?: VisitRoll;
  constructor() {
    this.place();
  }
  /** The diver has entered the wreck: it is away; this visit decides if it comes. */
  arrive(roll: VisitRoll): void {
    this.roll = roll;
    this.passing = false;
    this.wait = roll.first(WRECK_EXTRA_TUNING.patrol.odds);
  }
  /** Begin a lap now. */
  begin(eye: Readonly<Vec3>): void {
    let best = -1,
      start = 0;
    for (let i = 0; i < 48; i++) {
      this.angle = (i / 48) * Math.PI * 2;
      this.place();
      const d = this.from(eye);
      if (d > best) {
        best = d;
        start = this.angle;
      }
    }
    this.angle = start;
    this.turned = 0;
    this.dir = (this.roll?.between([0, 1]) ?? 0) < 0.5 ? 1 : -1;
    this.passing = true;
    this.place();
  }
  private from(eye: Readonly<Vec3>): number {
    const p = this.position;
    return Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
  }
  private place(): void {
    const { rx, rz, y, centreZ } = WRECK_EXTRA_TUNING.patrol,
      a = this.angle,
      p = this.position;
    p.x = rx * Math.cos(a);
    p.y = y + 0.8 * Math.sin(a * 2);
    p.z = centreZ + rz * Math.sin(a);
    // Heading along the curve (+z is the model's forward).
    this.yaw = Math.atan2(
      -this.dir * rx * Math.sin(a),
      this.dir * rz * Math.cos(a),
    );
  }
  update(dt: number, eye: Readonly<Vec3>): void {
    if (!(dt > 0)) return;
    const { rx, rz, speed, hidden, odds } = WRECK_EXTRA_TUNING.patrol;
    if (!this.passing) {
      this.wait -= dt;
      if (this.wait <= 0) this.begin(eye);
      return;
    }
    // A steady speed along the ellipse.
    const step =
      (speed * dt) /
      Math.hypot(rx * Math.sin(this.angle), rz * Math.cos(this.angle));
    this.angle += this.dir * step;
    this.turned += step;
    this.place();
    if (this.turned >= Math.PI && this.from(eye) >= hidden) {
      this.passing = false;
      this.wait = this.roll?.again(odds) ?? Infinity;
    }
  }
}

/** The ray: resting until the diver comes close, then a short swim to the next patch of sand. */
export class RayRest {
  spot = 0;
  /** 0 resting; 0..1 along its swim. */
  progress = 0;
  swimming = false;
  readonly position: Vec3;
  yaw = 0.8;
  private from: Vec3 = { x: 0, y: 0, z: 0 };
  private to: Vec3 = { x: 0, y: 0, z: 0 };
  private length = 1;
  settle = 1;
  constructor(
    readonly spots: readonly (readonly [number, number])[] = RAY_SPOTS,
  ) {
    this.position = onSand(spots[0][0], spots[0][1]);
  }
  update(dt: number, eye?: Readonly<Vec3>): void {
    const t = WRECK_EXTRA_TUNING.ray;
    if (!this.swimming) {
      this.settle = Math.min(1, this.settle + dt / t.settle);
      if (
        eye &&
        Math.hypot(
          eye.x - this.position.x,
          eye.y - this.position.y,
          eye.z - this.position.z,
        ) < t.flee
      ) {
        // The nearest other resting place that lies away from the diver.
        let best = this.spot,
          near = Infinity;
        this.spots.forEach(([x, z], i) => {
          const d = Math.hypot(this.position.x - x, this.position.z - z),
            clear = Math.hypot(eye.x - x, eye.z - z) > t.flee * 3;
          if (i !== this.spot && clear && d < near) {
            near = d;
            best = i;
          }
        });
        this.spot = best;
        this.from = { ...this.position };
        this.to = onSand(this.spots[best][0], this.spots[best][1]);
        this.length = Math.hypot(
          this.to.x - this.from.x,
          this.to.z - this.from.z,
        );
        this.yaw = Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z);
        this.progress = 0;
        this.swimming = true;
      }
      return;
    }
    this.settle = Math.max(0, this.settle - dt / 0.4);
    this.progress = Math.min(1, this.progress + (dt * t.speed) / this.length);
    const s = this.progress,
      e = s * s * (3 - 2 * s);
    this.position.x = this.from.x + (this.to.x - this.from.x) * e;
    this.position.z = this.from.z + (this.to.z - this.from.z) * e;
    this.position.y =
      wreckFloor(this.position.x, this.position.z) +
      0.01 +
      t.arc * Math.sin(s * Math.PI);
    if (s >= 1) this.swimming = false;
  }
}

interface Animal {
  readonly seat: Seat;
  readonly root: THREE.Group;
  mesh?: THREE.Mesh;
  readonly sight: SightCandidate & { position: Vec3 };
  readonly state: WreckExtraState;
  readonly phase: number;
}
const SIGHT: Record<WreckExtraKind, { id: string; label: string }> = {
  anemone: WRECK_SIGHTS.anemone,
  star: WRECK_SIGHTS.sunflower,
  scorpion: WRECK_SIGHTS.scorpionfish,
  tiger: WRECK_SIGHTS.tiger,
  batfish: WRECK_SIGHTS.batfish,
  cuttlefish: WRECK_SIGHTS.cuttlefish,
  conger: WRECK_SIGHTS.conger,
  mantis: WRECK_SIGHTS.mantis,
  ray: WRECK_SIGHTS.ribbontail,
};

/** Thirteen animals (ten species, the remora rides the shark) from one shared lease. */
export class WreckExtras {
  readonly root = new THREE.Group();
  readonly sightings: SightCandidate[] = [];
  readonly ray: RayRest;
  readonly tiger = new TigerPass();
  /** Until the diver is here, the tiger shark shows, so the wreck's warm-up draws it. */
  private begun = false;
  private readonly animals: Animal[] = [];
  private readonly shipRotation = new THREE.Quaternion().setFromRotationMatrix(
    SHIP_POSE,
  );
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private lease?: AssetLease;
  private loader?: Pick<AssetLoader, 'evictUnused'>;
  private pending?: Promise<boolean>;
  private readonly materials: THREE.Material[] = [];
  private disposed = false;
  private time = 0;
  /** `scenery`: the cavern's floor dressing, which the sand dwellers keep clear of. */
  constructor(scenery?: THREE.Object3D) {
    this.root.name = 'Wreck extra creatures';
    const footprints = scenery ? sceneryFootprints(scenery) : [];
    const spots = RAY_SPOTS.filter(([x, z]) => clearOf(footprints, x, z, 1));
    this.ray = new RayRest(spots.length >= 2 ? spots : RAY_SPOTS);
    wreckExtraSeats(footprints).forEach((seat, i) => {
      const root = new THREE.Group();
      root.name = seat.kind === 'tiger' ? TIGER_SHARK_NAME : seat.kind;
      root.visible = false;
      if (seat.kind === 'batfish')
        root.scale.setScalar(WRECK_EXTRA_TUNING.batfishScale);
      if (seat.kind === 'tiger')
        root.scale.setScalar(WRECK_EXTRA_TUNING.tigerScale);
      this.root.add(root);
      const big = seat.kind === 'tiger';
      const sight: Animal['sight'] = {
        ...SIGHT[seat.kind],
        position: { ...seat.position },
        radius: big ? 2 : 0.2,
        ...(big
          ? {}
          : { reach: WRECK_EXTRA_TUNING.reach, cone: WRECK_EXTRA_TUNING.cone }),
      };
      this.animals.push({
        seat,
        root,
        sight,
        state: { retreat: 0, effort: 1 },
        phase: i * 1.7,
      });
    });
    this.pose(0, undefined);
  }
  /** The diver has entered the wreck: `roll` decides whether the tiger shark comes. */
  arrive(roll: VisitRoll): void {
    this.tiger.arrive(roll);
  }
  load(loader: Pick<AssetLoader, 'acquire' | 'evictUnused'>): Promise<boolean> {
    return (this.pending ??= this.loadModels(loader));
  }
  private async loadModels(
    loader: Pick<AssetLoader, 'acquire' | 'evictUnused'>,
  ): Promise<boolean> {
    let lease: AssetLease;
    try {
      lease = await loader.acquire('wreckExtras');
    } catch {
      return false;
    }
    if (
      this.disposed ||
      Object.values(WRECK_EXTRA_NODES).some(
        (n) => !(lease.model.getObjectByName(n) instanceof THREE.Mesh),
      )
    ) {
      lease.release();
      loader.evictUnused('wreckExtras');
      return false;
    }
    this.lease = lease;
    this.loader = loader;
    for (const a of this.animals) {
      const source = lease.model.getObjectByName(
        WRECK_EXTRA_NODES[a.seat.kind],
      ) as THREE.Mesh;
      const mesh = source.clone();
      mesh.position.set(0, 0, a.seat.shift ?? 0);
      mesh.quaternion.identity();
      mesh.scale.setScalar(1);
      const own = (m: THREE.Material) => {
        const c = m.clone();
        this.materials.push(c);
        return c;
      };
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(own)
        : own(mesh.material);
      a.root.add(mesh);
      a.mesh = mesh;
      a.root.visible = true;
      this.sightings.push(a.sight);
    }
    this.update(0, false, false);
    return true;
  }
  /** Where everything is at the current time; the ray and the shy animals react to `eye`. */
  private pose(dt: number, eye: Readonly<Vec3> | undefined): void {
    const shy = WRECK_EXTRA_TUNING.shy;
    for (const a of this.animals) {
      const { seat, root, sight, state } = a,
        t = this.time + a.phase;
      let yaw = seat.yaw;
      const p = sight.position;
      p.x = seat.position.x;
      p.y = seat.position.y;
      p.z = seat.position.z;
      switch (seat.kind) {
        case 'tiger':
          Object.assign(p, this.tiger.position);
          root.rotation.set(
            0,
            this.tiger.yaw,
            -0.12 * Math.cos(this.time * 0.2),
          );
          root.position.set(p.x, p.y, p.z);
          // Between passes it is gone: hidden, and its sighting parked far below the world.
          root.visible =
            a.mesh !== undefined && (this.tiger.passing || !this.begun);
          if (!this.tiger.passing) p.y = -1000;
          continue;
        case 'ray':
          p.x = this.ray.position.x;
          p.y = this.ray.position.y;
          p.z = this.ray.position.z;
          yaw = this.ray.yaw;
          state.settle = this.ray.settle;
          state.effort = this.ray.swimming ? 2 : 1;
          root.position.set(p.x, p.y, p.z);
          root.rotation.set(0, yaw, 0);
          continue;
        case 'batfish':
          p.y += 0.25 * Math.sin(t * 0.35);
          yaw += 0.35 * Math.sin(t * 0.11);
          break;
        case 'cuttlefish':
          p.x += 1.1 * Math.sin(t * 0.09);
          p.z += 0.7 * Math.sin(t * 0.13);
          p.y += 0.3 * Math.sin(t * 0.21);
          yaw += 0.6 * Math.sin(t * 0.09 + 0.8);
          break;
        case 'star':
          // Creeping, a few centimetres a minute, back and forth across its patch of deck.
          p.x += 0.25 * Math.sin(t * 0.02);
          yaw += 0.4 * Math.sin(t * 0.02);
          break;
        case 'conger':
        case 'mantis': {
          const near =
            !!eye &&
            Math.hypot(eye.x - p.x, eye.y - p.y, eye.z - p.z) < shy.near;
          state.retreat +=
            ((near ? 1 : 0) - state.retreat) * (1 - Math.exp(-shy.rate * dt));
          break;
        }
      }
      root.position.set(p.x, p.y, p.z);
      this.turn.setFromAxisAngle(this.up, yaw);
      root.quaternion.copy(this.shipRotation).multiply(this.turn);
    }
  }
  update(
    dt: number,
    active: boolean,
    reduced: boolean,
    player?: PlayerPresence,
  ): void {
    if (this.disposed) return;
    const step = Math.min(0.1, Math.max(0, dt));
    const eye = active ? player?.position : undefined;
    if (active && player) {
      this.begun = true;
      this.tiger.update(step * (reduced ? 0.5 : 1), player.position);
    }
    if (active && !reduced) {
      this.time += step;
      this.ray.update(step, eye);
    }
    this.pose(reduced ? 0 : step, reduced ? undefined : eye);
    for (const a of this.animals)
      if (a.mesh)
        animateWreckExtra(a.mesh, reduced ? 0 : this.time + a.phase, a.state);
  }
  get loaded(): boolean {
    return !!this.lease;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sightings.length = 0;
    this.root.removeFromParent();
    this.root.clear();
    this.materials.forEach((m) => m.dispose());
    this.lease?.release();
    this.loader?.evictUnused('wreckExtras');
    this.lease = undefined;
  }
}
