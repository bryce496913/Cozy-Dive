import { VisitRoll } from '../creatures/visitRoll';
import { Scenery, type SceneryOptions } from './Scenery';
import {
  attachIceGrowthSteps,
  type WorldAttachment,
} from '../environment/EnvironmentGrowth';
import { placementMemo } from '../environment/shared/PlacementMemo';
import { ICE_PLACEMENTS } from '../environment/placements/ice';
import { IceMinis } from '../environment/ice/IceMinis';
import * as THREE from 'three';
import { advanceCaustics } from './atmosphere/Caustics';
import { Geology, acquireGeology } from '../environment/shared/Geology';
import { WATER_PROFILES } from '../config/waterProfiles';
import { lightAnimals } from './atmosphere/AnimalLight';
import { WaterBackdrop } from './atmosphere/WaterBackdrop';
import { createLightRig } from './atmosphere/lightRig';
import type { AssetLoader } from '../assets/AssetLoader';
import { ICE, ICE_FRAME, SECRET_ICE_FRAME } from '../config/passage';
import {
  clearApproach,
  creviceMouth,
} from '../environment/passage/SecretTunnel';
import type { Bounds, Vec3 } from '../config/world';
import type { SightCandidate } from '../discovery/journal';
import { ICE_SIGHTS } from '../discovery/sights';
import { IceEnvironment } from '../environment/ice/IceEnvironment';
import { prepareIceForms } from '../environment/ice/IceForms';
import { IceGarden } from '../environment/ice/IceGarden';
import { IceLife } from '../environment/ice/IceLife';
import { IceRare } from '../environment/ice/IceRare';
import { IceExtras } from '../environment/ice/IceExtras';
import { iceHabitat, iceSpecies } from '../environment/ice/IceSchools';
import { OuterSchools } from '../environment/outer/OuterSchools';
import { iceLimits } from '../creatures/iceLife';
import { solidGround } from '../creatures/solidGround';
import type { PlayerPresence } from '../fish/FishDiverReaction';
import { easeInIce, iceFloor } from '../environment/ice/IceTerrain';
import { MarineSnow } from '../environment/shared/MarineSnow';
import type { CollisionWorld } from '../player/collision';
import {
  ColliderGrid,
  TerrainCollisionWorld,
} from '../player/terrainCollision';
import type { WaterWorld } from './WaterWorld';
import { WorldPreparation } from './WorldPreparation';
import { warmUpScene } from './warmUp';
import { packLargeGeometry } from '../environment/shared/packAttributes';
import {
  nextFrame,
  spareFrame,
  Staging,
  type BuildStats,
  type FrameWait,
} from './StagedBuild';

export interface IceLibraries {
  /** The tank's fish loader (for the animals to come in later passes). */
  readonly fish: AssetLoader;
  readonly soundSpots: number;
  /** V0.8 Pass 093: how long the build waits for the authored rock (ms; default GEOLOGY_WAIT_MS). */
  readonly geologyWaitMs?: number;
}

/**
 * v0.6 Pass 046: the waters under the ice, as a water world: the environment and its garden, cold
 * clear blue water and drifting particles, lit like the other worlds (so programs are shared).
 * Its animals come in Passes 047–048.
 */
/**
 * How the props and terrain under the ice are drawn (see `Scenery`). The glass sponges, platelets
 * and brinicles keep their one draw: they are translucent, and drawing them in another order
 * changes how they blend.
 */
