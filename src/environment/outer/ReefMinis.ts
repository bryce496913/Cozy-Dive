import { SmallCreatureDetail } from '../../rendering/CreatureDetail';
import * as THREE from 'three';
import type { AssetLease, AssetLoader } from '../../assets/AssetLoader';
import type { SightCandidate } from '../../discovery/journal';
import { OUTER_SIGHTS } from '../../discovery/sights';
import type { Sight } from '../../discovery/sights';
import type { PlayerPresence } from '../../fish/FishDiverReaction';
import type { Vec3 } from '../../config/world';
import type { DrawnScenery } from '../../discovery/DrawnScenery';
import { OUTER } from '../../config/passage';
import { creatureStroke } from '../creatureStroke';
import type { ReefPlacement } from './OuterReefLayout';
import { seabedHeight } from './OuterTerrain';

/**
 * V0.8 Pass 101: the outer reef's four rare miniatures. Each lives in one stable microhabitat
 * of the existing reef (nothing is added to the reef itself and nothing spawns at random):
 *
 * - a **pair of harlequin shrimp** (Hymenocera picta) sharing an open ledge of a plate
 *   coral, stepping now and then and waving their petal claws;
 * - an **ornate ghost pipefish** (Solenostomus paradoxus) hovering head-down in front of a sea
 *   fan, swaying with it;
 * - a **hairy frogfish** (Antennarius striatus) by a patch of rubble, shuffling slowly on its fins
 *   and now and then flicking its lure;
 * - a **mimic octopus** (Thaumoctopus mimicus) at a sandy margin with its burrow: out most of the
 *   time, now and then taking a flatfish or lionfish posture, and slipping into its burrow for a
 *   short while on a fixed cycle (never a rare chance).
 *
 * The homes come from the reef's own layout in a stable order, near four quiet corners of the reef
 * top inside the glass, well apart, and away from the day octopus's den. All of them are small
 * and only count as seen close up, looked at directly, so the dense water never needs clearing.
 * The models are the canonical `reefMinis` library nodes the album and the aquarium use.
 */
export type ReefMiniKind = 'harlequin' | 'pipefish' | 'frogfish' | 'mimic';
export const REEF_MINI_NODES: Readonly<Record<ReefMiniKind, string>> = {
  harlequin: 'Harlequin_Shrimp',
  pipefish: 'Ghost_Pipefish',
  frogfish: 'Hairy_Frogfish',
  mimic: 'Mimic_Octopus',
};
const SIGHT: Readonly<Record<ReefMiniKind, Sight>> = {
  harlequin: OUTER_SIGHTS.harlequinShrimp,
  pipefish: OUTER_SIGHTS.ghostPipefish,
  frogfish: OUTER_SIGHTS.hairyFrogfish,
  mimic: OUTER_SIGHTS.mimicOctopus,
};
/** Tuning (m, s, rad). */
export const REEF_MINI_TUNING = {
  /** Where each lives: the home nearest each of these reef-top points (x, z). */
  anchors: {
    harlequin: { x: -12, z: -40 },
    pipefish: { x: 9, z: -47 },
    frogfish: { x: -3, z: -53 },
    mimic: { x: 13, z: -38 },
  },
  /** The day octopus's den is near here: the mimic keeps well clear of it. */
  dayOctopus: { x: -4, z: -44, clearance: 7 },
  /** Homes keep at least this far apart. */
  spacing: 5,
  /** Sighted only from this close (m, from the eye), within this half-angle of the view. */
  reach: 2.4,
  cone: 0.4,
  /** The diver this close makes them still, hide or (octopus) slip into its burrow. */
  shy: 0.9,
  /** The octopus's cycle: out for `out` s, then in its burrow for `hidden` s. */
  burrow: { out: 52, hidden: 14 },
  /** Its mimicry: a posture every `every` s, held about `hold` s. */
  mimicry: { every: 17, hold: 5 },
} as const;

export interface ReefMiniHome {
  readonly kind: ReefMiniKind;
  /** The reef piece it lives by (stable). */
  readonly source: {
    readonly family: ReefPlacement['family'];
    readonly index: number;
  };
  readonly position: Readonly<Vec3>;
  /** Heading (rad about +Y) its head points. */
  readonly yaw: number;
  /** Where to look from: a clear spot a little above and in front of it. */
  readonly view: Readonly<Vec3>;
}

