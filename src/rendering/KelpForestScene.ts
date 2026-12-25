import { VisitRoll } from '../creatures/visitRoll';
import { BlockerPool, type Blocker } from '../player/creatureBlock';
import {
  attachKelpGrowth,
  type WorldAttachment,
} from '../environment/EnvironmentGrowth';
import { placementMemo } from '../environment/shared/PlacementMemo';
import { KELP_PLACEMENTS } from '../environment/placements/kelp';
import {
  dressRockTops,
  type TopDressing,
} from '../environment/shared/PassageDressing';
import { seaStarShape } from '../environment/kelp/KelpShapes';
import * as THREE from 'three';
import { Geology, acquireGeology } from '../environment/shared/Geology';
import { WATER_PROFILES } from '../config/waterProfiles';
import { lightAnimals } from './atmosphere/AnimalLight';
import { WaterBackdrop } from './atmosphere/WaterBackdrop';
import { createLightRig } from './atmosphere/lightRig';
import { advanceCaustics } from './atmosphere/Caustics';
import type { AssetLoader } from '../assets/AssetLoader';
import { GROTTO, KELP_FRAME } from '../config/passage';
import type { Bounds, Vec3 } from '../config/world';
import type { SightCandidate } from '../discovery/journal';
import { KELP_SIGHTS } from '../discovery/sights';
import { KelpEnvironment } from '../environment/kelp/KelpEnvironment';
import { KelpDressing } from '../environment/kelp/KelpDressing';
import { KelpLight } from '../environment/kelp/KelpLight';
import { KelpMinis } from '../environment/kelp/KelpMinis';
import { KelpVisitors } from '../environment/kelp/KelpVisitors';
import { SeaLion, kelpSeaLionLimits } from '../environment/kelp/SeaLion';
import { MarineSnow } from '../environment/shared/MarineSnow';
import {
  KELP_CRUISERS,
  kelpBassSpecies,
  kelpSchoolSpecies,
  kelpHabitat,
  kelpObstacles,
  kelpSpecies,
} from '../environment/kelp/KelpLife';
import { KelpStalks, STALKS } from '../environment/kelp/KelpStalks';
import {
  KELP_SWIM_BOUNDS,
  easeInKelp,
  kelpSwimFloor,
} from '../environment/kelp/KelpTerrain';
import { OuterCreatures } from '../environment/outer/OuterCreatures';
import { OuterSchools } from '../environment/outer/OuterSchools';
import { TurnedCrevice } from '../environment/passage/TurnedCrevice';
import type { PlayerPresence } from '../fish/FishDiverReaction';
import type { CollisionWorld } from '../player/collision';
import {
  ColliderGrid,
  TerrainCollisionWorld,
} from '../player/terrainCollision';
import type { WaterWorld } from './WaterWorld';
import { WorldPreparation } from './WorldPreparation';
import { warmUpScene } from './warmUp';
import { Scenery, type SceneryOptions } from './Scenery';
import { packLargeGeometry } from '../environment/shared/packAttributes';
import {
  nextFrame,
  spareFrame,
  Staging,
  type BuildStats,
  type FrameWait,
} from './StagedBuild';

/**
 * v0.6 Pass 032: the kelp forest, the third water world. Built when the swimmer nears the cleft
 * at the outer reef's cliff, and released once they are well away from it; only one world renders
 * per frame. Cool green water, golden kelp swaying up to a bright surface, boulders with garibaldi,
 * and bat rays gliding along a sandy lane. It reuses the tank's fish loader (nothing decoded
 * twice) and the outer reef's school and creature systems.
 */
export interface KelpLibraries {
  readonly fish: AssetLoader;
  /** How many sound locations the soundscape uses (the forest supplies as many). */
  readonly soundSpots: number;
  /** V0.8 Pass 091: how long the build waits for the authored rock (ms; default GEOLOGY_WAIT_MS). */
  readonly geologyWaitMs?: number;
}

