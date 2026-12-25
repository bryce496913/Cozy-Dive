import { VisitRoll } from '../creatures/visitRoll';
import { Scenery, type SceneryOptions } from './Scenery';
import { BlockerPool, type Blocker } from '../player/creatureBlock';
import { WreckInteriorLife } from '../environment/wreck/WreckInteriorLife';
import {
  clearApproach,
  creviceMouth,
} from '../environment/passage/SecretTunnel';
import { WRECK_LINK_FRAME } from '../config/passage';
import * as THREE from 'three';
import { WATER_PROFILES } from '../config/waterProfiles';
import { lightAnimals } from './atmosphere/AnimalLight';
import { WaterBackdrop } from './atmosphere/WaterBackdrop';
import { createLightRig } from './atmosphere/lightRig';
import type { AssetLoader } from '../assets/AssetLoader';
import type { PlayerPresence } from '../fish/FishDiverReaction';
import { WreckMinis } from '../environment/wreck/WreckMinis';
import {
  TIGER_SHARK_NAME,
  WreckExtras,
} from '../environment/wreck/WreckExtras';
import { RemoraRiders } from '../environment/shared/RemoraRiders';
import { WreckLife } from '../environment/wreck/WreckLife';
import { WRECK, WRECK_FRAME } from '../config/wreck';
import type { Bounds, Vec3 } from '../config/world';
import type { SightCandidate } from '../discovery/journal';
import { WRECK_SIGHTS } from '../discovery/sights';
import { WreckEnvironment } from '../environment/wreck/WreckEnvironment';
import { ShipwreckModel } from '../environment/wreck/ShipwreckModel';
import {
  DECK_TOP,
  easeInWreck,
  fromShip,
  hullX,
  wreckFloor,
  wreckShade,
  SHIP,
  SHIP_POSE,
} from '../environment/wreck/WreckLayout';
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

export interface WreckLibraries {
  /** The tank's fish loader (for the wreck's fish). */
  readonly fish: AssetLoader;
  readonly soundSpots: number;
}

/**
 * Playtest: the darkness inside the ship's openings: nested shells, each this opaque and this
 * far (m) inside the last, so a look in fades from dim to black over a metre or two.
 */
const DARK_SHELL = { layers: 5, step: 0.32, opacity: 0.38 };
/** How far the torch reaches ahead of the eye to aim (m). */
const AIM = 5;

/**
 * The shipwreck, as a water world: a dim, deep cavern under the kelp forest with an old freighter
 * on its floor. Inside the ship (the hold, the bridge) the cavern's light falls away and the
 * swimmer's torch comes on by itself, fading out again on the way back out. The torch is always in
 * the scene (dark when not needed), so turning it on never compiles anything.
 */