/** Height (m) of the drawn sand's ripples above the terrain function. */
export const SAND_LIFT = 0.02;
/** Where the harlequin shrimp's mate stands beside it (m). */
const MATE = { x: 0.09, z: -0.03 } as const;
/** Directions sand is looked for in: towards the open water first. */
const TOWARDS_OPEN = [0, 0.7, -0.7, 1.4, -1.4] as const;
/**
 * Playtest: the narrower reef left no open sand on the open-water side of any seagrass patch far
 * from the day octopus, so the mimic also looks all the way round its patch.
 */
const ALL_ROUND = [...TOWARDS_OPEN, 2.1, -2.1, 2.8, -2.8, Math.PI] as const;
/** The reef top inside the glass, away from its edges (where the swimmer explores). */
function inside(p: Readonly<Vec3>): boolean {
  const g = OUTER.glass;
  return (
    Math.abs(p.x) < OUTER.reach.halfWidth - 3 &&
    p.z > g.z + 3 &&
    p.z < OUTER.cliffZ - 4
  );
}
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** Whether a point is inside the reef's solid hulls. */
type Blocked = (x: number, y: number, z: number) => boolean;
/**
 * A clear spot to look from: the first of eight directions round the animal (towards the open
 * water first) where the reef stays well below the eye along the whole line of sight. `sees` may
 * also ask the reef as drawn.
 */
function viewOf(
  at: Readonly<Vec3>,
  lift: number,
  blocked: Blocked,
  sees: (eye: Readonly<Vec3>) => boolean = () => true,
): Vec3 | undefined {
  // Lower and nearer first; the eye may rise (looking down into the reef) while the animal
  // stays well within reach.
  for (const [d, rise] of [
    [1.1, 0],
    [1.5, 0],
    [1.1, 0.5],
    [1.5, 0.5],
    [1.2, 1],
    [1.4, 1.4],
  ] as const)
    for (const a of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const v = {
        x: at.x + Math.sin(a) * d,
        y: at.y + lift + rise,
        z: at.z + Math.cos(a) * d,
      };
      if (Math.hypot(d, lift + rise) > REEF_MINI_TUNING.reach - 0.3) continue;
      if (!inside(v)) continue;
      let clear = true;
      for (const u of [0.35, 0.6, 0.85, 1]) {
        const x = at.x + (v.x - at.x) * u,
          z = at.z + (v.z - at.z) * u,
          y = at.y + (v.y - at.y) * u;
        // The line of sight through open water, and room for the swimmer at the eye.
        if (
          blocked(x, y, z) ||
          (u === 1 && (blocked(x, y - 0.3, z) || blocked(x, y + 0.3, z)))
        ) {
          clear = false;
          break;
        }
      }
      if (clear && sees(v)) return v;
    }
  return undefined;
}

/**
 * The four homes from the reef's layout alone (pure; no WebGL). `placements` are the reef's
 * pieces as drawn (seated on the rocks).
 */