/** How the forest's props and terrain are drawn (see `Scenery`). */
const KELP_SCENERY: SceneryOptions = {
  props: {
    'Sea urchins': { far: 'kelpUrchin' },
    'Sea stars': { far: 'seaStar' },
    'Anemone columns': { far: 'kelpAnemoneColumn' },
    'Anemone tentacles': { far: 'kelpAnemoneCrown', moving: true },
    Cobbles: { far: 'kelpCobble' },
    'Kelp understory': { far: 'kelpUnderstory' },
    'Kelp wall kelp': {},
  },
  tiles: [
    'Kelp seabed',
    'Kelp boulders',
    'Kelp wall boulders',
    'Kelp tank walls',
  ],
  swim: KELP_SWIM_BOUNDS,
};
export class KelpForestScene implements WaterWorld {
  readonly id = 'kelp' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.08, 120);
  readonly environment: KelpEnvironment;
  readonly stalks: KelpStalks;
  /** v0.6 Pass 035: urchins, sea stars, anemones and cobbles; sunbeams; drifting particles. */
  readonly dressing: KelpDressing;
  readonly light: KelpLight;
  /** Astra A12B: the water behind everything, brighter above and darker below. */
  private readonly openWater = new WaterBackdrop('kelp');
  readonly snow = new MarineSnow({
    count: 700,
    reach: 11,
    size: 0.05,
    color: 0xd8e8c8,
    opacity: 0.55,
    sink: 0.03,
    wander: 0.05,
  });
  /** v0.6 Pass 034: the grotto against the wall, east of the tunnel: the way on to the sea cave. */
  readonly grotto: TurnedCrevice;
  private grottoLife?: TopDressing;
  /** v0.6 Pass 046 review: how long each piece took to build (see `KelpForestScene.build`). */
  buildStats?: BuildStats;
  /** Pass 027C.2: the world's growth placement (diagnostics). */
  attachment?: WorldAttachment;
  schools?: OuterSchools;
  creatures?: OuterCreatures;
  /** v0.6 Pass 039: a playful sea lion that comes to circle the swimmer. */
  seaLion?: SeaLion;
  /** v0.6 Pass 044 */
  visitors?: KelpVisitors;
  minis?: KelpMinis;
  readonly sightings: SightCandidate[] = [];
  /** v0.6 Pass 046 review: how far it has got, and which parts loaded. */
  readonly preparation = new WorldPreparation();
  readonly soundSpots: Vec3[] = [];
  /** Draws only the props and terrain in view (also read by the validation tools). */
  visibility?: Scenery;
  /** Resolves once it can be entered: built, its fish and rays loaded, its shaders compiled. */
  readonly prepared: Promise<boolean>;
  private readonly world: TerrainCollisionWorld;
  private readonly lights: THREE.Light[] = [];
  private readonly size = new THREE.Vector2();
  private ready = false;
  private disposed = false;

  /**
   * v0.6 Pass 046 review: build the forest a piece per frame (environment, kelp, dressing, light, grotto),
   * so no one frame carries it all; resolves undefined if it stops being wanted while building.
   */
  static async build(
    renderer: THREE.WebGLRenderer,
    libraries: KelpLibraries,
    frame: FrameWait = spareFrame,
    wanted: () => boolean = () => true,
  ): Promise<KelpForestScene | undefined> {
    const stage = new Staging(frame, wanted);
    // V0.8 Pass 091: the authored coastal rock, held only while the environment is built.
    const geology = await acquireGeology(
      libraries.fish,
      libraries.geologyWaitMs,
    );
    try {
      const ground = await stage.step(
          'environment',
          () =>
            new KelpEnvironment(
              geology ? new Geology(geology.model) : undefined,
              true,
            ),
        ),
        // Spread over frames: the seabed, walls, rocks and hut, a piece at a time.
        environment = await stage.run('environment pieces', ground.build()),
        stalks = await stage.step(
          'kelp',
          () =>
            new KelpStalks([...environment.boulders, ...environment.wallRocks]),
        ),
        // Pass 027C.2: each stalk's holdfast attached to the visible seabed or rock.
        attachment = await stage.step('attachment', () =>
          attachKelpGrowth(
            environment.root,
            stalks.root,
            placementMemo('kelp', KELP_PLACEMENTS),
          ),
        ),
        dressing = await stage.step(
          'dressing',
          () => new KelpDressing(environment.boulders),
        ),
        light = await stage.step('light', () => new KelpLight()),
        grotto = await stage.step(
          'grotto',
          () => new TurnedCrevice(GROTTO.offset, 'Grotto to the sea cave'),
        ),
        scene = await stage.step(
          'scene',
          () =>
            new KelpForestScene(renderer, libraries, {
              environment,
              stalks,
              dressing,
              light,
              grotto,
            }),
        );
      scene.buildStats = stage.stats;
      scene.attachment = attachment;
      return scene;
    } catch (error) {
      if (error === Staging.cancelled) return undefined;
      throw error;
    } finally {
      geology?.release();
    }
  }
  /** This visit's luck: who comes, drawn afresh on each entry (see `arrive`). */
  private roll = new VisitRoll();
  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    libraries: KelpLibraries,
    parts: {
      readonly environment: KelpEnvironment;
      readonly stalks: KelpStalks;
      readonly dressing: KelpDressing;
      readonly light: KelpLight;
      readonly grotto: TurnedCrevice;
    },
  ) {
    this.environment = parts.environment;
    this.stalks = parts.stalks;
    this.stalks.prepareVisibility();
    this.dressing = parts.dressing;
    this.light = parts.light;
    this.grotto = parts.grotto;
    this.scene.name = 'Kelp forest';
    // Keep a few sea stars on the grotto, but leave its tunnel rocks free of the repeated kelp
    // patches and anemones that previously hid the entrance formation.
    this.grotto.root.updateMatrixWorld(true);
    const plant = (color: number) =>
      new THREE.MeshStandardMaterial({
        color,
        vertexColors: true,
        roughness: 0.85,
      });
    this.grottoLife = dressRockTops(
      [...this.grotto.rocks],
      [
        {
          geometry: seaStarShape(),
          material: plant(0xffffff),
          count: 12,
          size: [1.4, 2.4],
          seat: 0.01,
        },
      ],
      51203,
    );
    this.scene.add(this.grottoLife.root);
    const profile = WATER_PROFILES.kelp;
    this.scene.background = new THREE.Color(profile.water);
    this.scene.fog = new THREE.FogExp2(profile.water, profile.fogDensity);
    this.scene.add(
      this.environment.root,
      this.stalks.root,
      this.grotto.root,
      this.dressing.root,
      this.light.root,
      this.snow.points,
      this.openWater.mesh,
    );
    // The same kinds and number of lights as the tank, so most programs are shared with it.
    const { sky, sun, fill } = createLightRig(profile);
    this.lights.push(sky, sun, fill);
    this.scene.add(sky, sun, fill);
    this.world = new TerrainCollisionWorld(
      new ColliderGrid([
        ...this.environment.colliders,
        ...this.grotto.colliders,
      ]),
      KELP_SWIM_BOUNDS,
      kelpSwimFloor,
    );
    const rocks = this.environment.boulders;
    for (let i = 0; i < libraries.soundSpots; i++) {
      const r = rocks[(i * 7) % rocks.length];
      this.soundSpots.push({ x: r.x, y: r.y + r.height + 1, z: r.z });
    }
    // Giant kelp counts as seen from a handful of stalks near the tunnel's exit and beyond.
    // From the forest's own kelp (not the dense band along its walls, Pass 036).
    const near = this.stalks.placements
      .slice(0, STALKS.count)
      .sort((a, b) => b.z - a.z)
      .slice(0, 40);
    for (let i = 0; i < near.length; i += 8) {
      const s = near[i];
      this.sightings.push({
        id: KELP_SIGHTS.kelp.id,
        label: KELP_SIGHTS.kelp.label,
        position: { x: s.x, y: s.y + 4, z: s.z },
        radius: 2.5,
      });
    }
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(
      KELP_FRAME.origin.x,
      KELP_FRAME.origin.y,
      KELP_FRAME.origin.z,
    );
    this.prepared = this.prepare(libraries.fish).then(
      (ok) => ok,
      (error: unknown) => {
        console.error(
          'Cozy Diver: the kelp forest could not be prepared.',
          error,
        );
        this.preparation.fail();
        // Without its life it is still a forest to swim in.
        if (!this.disposed) this.ready = true;
        return !this.disposed;
      },
    );
  }
  private async prepare(fish: AssetLoader): Promise<boolean> {
    const boulders = this.environment.boulders;
    // v0.6 Pass 046 review: its life is set up a part per frame too (stopping if let go meanwhile).
    if (!(await this.nextPart())) return false;
    this.schools = new OuterSchools(
      kelpHabitat(boulders, this.environment.hut),
      [...kelpSpecies(boulders), ...kelpBassSpecies(), ...kelpSchoolSpecies()],
      fish,
    );
    this.creatures = new OuterCreatures(
      kelpObstacles(boulders),
      fish,
      KELP_CRUISERS,
      'Kelp forest rays',
    );
    if (!(await this.nextPart())) return false;
    this.seaLion = new SeaLion(
      kelpSeaLionLimits(kelpObstacles(boulders)),
      fish,
    );
    if (!(await this.nextPart())) return false;
    this.visitors = new KelpVisitors(
      fish,
      boulders,
      this.stalks.placements.slice(0, STALKS.count),
      this.dressing.urchinSpots,
      kelpObstacles(boulders),
      this.environment.rockHulls,
    );
    this.visitors.arrive(this.roll);
    this.minis = new KelpMinis(
      this.environment,
      this.stalks.placements,
      this.dressing.root,
    );
    const prep = this.preparation;
    const [, loaded, lion] = await Promise.all([
      prep.track('schools', this.schools.ready),
      prep.track('rays and sharks', this.creatures.ready),
      prep.track('sea lion', this.seaLion.ready),
      prep.track('visitors', this.visitors.ready),
      prep.track('rare miniatures', this.minis.load(fish)),
    ]);
    if (this.disposed) return false;
    this.scene.add(this.schools.root);
    if (loaded) this.scene.add(this.creatures.root);
    if (lion) {
      this.scene.add(this.seaLion.root);
      this.sightings.push(...this.seaLion.sightings);
    }
    this.sightings.push(...this.creatures.sightings);
    this.scene.add(this.minis.root);
    this.sightings.push(...this.minis.sightings);
    this.scene.add(this.visitors.root);
    this.sightings.push(...this.visitors.sightings);
    // A garibaldi is seen by following one fish from each of the first few groups.
    const garibaldi = this.schools.fish.simulation.fish.filter(
      (f) => f.species.id === 'garibaldi',
    );
    for (let i = 0; i < garibaldi.length && i < 12; i += 4)
      this.sightings.push({
        id: KELP_SIGHTS.garibaldi.id,
        label: KELP_SIGHTS.garibaldi.label,
        position: garibaldi[i].position,
        radius: 1.2,
      });
    // v0.6 Pass 035: a kelp bass is seen by following one fish from each group.
    const bass = this.schools.fish.simulation.fish.filter(
      (f) => f.species.id === 'kelp-bass',
    );
    // v0.6 Pass 041: and a blacksmith and a señorita likewise.
    for (const kind of ['blacksmith', 'senorita'] as const) {
      const sight = KELP_SIGHTS[kind],
        fish = this.schools.fish.simulation.fish.filter(
          (f) => f.species.id === kind,
        );
      for (let i = 0; i < fish.length; i += 8)
        this.sightings.push({
          id: sight.id,
          label: sight.label,
          position: fish[i].position,
          radius: 1.4,
        });
    }
    for (let i = 0; i < bass.length; i += 8)
      this.sightings.push({
        id: KELP_SIGHTS.bass.id,
        label: KELP_SIGHTS.bass.label,
        position: bass[i].position,
        radius: 1.6,
      });
    // Beta playtest (iPhone memory): 8-bit normals and colours for the large terrain meshes,
    // before anything is uploaded.
    packLargeGeometry(this.scene);
    // A frame between the long steps, so a swimmer near the passage feels none of them.
    await spareFrame();
    if (this.disposed) return false;
    this.stalks.prime();
    // The animals have chosen their homes among the full models: from here on, only what is seen.
    this.visibility = new Scenery([this.scene], KELP_SCENERY);
    this.visibility.prime();
    await spareFrame();
    if (this.disposed) return false;
    await warmUpScene(
      this.renderer,
      this.scene,
      this.camera,
      () => !this.disposed,
    );
    if (this.disposed) return false;
    prep.settle();
    this.ready = true;
    return true;
  }
  /** Wait a frame; whether the forest is still wanted. */
  private async nextPart(): Promise<boolean> {
    await nextFrame();
    return !this.disposed;
  }
  /** The swimmer has entered: `roll` decides which of the rare visitors come this time. */
  arrive(roll = new VisitRoll()): void {
    this.roll = roll;
    this.visitors?.arrive(roll);
  }
  get bounds(): Bounds {
    return KELP_SWIM_BOUNDS;
  }
  get collision(): CollisionWorld {
    return this.world;
  }
  get isReady(): boolean {
    return this.ready && !this.disposed;
  }
  ease(p: Vec3, dir: Vec3): Vec3 {
    return easeInKelp(p, dir);
  }
  /** Playtest: the big animals' bodies, solid to the swimmer. */
  private readonly blocked = new BlockerPool();
  blockers(): readonly Blocker[] {
    const pool = this.blocked.reset();
    for (const c of this.creatures?.cruisers ?? [])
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
    lightAnimals('kelp');
    this.openWater.look();
    this.renderer.getDrawingBufferSize(this.size);
    const aspect = this.size.x / Math.max(1, this.size.y);
    if (Math.abs(this.camera.aspect - aspect) > 1e-6) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    if (this.ready) this.stalks.cull(this.camera);
    this.stalks.update(dt, active, reducedMotion, this.camera.position);
    this.environment.update(dt, active, reducedMotion);
    this.dressing.update(dt, active, reducedMotion);
    this.light.update(dt, active, reducedMotion, this.camera.position);
    this.snow.update(dt, active, reducedMotion, this.camera.position);
    this.schools?.update(dt, active, reducedMotion, player, this.camera);
    this.creatures?.update(dt, active, reducedMotion, player, this.camera);
    this.seaLion?.update(dt, active, reducedMotion, player, this.camera);
    // Only once warmed up, so everything is drawn (and compiled) in the warm-up first.
    if (this.ready)
      this.visitors?.update(dt, active, reducedMotion, player, this.camera);
    if (this.ready) this.minis?.update(dt, active, reducedMotion);
    this.minis?.detail.update(this.camera);
    if (this.ready) this.visibility?.update(this.camera);
    this.renderer.render(this.scene, this.camera);
  }
  dispose(): void {
    if (this.disposed) return;
    this.visibility?.dispose();
    this.grottoLife?.dispose();
    this.disposed = true;
    this.preparation.dispose();
    this.ready = false;
    this.schools?.dispose();
    this.creatures?.dispose();
    this.seaLion?.dispose();
    this.visitors?.dispose();
    this.minis?.dispose();
    this.sightings.length = 0;
    this.stalks.dispose();
    this.dressing.dispose();
    this.light.dispose();
    this.snow.dispose();
    this.openWater.dispose();
    this.grotto.dispose();
    // Beta playtest (iPhone reloads): the coral gardens and occupancy went unreleased, so every
    // return to a released world leaked its gardens.
    this.attachment?.dispose();
    this.attachment = undefined;
    this.environment.dispose();
    this.lights.forEach((l) => l.dispose());
    this.scene.clear();
  }
}