/** How the wreck and its cavern are drawn (see `Scenery`; the ship lists its own growth). */
const WRECK_SCENERY: SceneryOptions = {
  props: { 'Wreck hold shrimp': { far: 'holdShrimp', moving: true } },
  tiles: [
    'Wreck hull',
    'Wreck sand',
    'Wreck hold',
    'Wreck hold maze',
    'Wreck made fittings',
  ],
  cell: 16,
  swim: WRECK.bounds,
};
export class ShipwreckScene implements WaterWorld {
  readonly id = 'wreck' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.08, 120);
  readonly environment: WreckEnvironment;
  buildStats?: BuildStats;
  /** Astra A12B: the water behind everything, brighter above and darker below. */
  private readonly openWater = new WaterBackdrop('wreck');
  readonly snow = new MarineSnow({
    count: 420,
    reach: 10,
    size: 0.02,
    color: 0xd8e6e0,
    opacity: 0.28,
    sink: 0.012,
    wander: 0.02,
  });
  readonly sightings: SightCandidate[] = [];
  readonly preparation = new WorldPreparation();
  readonly soundSpots: Vec3[] = [];
  readonly prepared: Promise<boolean>;
  /** How dark it is around the swimmer now (0 in the cavern … 1 deep inside the ship). */
  shade = 0;
  private beam?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private hold?: THREE.Group;
  private holdDark?: THREE.MeshBasicMaterial;
  readonly torch = new THREE.SpotLight(
    0xfff1d8,
    0,
    WRECK.torch.distance,
    WRECK.torch.angle,
    WRECK.torch.penumbra,
    1,
  );
  private readonly world: TerrainCollisionWorld;
  private readonly lights: THREE.Light[] = [];
  /** Playtest: crabs and shrimp inside the hold. */
  private readonly interior = new WreckInteriorLife();
  /** Playtest: the mouth of the tunnel between the shipwreck and the sea cave. */
  // Playtest: the same crevice formation as every other world tunnel, solid.
  private readonly link = creviceMouth(WRECK_LINK_FRAME, 1, 'cave');
  private readonly base: number[] = [];
  private readonly water = new THREE.Color(WATER_PROFILES.wreck.water);
  private readonly black = new THREE.Color(0x020405);
  private readonly fog: THREE.FogExp2;
  private readonly size = new THREE.Vector2();
  private readonly ahead = new THREE.Vector3();
  /** Draws only the props and terrain in view (also read by the validation tools). */
  visibility?: Scenery;
  private ready = false;
  private disposed = false;
  /** Its fish: the sea bass in the hold, and the schools round the ship. */
  life?: WreckLife;
  minis?: WreckMinis;
  extras?: WreckExtras;
  riders?: RemoraRiders;

  static async build(
    renderer: THREE.WebGLRenderer,
    libraries: WreckLibraries,
    frame: FrameWait = spareFrame,
    wanted: () => boolean = () => true,
  ): Promise<ShipwreckScene | undefined> {
    const stage = new Staging(frame, wanted);
    let ship: ShipwreckModel | undefined;
    try {
      ship = await ShipwreckModel.build(frame, wanted, 5101, (name, ms) =>
        stage.record(`wreck ${name}`, ms),
      );
      if (!ship) return undefined;
      const cavern = await stage.step(
          'cavern',
          () => new WreckEnvironment(ship, true),
        ),
        // Spread over frames: the growth's placement is most of the wreck's build.
        environment = await stage.run('growth', cavern.grow()),
        scene = await stage.step(
          'scene',
          () => new ShipwreckScene(renderer, libraries, environment),
        );
      scene.buildStats = stage.stats;
      return scene;
    } catch (error) {
      ship?.dispose();
      if (error === Staging.cancelled) return undefined;
      throw error;
    }
  }
  /** This visit's luck: who comes, drawn afresh on each entry (see `arrive`). */
  private roll = new VisitRoll();
  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    libraries: WreckLibraries,
    environment: WreckEnvironment,
  ) {
    this.environment = environment;
    this.scene.name = 'Shipwreck';
    this.scene.background = this.water.clone();
    this.fog = new THREE.FogExp2(
      WATER_PROFILES.wreck.water,
      WATER_PROFILES.wreck.fogDensity,
    );
    this.scene.fog = this.fog;
    this.scene.add(
      this.interior.root,
      environment.root,
      this.link.root,
      this.snow.points,
      this.openWater.mesh,
    );
    // Dim light from far above (through the kelp and the shaft), deep blue-green fill.
    const { sky, sun, fill } = createLightRig(WATER_PROFILES.wreck);
    this.lights.push(sky, sun, fill);
    this.base.push(sky.intensity, sun.intensity, fill.intensity);
    this.scene.add(sky, sun, fill, this.torch, this.torch.target);
    this.world = new TerrainCollisionWorld(
      new ColliderGrid(
        // Playtest: nothing in the cavern blocks the way into the tunnel to the cave.
        clearApproach(
          this.scene,
          [...environment.colliders, ...this.link.colliders],
          this.link,
          WRECK_LINK_FRAME,
          1,
        ),
      ),
      WRECK.bounds,
      wreckFloor,
    );
    // Pass 029 cleanup: build the hold's darkness now (it was made on the first frame), so the
    // scene's warm-up compiles it with everything else: no first-sight hitch at the openings.
    this.light(0, false);
    for (let i = 0; i < libraries.soundSpots; i++) {
      const a = (i / Math.max(1, libraries.soundSpots)) * Math.PI * 2;
      this.soundSpots.push({
        x: Math.cos(a) * 14,
        y: 4,
        z: -32 + Math.sin(a) * 18,
      });
    }
    // The place counts as seen from above the deck; the hold and the bridge from inside them.
    this.sightings.push(
      { ...WRECK_SIGHTS.place, position: { x: 0, y: 11, z: -30 }, radius: 6 },
      {
        ...WRECK_SIGHTS.hold,
        position: fromShip({ x: 0, y: 3.5, z: -32 }, { x: 0, y: 0, z: 0 }),
        radius: 3,
      },
      {
        ...WRECK_SIGHTS.bridge,
        position: fromShip(
          { x: 0, y: DECK_TOP + 1.4, z: -19.5 },
          { x: 0, y: 0, z: 0 },
        ),
        radius: 2,
      },
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(
      WRECK_FRAME.origin.x,
      WRECK_FRAME.origin.y,
      WRECK_FRAME.origin.z,
    );
    this.prepared = this.prepare(libraries.fish).then(
      (ok) => ok,
      (error: unknown) => {
        console.error(
          'Cozy Diver: the shipwreck could not be prepared.',
          error,
        );
        this.preparation.fail();
        if (!this.disposed) this.ready = true;
        return !this.disposed;
      },
    );
  }
  private async prepare(fish: AssetLoader): Promise<boolean> {
    await nextFrame();
    if (this.disposed) return false;
    const life = new WreckLife(fish);
    this.life = life;
    const minis = new WreckMinis(this.environment);
    this.minis = minis;
    const extras = new WreckExtras(this.environment.root);
    this.extras = extras;
    extras.arrive(this.roll);
    life.dolphins.arrive(this.roll);
    const riders = new RemoraRiders(
      this.scene,
      [TIGER_SHARK_NAME, 'Manta ray'],
      this.sightings,
    );
    this.riders = riders;
    await Promise.all([
      this.preparation.track('wreck creatures', extras.load(fish)),
      riders.load(fish),
      this.preparation.track('wildlife', life.ready),
      this.preparation.track('rare miniatures', minis.load(fish)),
    ]);
    if (this.disposed) return false;
    this.scene.add(life.root, minis.root, extras.root);
    this.sightings.push(...minis.sightings, ...extras.sightings);
    riders.update(1, false, false);
    this.sightings.push(...life.sightings);
    // Compiled with the torch lit, so it never compiles on the way into the ship.
    this.torch.intensity = WRECK.torch.intensity;
    // Beta playtest (iPhone memory): 8-bit normals and colours for the large terrain meshes,
    // before anything is uploaded.
    packLargeGeometry(this.scene);
    // A frame between the long steps, so a swimmer near the passage feels none of them.
    await spareFrame();
    if (this.disposed) return false;
    // Wildlife has chosen its homes and resting routes against the full models: from here on,
    // only what is seen of the ship, its growth and the sand.
    const { ship } = this.environment;
    ship.prepareGrowthDetail();
    this.visibility = new Scenery(
      [this.scene],
      WRECK_SCENERY,
      ship.growthMeshes.map(({ mesh }) => ({
        mesh,
        far: ship.distantGrowth.get(mesh),
      })),
    );
    this.visibility.prime();
    await spareFrame();
    if (this.disposed) return false;
    await warmUpScene(
      this.renderer,
      this.scene,
      this.camera,
      () => !this.disposed,
    );
    this.torch.intensity = 0;
    if (this.disposed) return false;
    this.preparation.settle();
    this.ready = true;
    return true;
  }
  /** The swimmer has entered: `roll` decides which of the rare visitors come this time. */
  arrive(roll = new VisitRoll()): void {
    this.roll = roll;
    this.extras?.arrive(roll);
    this.life?.dolphins.arrive(roll);
  }
  get bounds(): Bounds {
    return WRECK.bounds;
  }
  get collision(): CollisionWorld {
    return this.world;
  }
  get isReady(): boolean {
    return this.ready && !this.disposed;
  }
  ease(p: Vec3, dir: Vec3): Vec3 {
    return easeInWreck(p, dir);
  }
  /** Ease the darkness towards how far inside the ship the eye is, and light the torch to match. */
  private light(dt: number, active: boolean): void {
    const want = wreckShade(this.camera.position),
      step = Math.min(Math.max(dt, 0), 0.1) * WRECK.dim,
      eye = this.camera.position;
    // Playtest: the shaft's light column fades out round a swimmer passing down through it (seen
    // from inside, the additive cone read as a flat glowing sheet), and back in once clear of it.
    this.beam ??= this.scene.getObjectByName('Wreck shaft light') as
      THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
    if (this.beam) {
      const d = Math.hypot(eye.x - WRECK.shaft.x, eye.z - WRECK.shaft.z);
      this.beam.material.opacity =
        eye.y > SHIP.deck - 1 ? THREE.MathUtils.clamp((d - 1.4) / 3, 0, 1) : 1;
    }
    // Playtest: the hold reads dark from outside (its openings and side cuts are inviting black),
    // and the darkness is lifted the moment the swimmer is inside, where the torch takes over.
    if (!this.hold) {
      // Playtest: the openings fade into darkness rather than reading as flat black. Each dark
      // space is filled with nested shells of thin darkness, so a look in through a hatch or a
      // breach finds the first metre or so dimly, then nothing: the deeper the look, the more
      // shells it passes through. Built in the ship's frame and placed by her pose.
      const dark = new THREE.MeshBasicMaterial({
          color: 0x010406,
          side: THREE.FrontSide,
          // Playtest: fogged like everything else, so the openings fade into the murk with
          // distance instead of showing black from across the cavern.
          transparent: true,
          opacity: DARK_SHELL.opacity,
          depthWrite: false,
        }),
        group = new THREE.Group(),
        piece = (
          half: number,
          y0: number,
          y1: number,
          z0: number,
          z1: number,
        ) => {
          // Playtest: kept inside the hull, which rounds in at the bilge and narrows to the bow
          // (the shells' corners showed through its bottom plating).
          half = Math.min(half, hullX(z0, y0) - 0.35, hullX(z1, y0) - 0.35);
          for (let i = 0; i < DARK_SHELL.layers; i++) {
            const inset = i * DARK_SHELL.step,
              w = 2 * (half - inset),
              h = y1 - y0 - 2 * inset,
              d = z1 - z0 - 2 * inset;
            if (w <= 0.2 || h <= 0.2 || d <= 0.2) break;
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark);
            m.position.set(0, (y0 + y1) / 2, (z0 + z1) / 2);
            m.renderOrder = 2 + i;
            group.add(m);
          }
        };
      const lo = SHIP.hold.floor;
      piece(
        SHIP.half - 0.2,
        lo,
        SHIP.deck - 0.1,
        SHIP.foreZ - 0.2,
        SHIP.aftZ + 0.2,
      );
      piece(
        (SHIP.half - 0.2) * 0.62,
        lo,
        SHIP.deck - 0.4,
        SHIP.foreZ - 4.5,
        SHIP.foreZ - 0.2,
      );
      piece(
        (SHIP.half - 0.2) * 0.78,
        lo,
        SHIP.deck - 0.3,
        SHIP.aftZ + 0.2,
        SHIP.aftZ + 3.5,
      );
      // Playtest: the deckhouse and the wheelhouse read dark from outside too.
      const b = SHIP.bridge,
        wh = SHIP.wheelhouse;
      piece(
        b.half - b.wall - 0.05,
        DECK_TOP + 0.05,
        b.top - 0.05,
        b.foreZ + b.wall + 0.05,
        b.aftZ - b.wall - 0.05,
      );
      // Playtest: set well back from the wheelhouse windows, so the panes are not flush with
      // the darkness (it flickered against them).
      piece(
        wh.half - 0.6,
        b.top + 0.4,
        wh.top - 0.3,
        wh.foreZ + 0.6,
        wh.aftZ - 0.6,
      );
      group.name = 'Wreck hold darkness';
      group.matrixAutoUpdate = false;
      group.matrix.copy(SHIP_POSE);
      this.scene.add(group);
      this.hold = group;
      this.holdDark = dark;
    }
    // Lifted as the swimmer goes in (the shade rises), so the torch takes over smoothly.
    if (this.holdDark) {
      this.holdDark.opacity = DARK_SHELL.opacity * (1 - want);
      this.hold!.visible = want < 0.995;
    }
    if (active)
      this.shade += Math.max(-step, Math.min(step, want - this.shade));
    const k = this.shade,
      dim = 1 - WRECK.darkness * k;
    this.lights.forEach((l, i) => {
      l.intensity = this.base[i] * dim;
    });
    (this.scene.background as THREE.Color).copy(this.water).lerp(this.black, k);
    this.fog.color.copy(this.water).lerp(this.black, k);
    this.torch.intensity = WRECK.torch.intensity * k;
    this.torch.visible = k > 0.001;
    // From the eye, along the look.
    this.torch.position.copy(this.camera.position);
    this.camera.getWorldDirection(this.ahead);
    this.torch.target.position
      .copy(this.camera.position)
      .addScaledVector(this.ahead, AIM);
    this.torch.target.updateMatrixWorld();
  }
  /** Playtest: the wreck's large animals (sharks, rays, turtles, groupers), solid to the swimmer. */
  private readonly blocked = new BlockerPool();
  blockers(): readonly Blocker[] {
    const pool = this.blocked.reset(),
      l = this.life;
    if (!l) return pool.list;
    pool
      .add(l.shark.pose.position, 0.6)
      .add(l.turtle.pose.position, 0.6)
      .add(l.manta.pose.position, 1.6)
      .add(l.sleeper.position, 0.55)
      .add(l.patrol.pose.position, 0.6)
      .add(l.sternGrouper.position, 0.6);
    for (const r of l.rays) pool.add(r.pose.position, 0.9);
    for (const b of l.blacktips) pool.add(b.pose.position, 0.55);
    for (const g of l.hullGroupers) pool.add(g.position, 0.6);
    return pool.list;
  }
  render(
    _time: number,
    reducedMotion: boolean,
    dt: number,
    active: boolean,
    player?: PlayerPresence,
  ): void {
    if (this.disposed) return;
    this.renderer.getDrawingBufferSize(this.size);
    const aspect = this.size.x / Math.max(1, this.size.y);
    if (Math.abs(this.camera.aspect - aspect) > 1e-6) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    this.light(dt, active);
    lightAnimals('wreck', 1 - WRECK.animalDarkness * this.shade);
    this.openWater.look();
    // Only once warmed up, so everything is drawn (and compiled) in the warm-up first.
    if (this.ready && player)
      this.life?.update(dt, active, reducedMotion, player, this.camera);
    if (this.ready) {
      this.minis?.update(dt, active, reducedMotion, player);
      this.extras?.update(dt, active, reducedMotion, player);
      this.riders?.update(dt, active, reducedMotion);
    }
    if (player) this.interior.update(dt, active, reducedMotion, player);
    this.snow.update(dt, active, reducedMotion, this.camera.position);
    this.environment.updatePassages(this.camera.position);
    this.environment.ship.update(dt, active, reducedMotion);
    if (this.ready) this.visibility?.update(this.camera);
    this.minis?.detail.update(this.camera);
    this.renderer.render(this.scene, this.camera);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.visibility?.dispose();
    this.link.dispose();
    this.hold?.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
    this.holdDark?.dispose();
    this.interior.dispose();
    this.preparation.dispose();
    this.ready = false;
    this.life?.dispose();
    this.minis?.dispose();
    this.riders?.dispose();
    this.extras?.dispose();
    this.snow.dispose();
    this.openWater.dispose();
    this.environment.dispose();
    this.lights.forEach((l) => l.dispose());
    this.torch.dispose();
    this.scene.clear();
  }
}