export function reefMiniHomes(
  placements: readonly ReefPlacement[],
  /** Whether a point is inside the reef's solid hulls (the scene's collision; none if absent). */
  blocked: Blocked = () => false,
): Readonly<Record<ReefMiniKind, ReefMiniHome>> {
  const t = REEF_MINI_TUNING,
    taken: Vec3[] = [];
  /** Plants that would screen an animal on the sand from view. */
  const screened = (p: { x: number; z: number }) =>
    placements.some(
      (q) =>
        (q.family === 'grass' || q.family === 'blade') &&
        flat(q.position, p) < 1.2,
    );
  // Towards the open water (the tunnel side, +z), where the swimmer comes from.
  const out = (p: Readonly<Vec3>, r: number, angle = 0) => ({
    x: p.x + Math.sin(angle) * r,
    z: p.z + Math.cos(angle) * r,
  });
  /**
   * Open sand: clear of every rock and coral by more than its own drawn size (their hulls are
   * smaller than the rock as drawn), not under the reef and not screened by seagrass.
   */
  const solid = placements.filter(
    (q) =>
      q.family === 'rock' ||
      q.family === 'backdrop' ||
      q.family === 'massive' ||
      q.family === 'branching' ||
      q.family === 'plate',
  );
  const open = (q: { x: number; z: number }) => {
    const y = seabedHeight(q.x, q.z);
    return (
      !screened(q) &&
      solid.every(
        (o) => flat(o.position, q) > 0.8 + 1.1 * Math.max(o.scale.x, o.scale.z),
      ) &&
      ![0.05, 0.5, 1.2].some((h) => blocked(q.x, y + h, q.z))
    );
  };
  /** Open sand stepping out from `p` (towards the open water), within a few metres. */
  const sandBeside = (p: Readonly<Vec3>, from = 0.9, all = false) => {
    for (const angle of all ? ALL_ROUND : TOWARDS_OPEN)
      for (let r = from; r < 4; r += 0.25) {
        const q = out(p, r, angle);
        if (open(q)) return q;
      }
    return undefined;
  };
  /**
   * The home by the suitable piece nearest the kind's anchor: `locate` places the animal by a
   * piece (or rejects it); a home also needs a clear viewing spot and room from the others.
   */
  const pick = (
    kind: ReefMiniKind,
    families: readonly ReefPlacement['family'][],
    lift: number,
    locate: (p: ReefPlacement) => { at: Vec3; yaw: number } | undefined,
  ): ReefMiniHome => {
    const a = t.anchors[kind];
    const order = placements
      .map((p, index) => ({ p, index }))
      .filter(({ p }) => families.includes(p.family) && inside(p.position))
      .sort((x, y) => flat(x.p.position, a) - flat(y.p.position, a));
    for (const { p, index } of order) {
      const found = locate(p);
      if (!found || taken.some((q) => flat(q, found.at) < t.spacing)) continue;
      const view = viewOf(found.at, lift, blocked);
      if (!view) continue;
      taken.push(found.at);
      return {
        kind,
        source: { family: p.family, index },
        position: found.at,
        yaw: found.yaw,
        view,
      };
    }
    throw Error(`No reef home for the ${kind}`);
  };
  // The drawn sand (with its ripples) lies a little above the terrain function: rest on it.
  const onSand = (q: { x: number; z: number }) => ({
    ...q,
    y: seabedHeight(q.x, q.z) + SAND_LIFT,
  });
  // Harlequin shrimp: on the rock head a plate coral grows from, close in under its shelf (the
  // plates all stand on rocks), not screened by seagrass.
  const harlequin = pick('harlequin', ['plate'], 0.55, (p) => {
    const under = out(p.position, 0.16 * p.scale.x);
    return screened(under)
      ? undefined
      : { at: { ...under, y: p.position.y }, yaw: Math.PI };
  });
  // Ghost pipefish: in front of a sea fan's face, half-way up, head down.
  const pipefish = pick('pipefish', ['fan'], 0.15, (p) => ({
    at: { ...out(p.position, 0.14, p.yaw), y: p.position.y + 0.45 * p.scale.y },
    yaw: p.yaw,
  }));
  // Hairy frogfish: on the sand beside rubble.
  const frogfish = pick('frogfish', ['rubble', 'shell'], 0.6, (p) => {
    const sand = sandBeside(p.position, 0.3);
    return sand && flat(sand, p.position) < 1.2
      ? { at: onSand(sand), yaw: 0.4 }
      : undefined;
  });
  // Mimic octopus: on open sand at the edge of a seagrass patch, far from the day octopus.
  const d = t.dayOctopus;
  const mimic = pick('mimic', ['grass', 'blade'], 0.8, (p) => {
    const sand =
      flat(p.position, d) > d.clearance
        ? sandBeside(p.position, 0.9, true)
        : undefined;
    return sand ? { at: onSand(sand), yaw: -0.6 } : undefined;
  });
  return { harlequin, pipefish, frogfish, mimic };
}

/** The octopus's burrow cycle at time `t` (s): 0 out .. 1 in its burrow. */
export function burrowAt(t: number): number {
  const { out, hidden } = REEF_MINI_TUNING.burrow,
    phase = t % (out + hidden),
    ease = 2;
  if (phase < out - ease) return 0;
  if (phase < out) return (phase - (out - ease)) / ease;
  if (phase < out + hidden - ease) return 1;
  return 1 - (phase - (out + hidden - ease)) / ease;
}
/** Its mimicry posture at `t`: which (0 flatfish, 1 lionfish) and how far (0..1). */
export function mimicryAt(t: number): { posture: 0 | 1; amount: number } {
  const { every, hold } = REEF_MINI_TUNING.mimicry,
    n = Math.floor(t / every),
    phase = t - n * every,
    amount = phase < hold ? Math.sin((phase / hold) * Math.PI) : 0;
  return { posture: (n % 2) as 0 | 1, amount: Math.min(1, amount * 1.6) };
}