const ICE_SCENERY: SceneryOptions = {
  props: {
    'Anemone crowns': { far: 'iceAnemoneCrown' },
    'Anemone columns': { far: 'iceAnemoneColumn' },
    'Soft corals': { far: 'iceSoftCoral' },
    'Feather stars': { far: 'iceFeatherStar', moving: true },
    'Antarctic sea stars': { far: 'seaStar' },
    'Antarctic scallops': { far: 'iceScallop', moving: true },
    'Sea pens': { far: 'iceSeaPen', moving: true },
    'Sea urchins': { far: 'iceUrchin' },
    'Brittle stars': { far: 'iceBrittleStar' },
    'Sea cucumbers': { far: 'iceCucumber' },
    Dropstones: { far: 'iceDropstone' },
    'Krill swarm': { far: 'krill', moving: true },
    'Salp chains': { far: 'iceSalp', moving: true },
    'Sea butterflies': { far: 'seaButterfly', moving: true },
    'Bushy brown algae': { far: 'plant' },
    'Giant strap algae': {},
    // See-through: culled only, which keeps their order.
    'Glass sponges': {},
    'Platelet ice': {},
    Brinicles: {},
  },
  tiles: ['Icebergs and sea ice', 'Ice seabed', 'Dropstones'],
  swim: ICE.bounds,
};
export class UnderIceScene implements WaterWorld {
  readonly id = 'ice' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.08, 120);
  readonly environment: IceEnvironment;
  readonly garden: IceGarden;
  /** v0.6 Pass 046 review: how long each piece took to build (see `UnderIceScene.build`). */
  buildStats?: BuildStats;
  /** Pass 027C.2: the world's growth placement (diagnostics). */
  attachment?: WorldAttachment;
  /** Astra A12B: the water behind everything, brighter above and darker below. */
  private readonly openWater = new WaterBackdrop('ice');
  readonly snow = new MarineSnow({
    count: 380,
    reach: 11,
    size: 0.02,
    color: 0xe8f4ff,
    opacity: 0.3,
    sink: 0.015,
    wander: 0.025,
  });
  readonly sightings: SightCandidate[] = [];
  /** v0.6 Pass 046 review: how far it has got, and which parts loaded. */
  readonly preparation = new WorldPreparation();
  readonly soundSpots: Vec3[] = [];
  /** Resolves once it can be entered: built and its shaders compiled. */
  readonly prepared: Promise<boolean>;
  private readonly world: TerrainCollisionWorld;
  private readonly lights: THREE.Light[] = [];
  /** Playtest: the secret tunnel's mouth, the way round to the outer reef. */
  // Playtest: the same crevice formation as every other world tunnel, solid.
  private readonly secret = creviceMouth(SECRET_ICE_FRAME, 1, 'polar');
  private readonly size = new THREE.Vector2();
  visibility?: Scenery;
  private ready = false;
  /** v0.6 Pass 047: its everyday life. */
  life?: IceLife;
  /** v0.6 Pass 048: its rare encounters. */
  rare?: IceRare;
  /** v0.6 Pass 052: its detail and drifting life, and its mid-water school. */
  readonly extras: IceExtras;
  schools?: OuterSchools;
  minis?: IceMinis;
  private disposed = false;

  /**
   * v0.6 Pass 046 review: build the waters under the ice a piece per frame (ice and rock, garden), so no
   * one frame carries it all; resolves undefined if no longer wanted while building.
   */
  static async build(
    renderer: THREE.WebGLRenderer,
    libraries: IceLibraries,
    frame: FrameWait = spareFrame,
    wanted: () => boolean = () => true,
  ): Promise<UnderIceScene | undefined> {
    const stage = new Staging(frame, wanted);
    // V0.8 Pass 093: the authored rock for the dropstones and outcrops, held only while building.
    const geology = await acquireGeology(
      libraries.fish,
      libraries.geologyWaitMs,
    );
    try {
      if (!(await prepareIceForms(frame, wanted))) {
        return undefined;
      }
      const waters = await stage.step(
          'ice and rock',
          () =>
            new IceEnvironment(
              geology ? new Geology(geology.model) : undefined,
              true,
            ),
        ),
        // Spread over frames: the seabed, icebergs, sea ice and stones, a piece at a time.
        environment = await stage.run('ice and rock pieces', waters.build()),
        garden = await stage.step(
          'garden',
          () => new IceGarden(environment.stones),
        ),
        // Pass 027C.2: the garden attached to the visible mud and stone (shared system).
        // Spread over frames: the gardens' placement is the longest part of the build.
        attachment = await stage.run(
          'attachment',
          attachIceGrowthSteps(
            environment.root,
            garden,
            placementMemo('ice', ICE_PLACEMENTS),
          ),
        ),
        // v0.6 Pass 052: more detail and life (brinicles, seabed life, jellyfish, salps).
        extras = await stage.step('detail', () => {
          // Playtest: the gardens' boulders are solid, and so are the glass sponges.
          environment.colliders.push(
            ...(attachment.gardens?.colliders ?? []),
            ...garden.solids(),
          );
          return new IceExtras(environment.stones);
        }),
        scene = await stage.step(
          'scene',
          () =>
            new UnderIceScene(renderer, libraries, {
              environment,
              garden,
              extras,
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
    libraries: IceLibraries,
    parts: {
      readonly environment: IceEnvironment;
      readonly garden: IceGarden;
      readonly extras: IceExtras;
    },
  ) {
    this.environment = parts.environment;
    this.extras = parts.extras;
    this.scene.name = 'Under the ice';
    const profile = WATER_PROFILES.ice;
    this.scene.background = new THREE.Color(profile.water);
    this.scene.fog = new THREE.FogExp2(profile.water, profile.fogDensity);
    this.garden = parts.garden;
    this.scene.add(
      this.secret.root,
      this.environment.root,
      this.garden.root,
      this.extras.root,
      this.snow.points,
      this.openWater.mesh,
    );
    this.sightings.push(...this.extras.sightings);
    // The same kinds and number of lights as the tank: a cold sky light (the ice glowing above,
    // the seabed dark below), the sun low and pale through the ice, and a blue fill.
    const { sky, sun, fill } = createLightRig(profile);
    this.lights.push(sky, sun, fill);
    this.scene.add(sky, sun, fill);
    this.world = new TerrainCollisionWorld(
      new ColliderGrid(
        // Playtest: no ice-world rock stands in front of the tunnel to the outer reef.
        clearApproach(
          this.scene,
          [...this.environment.colliders, ...this.secret.colliders],
          this.secret,
          SECRET_ICE_FRAME,
          1,
        ),
      ),
      ICE.bounds,
      iceFloor,
    );
    const stones = this.environment.stones;
    for (let i = 0; i < libraries.soundSpots; i++) {
      const s = stones[(i * 5) % Math.max(1, stones.length)];
      this.soundSpots.push(
        s ? { x: s.x, y: s.y + 2, z: s.z } : { x: 0, y: 4, z: -30 },
      );
    }
    // The place counts as seen from a few spots out of the tunnel; the garden's kinds close by.
    for (const [x, z] of [
      [0, -14],
      [-6, -28],
      [8, -42],
    ])
      this.sightings.push({
        ...ICE_SIGHTS.place,
        position: { x, y: 5, z },
        radius: 4,
      });
    const g = this.garden.spots;
    for (const [kind, sight, radius] of [
      ['sponge', ICE_SIGHTS.sponge, 1.2],
      ['coral', ICE_SIGHTS.coral, 0.9],
      ['anemone', ICE_SIGHTS.anemone, 0.8],
      ['star', ICE_SIGHTS.star, 0.8],
      ['feather', ICE_SIGHTS.feather, 0.8],
    ] as const)
      for (const p of g[kind])
        this.sightings.push({ ...sight, position: p, radius });
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(
      ICE_FRAME.origin.x,
      ICE_FRAME.origin.y,
      ICE_FRAME.origin.z,
    );
    this.prepared = this.prepare(libraries.fish).then(
      (ok) => ok,
      (error: unknown) => {
        console.error(
          'Cozy Diver: the waters under the ice could not be prepared.',
          error,
        );
        this.preparation.fail();
        if (!this.disposed) this.ready = true;
        return !this.disposed;
      },
    );
  }
  private async prepare(fish: AssetLoader): Promise<boolean> {
    // v0.6 Pass 047: its life, on the seabed (and its stones), under the ice, inside the walls.
    await nextFrame();
    if (this.disposed) return false;
    const minis = new IceMinis(this.environment, this.garden, this.extras.root);
    this.minis = minis;
    await spareFrame();
    if (this.disposed) return false;
    const stones = this.environment.stones,
      ground = (x: number, z: number): number => {
        let g = iceFloor(x, z);
        for (const s of stones)
          if (Math.hypot(s.x - x, s.z - z) < s.size * 0.6)
            g = Math.max(g, s.y + s.size * 0.6);
        return g;
      };
    const life = new IceLife(
      fish,
      ground,
      stones,
      solidGround(iceFloor, [
        ...this.environment.colliders,
        ...this.secret.colliders,
      ]),
    );
    this.life = life;
    const rare = new IceRare(fish, iceLimits(ground), this.sightings);
    this.rare = rare;
    rare.arrive(this.roll);
    const schools = new OuterSchools(iceHabitat(), iceSpecies(), fish);
    this.schools = schools;
    await Promise.all([
      this.preparation.track('miniatures', minis.load(fish)),
      this.preparation.track('wildlife', life.ready),
      this.preparation.track('rare encounters', rare.ready),
      this.preparation.track('schools', schools.ready),
    ]);
    if (this.disposed) return false;
    this.scene.add(life.root, rare.root, schools.root, minis.root);
    this.sightings.push(...minis.sightings);
    // The school counts as seen from close by its leading fish (it carries its sighting with it).
    const lead = schools.fish.simulation.fish[0];
    if (lead)
      this.sightings.push({
        ...ICE_SIGHTS.silverfish,
        position: lead.position,
        radius: 4,
      });
    this.sightings.push(...life.sightings);
    // Beta playtest (iPhone memory): 8-bit normals and colours for the large terrain meshes,
    // before anything is uploaded.
    packLargeGeometry(this.scene);
    // A frame between the long steps, so a swimmer near the passage feels none of them.
    await spareFrame();
    if (this.disposed) return false;
    // The animals have chosen their homes among the full models: from here on, only what is seen.
    this.visibility = new Scenery([this.scene], ICE_SCENERY);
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
    this.preparation.settle();
    this.ready = true;
    return true;
  }
  /** The swimmer has entered: `roll` decides which of the rare visitors come this time. */
  arrive(roll = new VisitRoll()): void {
    this.roll = roll;
    this.rare?.arrive(roll);
  }
  get bounds(): Bounds {
    return ICE.bounds;
  }
  get collision(): CollisionWorld {
    return this.world;
  }
  get isReady(): boolean {
    return this.ready && !this.disposed;
  }
  ease(p: Vec3, dir: Vec3): Vec3 {
    return easeInIce(p, dir);
  }
  render(
    time: number,
    reducedMotion: boolean,
    dt: number,
    active: boolean,
    player: PlayerPresence,
  ): void {
    if (this.disposed) return;
    // Playtest: the seabed's dull caustics follow simulation time (frozen under reduced motion).
    advanceCaustics(time, reducedMotion);
    lightAnimals('ice');
    this.openWater.look();
    this.renderer.getDrawingBufferSize(this.size);
    const aspect = this.size.x / Math.max(1, this.size.y);
    if (Math.abs(this.camera.aspect - aspect) > 1e-6) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    this.environment.update(dt, active, reducedMotion);
    this.environment.updatePassages(this.camera.position);
    this.garden.update(dt, active, reducedMotion);
    this.extras.update(dt, active, reducedMotion, player);
    // Only once warmed up, so everything is drawn (and compiled) in the warm-up first.
    if (this.ready) {
      this.minis?.update(dt, active, reducedMotion);
      this.life?.update(dt, active, reducedMotion, player, this.camera);
      this.rare?.update(dt, active, reducedMotion, player, this.camera);
      this.schools?.update(dt, active, reducedMotion, player, this.camera);
    }
    this.snow.update(dt, active, reducedMotion, this.camera.position);
    if (this.ready) this.visibility?.update(this.camera);
    this.minis?.detail.update(this.camera);
    this.renderer.render(this.scene, this.camera);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.visibility?.dispose();
    this.secret.dispose();
    this.preparation.dispose();
    this.ready = false;
    this.minis?.dispose();
    this.garden.dispose();
    this.life?.dispose();
    this.rare?.dispose();
    this.schools?.dispose();
    this.extras.dispose();
    this.snow.dispose();
    this.openWater.dispose();
    // Beta playtest (iPhone reloads): the coral gardens and occupancy went unreleased, so every
    // return to a released world leaked its gardens.
    this.attachment?.dispose();
    this.attachment = undefined;
    this.environment.dispose();
    this.lights.forEach((l) => l.dispose());
    this.scene.clear();
  }
}
