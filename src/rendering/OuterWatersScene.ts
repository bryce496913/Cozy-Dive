import { VisitRoll } from '../creatures/visitRoll';
import { RemoraRiders } from '../environment/shared/RemoraRiders';
import { BlockerPool, type Blocker } from '../player/creatureBlock';
import * as THREE from 'three';
import { DrawnScenery } from '../discovery/DrawnScenery';
import { inSlices } from '../environment/shared/Slices';
import { ReefCrests, crestSeats } from '../environment/outer/ReefCrests';
import { WATER_PROFILES } from '../config/waterProfiles';
import { lightAnimals } from './atmosphere/AnimalLight';
import { createLightRig } from './atmosphere/lightRig';
import { advanceCaustics } from './atmosphere/Caustics';
import type { AssetLoader } from '../assets/AssetLoader';
import { OUTER, SECRET_OUTER_FRAME } from '../config/passage';
import {
  clearApproach,
  creviceMouth,
} from '../environment/passage/SecretTunnel';
import type { Bounds, Vec3 } from '../config/world';
import type { SightCandidate } from '../discovery/journal';
import { boxCollider } from '../environment/passage/Crevice';
import { OuterCleft } from '../environment/outer/OuterCleft';
import {
  OuterCreatures,
  reefObstacles,
} from '../environment/outer/OuterCreatures';
import { OuterEnvironment } from '../environment/outer/OuterEnvironment';
import { OuterReef } from '../environment/outer/OuterReef';
import {
  OuterSchools,
  outerInterests,
  outerSpecies,
} from '../environment/outer/OuterSchools';
import {
  easeAtEdges,
  easeFactor,
  seabedHeight,
} from '../environment/outer/OuterTerrain';
import { reefSightings } from '../environment/outer/outerSightings';
import { BarracudaSchool } from '../environment/outer/BarracudaSchool';
import { ReefLife } from '../environment/outer/ReefLife';
import { ReefMinis } from '../environment/outer/ReefMinis';
import { OUTER_SIGHTS } from '../discovery/sights';
import { PassingLanes } from '../environment/outer/PassingLanes';
import { WallVisitors } from '../environment/outer/WallVisitors';
import { SideVisitors } from '../environment/outer/SideVisitors';
import { TankGlass } from '../environment/shared/TankGlass';
import { createOuterHorizon } from '../environment/outer/OuterHorizon';
import { WATER_LIGHT, WaterDome } from '../environment/outer/WaterDome';
import type { PlayerPresence } from '../fish/FishDiverReaction';
import type { FishHabitat } from '../fish/FishHabitat';
import type { CollisionWorld, ConvexCollider } from '../player/collision';
import {
  ColliderGrid,
  TerrainCollisionWorld,
} from '../player/terrainCollision';
import type { WaterWorld } from './WaterWorld';
import { WorldPreparation } from './WorldPreparation';
import { warmUpScene } from './warmUp';
import { Scenery, type SceneryOptions } from './Scenery';
import { packLargeGeometry } from '../environment/shared/packAttributes';

/**
 * v0.4 Pass 023/024/025: renders the outer waters with the tank's renderer. Built when the swimmer
 * nears the hidden crevice and released once they are well away, so its resources only exist
 * while it might be needed. Pass 024 dresses it as a reef from the tank's own libraries (shared
 * caches, nothing decoded twice), with reef fish, a sand seabed and soft edges; Pass 025 adds its big creatures and the things
 * that can be seen here. Only one water
 * world renders per frame.
 */
/**
 * Pass 026: while the reef loads, the light beyond the tunnel stays at `dark` (fraction), and
 * swimming eases to a stop over `band` m, `hold` m inside the cliff. Once ready, the light opens
 * over `reveal` s.
 */