interface Animal {
  readonly kind: ReefMiniKind;
  readonly pose: THREE.Group;
  readonly origin: THREE.Vector3;
  yaw: number;
  /** The lean of what it stands on (its own frame's up, from world up). */
  readonly tilt: THREE.Quaternion;
  readonly sight: SightCandidate & { position: Vec3 };
  meshes: THREE.Mesh[];
  shy: number;
  /** Its own movement time: it stops while the diver is close (frame-rate independent). */
  progress: number;
}

/** Owner of the four animals' scene objects, behaviour and sighting candidates. */
export class ReefMinis {
  readonly detail = new SmallCreatureDetail();
  readonly root = new THREE.Group();
  homes: Readonly<Record<ReefMiniKind, ReefMiniHome>>;
  /** Sighting candidates (once the models are shown), updated in place. */
  readonly sightings: SightCandidate[] = [];
  private readonly animals: Animal[] = [];
  private lease?: AssetLease;
  private loader?: Pick<AssetLoader, 'evictUnused'>;
  private disposed = false;
  private time = 0;
  /** The second shrimp of the pair (a clone of the first). */
  private readonly partner: THREE.Group;
  private readonly morphs = new Map<
    THREE.Mesh,
    { left: number; right: number; flat?: number; lion?: number }
  >();

  constructor(
    private readonly placements: readonly ReefPlacement[],
    private readonly blocked: Blocked = () => false,
  ) {
    this.root.name = 'Outer reef rare miniatures';
    this.homes = reefMiniHomes(placements, blocked);
    for (const kind of Object.keys(REEF_MINI_NODES) as ReefMiniKind[]) {
      const h = this.homes[kind],
        pose = new THREE.Group();
      pose.name = REEF_MINI_NODES[kind];
      pose.visible = false;
      this.root.add(pose);
      this.animals.push({
        kind,
        pose,
        origin: new THREE.Vector3(h.position.x, h.position.y, h.position.z),
        yaw: h.yaw,
        tilt: new THREE.Quaternion(),
        sight: {
          id: SIGHT[kind].id,
          label: SIGHT[kind].label,
          position: { ...h.position },
          radius: kind === 'mimic' ? 0.25 : 0.08,
          reach: REEF_MINI_TUNING.reach,
          cone: REEF_MINI_TUNING.cone,
        },
        meshes: [],
        shy: 0,
        progress: 0,
      });
    }
    this.partner = new THREE.Group();
    this.partner.name = 'Harlequin_Shrimp_Partner';
    this.partner.visible = false;
    this.root.add(this.partner);
    this.pose(false);
  }
  /**
   * Astra A11B: seat the pair and the pipefish by the reef as it is drawn. The layout's homes put
   * the shrimp at the plate coral's foot, under a shelf that hid them, and the pipefish against
   * whichever side of its fan the rock was on. The shrimp now share an open ledge of a plate, the
   * lowest there is with a clear view; the pipefish hangs on the fan's open side. Without a
   * better seat each keeps its home. `around` gives the scenery as drawn from beside a point.
   * Initialization only.
   */
  *settle(around: (at: Readonly<Vec3>) => DrawnScenery): Generator<void, void> {
    const { blocked } = this,
      up = new THREE.Vector3(0, 1, 0),
      home = (kind: ReefMiniKind) => this.homes[kind].position,
      near = (family: ReefPlacement['family'], at: Readonly<Vec3>) =>
        this.placements
          .map((p, index) => ({ p, index }))
          .filter(({ p }) => p.family === family && flat(p.position, at) < 6)
          .sort((a, b) => flat(a.p.position, at) - flat(b.p.position, at)),
      free = (kind: ReefMiniKind, at: Readonly<Vec3>) =>
        inside(at) &&
        (Object.keys(this.homes) as ReefMiniKind[]).every(
          (k) =>
            k === kind ||
            flat(this.homes[k].position, at) >= REEF_MINI_TUNING.spacing,
        );
    const move = (
      kind: ReefMiniKind,
      source: ReefMiniHome['source'],
      at: Vec3,
      yaw: number,
      view: Vec3,
    ) => {
      const a = this.animals.find((x) => x.kind === kind)!;
      this.homes = {
        ...this.homes,
        [kind]: { kind, source, position: at, yaw, view },
      };
      a.origin.set(at.x, at.y, at.z);
      a.yaw = yaw;
      return a;
    };
    /** A piece as it is drawn: leaning with its rock where it was attached to one. */
    const drawn = (p: ReefPlacement) =>
      p.attached
        ? new THREE.Matrix4().fromArray(p.attached)
        : new THREE.Matrix4().compose(
            new THREE.Vector3(p.position.x, p.position.y, p.position.z),
            new THREE.Quaternion().setFromAxisAngle(up, p.yaw),
            new THREE.Vector3(p.scale.x, p.scale.y, p.scale.z),
          );
    const shrimp = function* (this: void): Generator<void, void> {
      for (const { p, index } of near('plate', home('harlequin'))) {
        yield;
        const seats: { at: THREE.Vector3; n: THREE.Vector3; yaw: number }[] =
            [],
          matrix = drawn(p),
          scenery = around(p.position),
          top = new THREE.Vector3();
        for (let i = 0; i < 16; i++)
          for (const r of [0.5, 0.42, 0.34, 0.26]) {
            yield;
            const a = (i * Math.PI) / 8;
            top.set(Math.sin(a) * r, 0.3, Math.cos(a) * r).applyMatrix4(matrix);
            top.y += 0.6;
            const hit = scenery.below(top, 1.6);
            if (
              !hit ||
              !hit.name.includes('plate') ||
              hit.normal.y < 0.85 ||
              !free('harlequin', hit.point)
            )
              continue;
            // Room on the same ledge for its mate, and level under both.
            const mate = scenery.below(
              { x: hit.point.x + MATE.x, y: top.y, z: hit.point.z + MATE.z },
              1.6,
            );
            if (
              !mate?.name.includes('plate') ||
              Math.abs(mate.point.y - hit.point.y) > 0.05
            )
              continue;
            seats.push({
              at: hit.point,
              n: hit.normal.normalize(),
              yaw: Math.atan2(
                hit.point.x - p.position.x,
                hit.point.z - p.position.z,
              ),
            });
          }
        seats.sort((a, b) => a.at.y - b.at.y);
        for (const { at, n, yaw } of seats) {
          yield;
          const view = viewOf(at, 0.4, blocked, (eye) =>
            [0, 1].every((k) =>
              scenery.clear(eye, {
                x: at.x + k * MATE.x,
                y: at.y + 0.04,
                z: at.z + k * MATE.z,
              }),
            ),
          );
          if (!view) continue;
          move(
            'harlequin',
            { family: 'plate', index },
            { x: at.x, y: at.y, z: at.z },
            yaw,
            view,
          ).tilt.setFromUnitVectors(up, n);
          return;
        }
      }
    };
    const pipefish = function* (this: void): Generator<void, void> {
      const middle = new THREE.Vector3(),
        face = new THREE.Vector3();
      for (const { p, index } of near('fan', home('pipefish'))) {
        const matrix = drawn(p),
          scenery = around(p.position);
        for (const height of [0.5, 0.62, 0.38])
          for (const off of [0.14, 0.2, 0.28])
            for (const side of [1, -1]) {
              yield;
              face.set(0, 0, side).transformDirection(matrix);
              middle
                .set(0, height, 0)
                .applyMatrix4(matrix)
                .addScaledVector(face, off);
              const at = { x: middle.x, y: middle.y, z: middle.z };
              if (!free('pipefish', at)) continue;
              const view = viewOf(at, 0.15, blocked, (eye) => {
                // From its own side of the fan, so that it shows against it.
                const out =
                  (eye.x - at.x) * face.x +
                  (eye.y - at.y) * face.y +
                  (eye.z - at.z) * face.z;
                return (
                  out > 0.6 &&
                  [-0.07, 0, 0.07].every((dy) =>
                    scenery.clear(eye, { ...at, y: at.y + dy }),
                  )
                );
              });
              if (!view) continue;
              // Side on to whoever looks from there: end on it is as thin as a branch.
              move(
                'pipefish',
                { family: 'fan', index },
                at,
                Math.atan2(view.x - at.x, view.z - at.z) + Math.PI / 2,
                view,
              );
              return;
            }
      }
    };
    yield* shrimp();
    yield* pipefish();
    this.pose(false);
  }
  /** Show the canonical models (once). Resolves false if the library is unavailable. */
  async load(
    loader: Pick<AssetLoader, 'acquire' | 'evictUnused'>,
  ): Promise<boolean> {
    if (this.lease || this.disposed) return !!this.lease;
    let lease: AssetLease;
    try {
      lease = await loader.acquire('reefMinis');
    } catch {
      return false;
    }
    if (this.disposed) {
      lease.release();
      loader.evictUnused('reefMinis');
      return false;
    }
    this.lease = lease;
    this.loader = loader;
    for (const a of this.animals) {
      const node = lease.model.getObjectByName(REEF_MINI_NODES[a.kind]);
      if (!(node instanceof THREE.Mesh)) continue;
      node.removeFromParent();
      node.position.set(0, 0, 0);
      node.quaternion.identity();
      node.scale.setScalar(1);
      a.pose.add(node);
      a.meshes = [node];
      if (a.kind === 'harlequin') {
        // Its mate: the same model (shared geometry and material), its own morph weights.
        const mate = node.clone();
        mate.morphTargetInfluences = node.morphTargetInfluences?.slice();
        this.partner.add(mate);
        this.partner.visible = true;
        a.meshes.push(mate);
      }
      for (const m of a.meshes) {
        this.detail.add(m);
        const k = m.morphTargetDictionary;
        if (k?.Stroke_Left === undefined || k.Stroke_Right === undefined)
          continue;
        this.morphs.set(m, {
          left: k.Stroke_Left,
          right: k.Stroke_Right,
          flat: k.Mimic_Flatfish,
          lion: k.Mimic_Lionfish,
        });
      }
      a.pose.visible = true;
      this.sightings.push(a.sight);
    }
    this.pose(false);
    return true;
  }
  /**
   * Advance by `dt` active seconds. Paused, nothing is called. Reduced motion keeps them still in
   * their resting poses (the octopus stays out, with no postures).
   */
  update(dt: number, reduced: boolean, player?: PlayerPresence): void {
    if (this.disposed || !(dt > 0)) return;
    const step = Math.min(dt, 0.1);
    if (!reduced) this.time += step;
    for (const a of this.animals) {
      const p = a.sight.position,
        near =
          !!player?.active &&
          Math.hypot(
            player.position.x - p.x,
            player.position.y - p.y,
            player.position.z - p.z,
          ) < REEF_MINI_TUNING.shy;
      a.shy += ((near ? 1 : 0) - a.shy) * Math.min(1, step * 1.5);
      if (!reduced) a.progress += step * (1 - a.shy);
    }
    this.pose(reduced);
  }
  private readonly offset = new THREE.Vector3();
  private pose(reduced: boolean): void {
    const t = this.time,
      move = reduced ? 0 : 1;
    for (const a of this.animals) {
      let stroke = 0,
        lift = 0,
        pitch = 0,
        turn = 0,
        squash = 1,
        flatW = 0,
        lionW = 0;
      this.offset.set(0, 0, 0);
      switch (a.kind) {
        case 'harlequin': {
          // Small deliberate steps now and then; claws waving slowly. Shy: they hold still.
          const s = a.progress,
            step = Math.max(0, Math.sin(s * 0.35)) ** 6;
          this.offset.set(0.02 * Math.sin(s * 0.07), 0, 0.015 * step);
          stroke = move * (1 - a.shy) * 0.6 * Math.sin(t * 1.3);
          turn = 0.25 * Math.sin(t * 0.05);
          break;
        }
        case 'pipefish': {
          // Hovering head-down, swaying with the fan; it turns its side to a close diver.
          pitch = -1.25;
          this.offset.set(
            0.012 * Math.sin(t * 0.6),
            0.008 * Math.sin(t * 0.45),
            0,
          );
          stroke = move * 0.5 * Math.sin(t * 0.6);
          turn = 0.6 * a.shy;
          break;
        }
        case 'frogfish': {
          // A slow shuffle on its fins along a short path, a pause, and back; frozen when shy.
          const s = a.progress,
            walk = Math.sin(s * 0.03);
          this.offset.set(0.12 * walk, 0, 0.05 * Math.sin(s * 0.06));
          const walking = Math.abs(Math.cos(s * 0.03)) * (1 - a.shy);
          stroke = move * walking * Math.sin(s * 2.2);
          turn = 0.5 * Math.cos(s * 0.03);
          break;
        }
        case 'mimic': {
          // Out on the sand; now and then a flatfish or lionfish posture; at times in its burrow
          // (it slips in quickly if the diver comes very close).
          const hidden = Math.max(reduced ? 0 : burrowAt(t), a.shy);
          lift = -0.07 * hidden;
          squash = 1 - 0.7 * hidden;
          const m = reduced ? { posture: 0, amount: 0 } : mimicryAt(t);
          flatW = m.posture === 0 ? m.amount : 0;
          lionW = m.posture === 1 ? m.amount : 0;
          stroke = move * (1 - hidden) * 0.5 * Math.sin(t * 0.8);
          turn = 0.3 * Math.sin(t * 0.04);
          // While in its burrow it cannot be seen (its candidate moves out of the world).
          a.sight.position.y = hidden > 0.5 ? -1e4 : a.origin.y;
          break;
        }
      }
      if (reduced) {
        this.offset.set(0, 0, 0);
        turn = a.kind === 'pipefish' ? turn : 0;
      }
      a.pose.position.copy(a.origin).add(this.offset.applyQuaternion(a.tilt));
      a.pose.position.y += lift;
      // Astra creature baseline: its walk follows the sand's own rise and fall, not a flat slope.
      if (a.kind === 'frogfish' && this.offset.lengthSq() > 0)
        a.pose.position.y =
          a.origin.y +
          seabedHeight(a.pose.position.x, a.pose.position.z) -
          seabedHeight(a.origin.x, a.origin.z);
      a.pose.rotation.set(pitch, a.yaw + turn, 0, 'YXZ');
      a.pose.quaternion.premultiply(a.tilt);
      a.pose.scale.set(1, squash, 1);
      for (const mesh of a.meshes) {
        const k = this.morphs.get(mesh);
        if (!k) continue;
        creatureStroke(mesh, k, stroke);
        const w = mesh.morphTargetInfluences!;
        if (k.flat !== undefined) w[k.flat] = flatW;
        if (k.lion !== undefined) w[k.lion] = lionW;
      }
      if (a.kind === 'harlequin') {
        // The mate, a hand's width beside it, a little out of step.
        this.partner.position
          .set(MATE.x, 0, MATE.z)
          .applyQuaternion(a.tilt)
          .add(a.pose.position);
        this.partner.rotation.set(0, a.yaw + 0.5 - turn, 0);
        this.partner.quaternion.premultiply(a.tilt);
        const mate = a.meshes[1];
        const k = mate && this.morphs.get(mate);
        if (k) creatureStroke(mate, k, -stroke * 0.8);
      }
      if (a.kind !== 'mimic' || a.sight.position.y > -1e3) {
        a.sight.position.x = a.pose.position.x;
        a.sight.position.y = a.pose.position.y;
        a.sight.position.z = a.pose.position.z;
      }
    }
  }
  /** Where an animal is now (tests, the harness). */
  positionOf(kind: ReefMiniKind): Readonly<Vec3> {
    return this.animals.find((a) => a.kind === kind)!.pose.position;
  }
  /** Its sighting position (moved out of the world while the octopus is in its burrow). */
  sightOf(kind: ReefMiniKind): Readonly<Vec3> {
    return this.animals.find((a) => a.kind === kind)!.sight.position;
  }
  get loaded(): boolean {
    return !!this.lease;
  }
  dispose(): void {
    this.detail.dispose();
    if (this.disposed) return;
    this.disposed = true;
    this.sightings.length = 0;
    this.root.removeFromParent();
    this.root.clear();
    this.lease?.release();
    this.loader?.evictUnused('reefMinis');
    this.lease = undefined;
  }
}