export const LOADING = { dark: 0.12, hold: 4, band: 3, reveal: 1.8 } as const;
/** The tank's libraries and plant shader, shared with the outer reef. */
export interface SharedLibraries {
  readonly reef: AssetLoader;
  readonly fish: AssetLoader;
  readonly plants: THREE.MeshStandardMaterial;
  /** How many sound locations the soundscape uses (the outer reef supplies as many). */
  readonly soundSpots: number;
}

/** How the reef's own props and terrain are drawn (see `Scenery`; the reef sorts its corals). */
const OUTER_SCENERY: SceneryOptions = {
  props: { 'Christmas tree worms': { far: 'christmasTreeWorm', moving: true } },
  tiles: ['Outer wall', 'Outer seabed', 'Cliff face'],
  cell: 26,
  swim: OUTER.bounds,
};
export class OuterWatersScene implements WaterWorld {
  readonly id = 'outer' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(
    64,
    1,
    0.08,
    OUTER.viewDistance,
  );
  readonly environment = new OuterEnvironment();
  readonly reef: OuterReef;
  /** v0.6 Pass 032: the cleft at the cliff's foot, the way on to the kelp forest. */
  readonly cleft = new OuterCleft();
  /**
   * v0.6 Pass 036: the display tank's glass. v0.6 Pass 052B (open-ocean freedom): only the back
   * window remains, out over the drop-off, frameless and fading in only as you come close, so
   * from the reef the blue reads as open ocean; the reef runs on at the sides (no side glass).
   */
  readonly glass = new TankGlass(
    (() => {
      const g = OUTER.glass;
      return [
        {
          x: 0,
          y: (g.top + g.bottom) / 2,
          z: g.z,
          width: g.halfWidth * 2,
          height: g.top - g.bottom,
          yaw: 0,
        },
      ];
    })(),
    'Outer reef glass',
    { frame: false, fade: true },
  );
  /** v0.6 Pass 052B: far silhouettes and distant passers, implying the wider ocean. */
  readonly horizon = createOuterHorizon();
  schools?: OuterSchools;
  /** v0.4 Pass 025: sharks, eagle rays and a turtle (absent if their models cannot load). */
  creatures?: OuterCreatures;
  /** v0.6 Pass 037: whether each of the reef's own big animals passes close or far out. */
  private lanes?: PassingLanes;
  /** v0.6 Pass 033: big animals passing along the wall, more the longer you stay at the edge. */
  visitors?: WallVisitors;
  /** Playtest: big animals looping past outside the side glass. */
  sides?: SideVisitors;
  /** v0.6 Pass 042 */
  barracuda?: BarracudaSchool;
  /** v0.6 Pass 043 */
  life?: ReefLife;
  /** V0.8 Pass 101: the reef's four rare miniatures. */
  minis?: ReefMinis;
  riders?: RemoraRiders;
  /** This visit's luck: who comes, drawn afresh on each entry (see `arrive`). */
  private roll = new VisitRoll();
  /** What can be seen here: the reef's corals and seagrass, and its big creatures. */
  readonly sightings: SightCandidate[] = [];
  /** v0.6 Pass 046 review: how far it has got, and which parts loaded. */
  readonly preparation = new WorldPreparation();
  /** Where the soundscape's small sounds come from here (at the coral heads). */
  readonly soundSpots: Vec3[] = [];
  /** Draws only the props and terrain in view (also read by the validation tools). */
  visibility?: Scenery;
  /**
   * Resolves once it can be entered: the tunnel and cliff built and their shaders compiled
   * (false if disposed first). Pass 026: the reef itself is prepared later, in the tunnel.
   */
  readonly prepared: Promise<boolean>;
  /** Pass 026: resolves once the reef, its fish and creatures are ready and compiled. */
  readonly reefPrepared: Promise<boolean>;
  private world: TerrainCollisionWorld;
  private readonly lights: THREE.Light[] = [];
  /** Each light's intensity at the reef top (Pass 026: they dim with depth). */
  private readonly brightness: number[] = [];
  /** Pass 026: the blue around the eye; the fog and background follow its horizon. */
  private readonly dome = new WaterDome();
  private readonly fog: THREE.FogExp2;
  private readonly background: THREE.Color;
  private readonly size = new THREE.Vector2();
  private ready = false;
  private reefReady = false;
  /** Playtest: the hidden hole in the cliff where the secret tunnel from the ice comes out. */
  private readonly secret = creviceMouth(SECRET_OUTER_FRAME, -1);
  /** Pass 026: how far the light has opened at the tunnel's exit (0 dark, 1 open). */
  private reveal = 0;
  private begun = false;
  /** Pass 026: how long the reef took to prepare after the swimmer entered the tunnel (ms). */
  reefPrepareMs = 0;
  private begunAt = 0;
  private start: () => void = () => {};
  private disposed = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    libraries: SharedLibraries,
  ) {
    this.scene.name = 'Outer waters';
    this.background = new THREE.Color(WATER_PROFILES.outer.water);
    this.fog = new THREE.FogExp2(
      WATER_PROFILES.outer.water,
      WATER_PROFILES.outer.fogDensity,
    );
    this.scene.background = this.background;
    this.scene.fog = this.fog;
    this.scene.add(
      this.dome.mesh,
      this.environment.root,
      this.cleft.root,
      this.secret.root,
      this.glass.root,
      this.horizon.root,
    );
    // The same kinds and number of lights as the tank, so most shader programs are shared with
    // it and need no new compilation (programs are keyed by light counts).
    // Pass 026: a softer sky light, so the reef's lit tops sink into the blue instead of glowing.
    const { sky, sun, fill } = createLightRig(WATER_PROFILES.outer);
    this.lights.push(sky, sun, fill);
    for (const l of this.lights) this.brightness.push(l.intensity);
    this.scene.add(sky, sun, fill);
    this.reef = new OuterReef(libraries.reef, libraries.plants);
    this.scene.add(this.reef.root);
    this.world = this.collisionFor([
      ...this.environment.colliders,
      ...this.cleft.colliders,
      ...this.secret.colliders,
    ]);
    for (let i = 0; i < libraries.soundSpots; i++) {
      const h = this.reef.heads[i % this.reef.heads.length];
      this.soundSpots.push({ x: h.x, y: h.y + 1.4, z: h.z });
    }
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(
      OUTER.tunnel[1].x,
      OUTER.tunnel[1].y,
      OUTER.tunnel[1].z,
    );
    const failed = (error: unknown): boolean => {
      console.error('Cozy Diver: outer waters could not be prepared.', error);
      this.preparation.fail();
      if (!this.disposed) this.ready = this.reefReady = true;
      return !this.disposed;
    };
    this.prepared = this.prepareTunnel().then((ok) => ok, failed);
    const begun = new Promise<void>((resolve) => {
      this.start = resolve;
    });
    this.reefPrepared = begun
      .then(() => this.prepareReef(libraries.fish))
      .then((ok) => ok, failed);
  }
  /**
   * Pass 026: the tunnel is the loading screen. Call once the swimmer is in it (crossing into the
   * outer waters does): the reef, its fish and creatures are built and compiled while they swim
   * through the dark, and the light at the exit opens once they are ready.
   */
  begin(): void {
    if (this.begun || this.disposed) return;
    this.begun = true;
    this.begunAt = performance.now();
    this.reef.begin();
    this.start();
  }
  /** Whether the reef beyond the tunnel is ready (its light has begun to open). */
  get isReefReady(): boolean {
    return this.reefReady && !this.disposed;
  }
  private collisionFor(
    colliders: readonly ConvexCollider[],
  ): TerrainCollisionWorld {
    return new TerrainCollisionWorld(
      // Playtest: nothing scattered on the reef blocks the way into the tunnel to the ice.
      new ColliderGrid(
        clearApproach(
          this.scene,
          colliders,
          this.secret,
          SECRET_OUTER_FRAME,
          -1,
        ),
      ),
      {
        ...OUTER.bounds,
        // v0.6 Pass 036: the swimmer stops at the tank's glass (back and sides); the fish and
        // cruising animals keep the full ocean bounds.
        min: {
          ...OUTER.bounds.min,
          x: -OUTER.glass.halfWidth + OUTER.glass.gap - OUTER.bounds.clearance,
          z: OUTER.glass.z + OUTER.glass.gap - OUTER.bounds.clearance,
        },
        max: {
          ...OUTER.bounds.max,
          x: OUTER.glass.halfWidth - OUTER.glass.gap + OUTER.bounds.clearance,
        },
      },
      seabedHeight,
    );
  }
  /** Stage one: the tunnel and cliff, so the swimmer can cross into the outer waters. */
  private async prepareTunnel(): Promise<boolean> {
    // Beta playtest (iPhone memory): 8-bit normals and colours for the large terrain meshes,
    // before anything is uploaded.
    packLargeGeometry(this.scene);
    await warmUpScene(
      this.renderer,
      this.scene,
      this.camera,
      () => !this.disposed,
    );
    if (this.disposed) return false;
    this.ready = true;
    return true;
  }
  /** Stage two, during the tank-side approach and tunnel: dress the reef, then add wildlife. */
  private async prepareReef(fishLoader: AssetLoader): Promise<boolean> {
    await this.reef.ready;
    if (this.disposed) return false;
    this.environment.dress(this.reef.sand, this.reef.rock);
    // The cleft wears the reef's rock too (triplanar, so its boulders need no UVs).
    if (this.reef.rock)
      for (const mesh of this.cleft.rocks) mesh.material = this.reef.rock;
    // The rock material carries the broad entrance wall. Keeping the two compact mouth frames
    // bare avoids a synchronous coral attachment pass on the tunnel-exit frame.
    this.world = this.collisionFor([
      ...this.environment.colliders,
      ...this.cleft.colliders,
      ...this.secret.colliders,
      ...this.reef.colliders,
    ]);
    // Pass 029A: the coral gardens grow in after the reef opens; their boulders join the collision.
    void this.reef.grown.then((added) => {
      if (added && !this.disposed)
        this.world = this.collisionFor([
          ...this.environment.colliders,
          ...this.cleft.colliders,
          ...this.secret.colliders,
          ...this.reef.colliders,
        ]);
      void this.dressCrests();
    });
    // Pass 026: one map of the reef's tops places the schools and lifts the creatures' routes.
    const drawn = this.reef.drawnPlacements,
      obstacles = reefObstacles(drawn);
    // v0.6 Pass 038: the reef's fish live in the tank: inside its back and side glass, below the
    // glass's top (the big animals swim outside it, in their own space).
    const g = OUTER.glass,
      tank: Bounds = {
        min: { x: -g.halfWidth, y: g.bottom, z: g.z },
        max: { x: g.halfWidth, y: g.top, z: OUTER.bounds.max.z },
        clearance: OUTER.bounds.clearance,
      };
    const habitat: FishHabitat = {
      bounds: tank,
      // Coarse boxes keep the fish cheap; one more keeps them off the cliff.
      rocks: [
        ...this.reef.fishObstacles,
        ...this.cleft.colliders,
        ...this.secret.colliders,
        boxCollider(
          [OUTER.bounds.min.x - 1, OUTER.bounds.min.y - 1, OUTER.cliffZ - 1],
          [
            OUTER.bounds.max.x + 1,
            OUTER.bounds.max.y + 1,
            OUTER.bounds.max.z + 1,
          ],
        ),
      ],
      interests: outerInterests({
        placements: [...this.reef.placements],
        heads: this.reef.heads,
      }),
      substrateHeight: seabedHeight,
      floorHeight: seabedHeight,
    };
    this.schools = new OuterSchools(
      habitat,
      outerSpecies(obstacles),
      fishLoader,
    );
    // Attach the school root immediately. Authored models or the procedural fallback populate it
    // as their leases settle, independently of the slower large-creature preparation below.
    this.scene.add(this.schools.root);
    // The dressed reef, collision and visible fish are enough to open the tunnel. Large visitors,
    // rare life and their GPU warm-up continue in yielded slices instead of holding the exit.
    this.reefReady = true;
    this.reefPrepareMs = performance.now() - this.begunAt;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (this.disposed) return false;
    const creatures = new OuterCreatures(
      obstacles,
      fishLoader,
      undefined,
      undefined,
      OUTER.glass.bottom,
    );
    this.creatures = creatures;
    this.scene.add(creatures.root);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (this.disposed) return false;
    const visitors = new WallVisitors(obstacles, fishLoader, this.sightings);
    this.visitors = visitors;
    visitors.arrive(this.roll);
    this.scene.add(visitors.root);
    const sides = new SideVisitors(obstacles, fishLoader);
    this.sides = sides;
    sides.arrive(visitors.plan.map((p) => p.id));
    this.scene.add(sides.root);
    const barracuda = new BarracudaSchool(fishLoader);
    this.barracuda = barracuda;
    barracuda.arrive(this.roll);
    this.scene.add(barracuda.root);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (this.disposed) return false;
    const life = new ReefLife(fishLoader, drawn, obstacles);
    this.life = life;
    life.arrive(this.roll);
    this.scene.add(life.root);
    // Homes with viewing spots in open water (the reef's own solid hulls); initialization only.
    const solid = this.world;
    const minis = new ReefMinis(drawn, (x, y, z) =>
      solid.colliders.some(
        (c) =>
          x >= c.min.x &&
          x <= c.max.x &&
          y >= c.min.y &&
          y <= c.max.y &&
          z >= c.min.z &&
          z <= c.max.z &&
          solid.contains(c, x, y, z),
      ),
    );
    // Astra A11B: seated in plain sight of the reef as drawn, not only of its hulls.
    this.minis = minis;
    await inSlices(minis.settle(this.sceneryBeside), () => !this.disposed);
    if (this.disposed) return false;
    const prep = this.preparation;
    const [, loaded, visiting, , schooling, living, small] = await Promise.all([
      prep.track('schools', this.schools.ready),
      prep.track('cruisers', creatures.ready),
      this.ridersFor(fishLoader),
      prep.track('wall visitors', visitors.ready),
      prep.track('side visitors', sides.ready),
      prep.track('barracuda', barracuda.ready),
      prep.track('reef life', life.ready),
      prep.track('rare miniatures', minis.load(fishLoader)),
    ]);
    if (this.disposed) return false;
    if (loaded) {
      this.lanes = new PassingLanes(
        creatures.cruisers,
        creatures.groupOf,
        undefined,
        creatures.residents,
      );
    }
    if (!visiting) visitors.root.visible = false;
    if (schooling) {
      // Away to begin with; drawn in the warm-up below so its shaders are ready when it comes.
      this.sightings.push(...barracuda.sightings);
    }
    // v0.6 Pass 043: the reef's newer life, and its new schooling fish seen by following one.
    if (living) this.sightings.push(...life.sightings);
    // Shown (and sightable) only if their models loaded; otherwise the reef is as it was.
    if (small) {
      this.scene.add(minis.root);
      this.sightings.push(...minis.sightings);
    } else this.sightings.push(...life.octopus.sightings);
    const fish = this.schools.fish.simulation.fish;
    for (const [id, sight, every] of [
      ['blue-tang', OUTER_SIGHTS.tang, 9],
      ['threadfin-butterflyfish', OUTER_SIGHTS.butterflyfish, 2],
      ['moorish-idol', OUTER_SIGHTS.idol, 2],
    ] as const) {
      const of = fish.filter((f) => f.species.id === id);
      for (let i = 0; i < of.length; i += every)
        this.sightings.push({
          ...sight,
          position: of[i].position,
          radius: 0.9,
        });
    }
    this.sightings.push(
      ...reefSightings(drawn),
      ...creatures.sightings,
      // The hammerheads pass too deep to be noted from the back edge; beside the glass they are near.
      ...sides.sightings,
      ...this.reef.sightings,
    );
    // v0.6 Pass 041: while the swimmer is in the tunnel, upload every coral and rock at every
    // detail level (one copy of each drawn in the warm-up), so none pops in on first sight.
    this.reef.primeAll();
    // The miniatures have chosen their homes: from here on, only what is seen of the terrain.
    this.visibility = new Scenery([this.scene], OUTER_SCENERY);
    this.visibility.prime();
    await warmUpScene(
      this.renderer,
      this.scene,
      this.camera,
      () => !this.disposed,
    );
    if (this.disposed) return false;
    this.reef.resort(this.camera.position);
    prep.settle();
    return true;
  }
  /**
   * The swimmer has entered the outer reef: everyone starts over, and `roll` decides which of the
   * rare visitors come this time. Call on crossing in, far from the wall.
   */
  arrive(roll = new VisitRoll()): void {
    this.roll = roll;
    if (this.visitors) {
      this.visitors.arrive(roll);
      this.sides?.arrive(this.visitors.plan.map((p) => p.id));
    }
    this.barracuda?.arrive(roll);
    this.life?.arrive(roll);
  }
  get bounds(): Bounds {
    return OUTER.bounds;
  }
  /** The reef as it is drawn from `at` (it draws only what is near the eye). Initialization only. */
  private readonly sceneryBeside = (at: Readonly<Vec3>): DrawnScenery => {
    this.reef.resort(this.beside.set(at.x, at.y, at.z));
    const scenery = new DrawnScenery(
      [this.reef.root, this.environment.root],
      at,
      3,
      /water|light|beam|glow|mote|worms/i,
    );
    // Copied: back to what the swimmer sees before another frame is drawn.
    this.reef.resort(this.camera.position);
    return scenery;
  };
  private readonly beside = new THREE.Vector3();
  private crests?: ReefCrests;
  /** Astra A11B: soft corals on the rocks' bare tops, once the gardens have taken their ledges. */
  private async dressCrests(): Promise<void> {
    // The miniatures choose their places first.
    if (!(await this.reefPrepared) || this.disposed) return;
    const seats = await inSlices(
      crestSeats(
        this.reef.drawnPlacements,
        (template) => {
          const rock = this.reef.root.getObjectByName(
            `Outer rock ${template} (detail 0)`,
          );
          return rock instanceof THREE.Mesh ? rock.geometry : undefined;
        },
        this.reef.gardens?.root,
        Object.values(this.minis?.homes ?? {}).map((h) => h.position),
      ),
      () => !this.disposed,
    );
    if (!seats?.length || this.disposed) return;
    this.crests = new ReefCrests(seats);
    this.scene.add(this.crests.mesh);
  }
  get collision(): CollisionWorld {
    return this.world;
  }
  /** Whether it can be entered (the tunnel and cliff built, their shaders compiled). */
  get isReady(): boolean {
    return this.ready && !this.disposed;
  }
  /** Pass 026: swimming outwards slows to a hover near the edges (see `easeAtEdges`). */
  ease(p: Vec3, dir: Vec3): Vec3 {
    // Pass 026: until the reef is ready, swimming slows to a stop before the tunnel's exit.
    if (!this.reefReady && dir.z < 0)
      dir.z *= easeFactor(p.z - (OUTER.cliffZ + LOADING.hold), LOADING.band);
    return easeAtEdges(p, dir);
  }
  /** Playtest: the big animals' bodies (cruisers and wall visitors), solid to the swimmer. */
  private readonly blocked = new BlockerPool();
  blockers(): readonly Blocker[] {
    const pool = this.blocked.reset();
    for (const c of this.creatures?.cruisers ?? [])
      pool.add(c.position, c.species.radius);
    for (const c of this.visitors?.creatures.cruisers ?? [])
      pool.add(c.position, c.species.radius);
    for (const c of this.sides?.creatures.cruisers ?? [])
      pool.add(c.position, c.species.radius);
    return pool.list;
  }
  render(
    time: number,
    reducedMotion: boolean,
    dt: number,
    active: boolean,
    player: PlayerPresence,
  ): void {
    if (this.disposed) return;
    // V0.7 Pass 064: the sand's caustics follow simulation time (frozen under reduced motion).
    advanceCaustics(time, reducedMotion);
    this.renderer.getDrawingBufferSize(this.size);
    const aspect = this.size.x / Math.max(1, this.size.y);
    if (Math.abs(this.camera.aspect - aspect) > 1e-6) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    if (this.reefReady)
      this.reveal = Math.min(1, this.reveal + dt / LOADING.reveal);
    this.dome.update(this.camera.position, this.reveal);
    this.fog.color.copy(this.dome.horizon);
    this.fog.density =
      OUTER.fog * (1 + WATER_LIGHT.thickening * this.dome.shade);
    const dim =
      (1 - WATER_LIGHT.dimming * this.dome.shade) *
      (LOADING.dark + (1 - LOADING.dark) * this.reveal);
    for (let i = 0; i < this.lights.length; i++)
      this.lights[i].intensity = this.brightness[i] * dim;
    lightAnimals('outer', dim);
    this.background.copy(this.dome.horizon);
    this.glass.update(this.camera.position);
    this.horizon.update(dt, active);
    this.reef.update(this.camera.position, dt, reducedMotion);
    this.schools?.update(dt, active, reducedMotion, player, this.camera);
    this.lanes?.update(dt, active, this.camera.position);
    this.creatures?.update(dt, active, reducedMotion, player, this.camera);
    // Only once warmed up, so everything is drawn (and compiled) in the warm-up first.
    if (this.reefReady) {
      this.barracuda?.update(dt, active, reducedMotion);
      this.life?.update(dt, active, reducedMotion, player, this.camera);
      if (active) this.minis?.update(dt, reducedMotion, player);
      this.riders?.update(dt, active, reducedMotion);
    }
    this.sides?.update(
      dt,
      active && this.reefReady,
      reducedMotion,
      player,
      this.camera,
    );
    this.visitors?.update(
      dt,
      active && this.reefReady,
      reducedMotion,
      player,
      this.camera,
      player.position,
    );
    this.minis?.detail.update(this.camera);
    if (this.reefReady) this.visibility?.update(this.camera);
    this.renderer.render(this.scene, this.camera);
  }
  /** Remoras on the whale shark, the manta and the great white, seated once each appears. */
  private ridersFor(loader: AssetLoader): Promise<boolean> {
    this.riders = new RemoraRiders(
      this.scene,
      ['Whale shark', 'Reef manta ray', 'Great white shark'],
      this.sightings,
    );
    return this.riders.load(loader);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.visibility?.dispose();
    this.secret.dispose();
    this.preparation.dispose();
    this.ready = false;
    this.environment.undress();
    this.cleft.dispose();
    this.glass.dispose();
    this.horizon.dispose();
    this.schools?.dispose();
    this.creatures?.dispose();
    this.visitors?.dispose();
    this.sides?.dispose();
    this.barracuda?.dispose();
    this.life?.dispose();
    this.minis?.dispose();
    this.riders?.dispose();
    this.sightings.length = 0;
    this.crests?.dispose();
    this.reef.dispose();
    this.environment.dispose();
    this.dome.dispose();
    this.lights.forEach((l) => l.dispose());
    this.scene.clear();
  }
}
