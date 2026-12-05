import { secretMouth } from '../environment/passage/SecretTunnel';
import { WRECK_LINK_FRAME } from '../config/passage';
import * as THREE from 'three';
import { WATER_PROFILES } from '../config/waterProfiles';
import { createLightRig } from './atmosphere/lightRig';
import type { AssetLoader } from '../assets/AssetLoader';
import type { PlayerPresence } from '../fish/FishDiverReaction';
import { WreckMinis } from '../environment/wreck/WreckMinis';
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
  wreckFloor,
  wreckShade,
  SHIP,
  SHIP_POSE,
  SHIP_SPAN,
  toShip,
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
import {
  nextFrame,
  Staging,
  type BuildStats,
  type FrameWait,
} from './StagedBuild';

export interface WreckLibraries {
  /** The tank's fish loader (for the wreck's fish). */
  readonly fish: AssetLoader;
  readonly soundSpots: number;
}

/** How far the torch reaches ahead of the eye to aim (m). */
const AIM = 5;

/**
 * The shipwreck, as a water world: a dim, deep cavern under the kelp forest with an old freighter
 * on its floor. Inside the ship (the hold, the bridge) the cavern's light falls away and the
 * swimmer's torch comes on by itself, fading out again on the way back out. The torch is always in
 * the scene (dark when not needed), so turning it on never compiles anything.
 */
export class ShipwreckScene implements WaterWorld {
  readonly id = 'wreck' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.08, 120);
  readonly environment: WreckEnvironment;
  buildStats?: BuildStats;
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
  private readonly shipEye = { x: 0, y: 0, z: 0 };
  /** Playtest: the mouth of the tunnel between the shipwreck and the sea cave. */
  private readonly link = secretMouth(WRECK_LINK_FRAME, 1, 'wreck', wreckFloor);
  private readonly base: number[] = [];
  private readonly water = new THREE.Color(WATER_PROFILES.wreck.water);
  private readonly black = new THREE.Color(0x020405);
  private readonly fog: THREE.FogExp2;
  private readonly size = new THREE.Vector2();
  private readonly ahead = new THREE.Vector3();
  private ready = false;
  private disposed = false;
  /** Its fish: the sea bass in the hold, and the schools round the ship. */
  life?: WreckLife;
  minis?: WreckMinis;

  static async build(
    renderer: THREE.WebGLRenderer,
    libraries: WreckLibraries,
    frame: FrameWait = nextFrame,
    wanted: () => boolean = () => true,
  ): Promise<ShipwreckScene | undefined> {
    const stage = new Staging(frame, wanted);
    let ship: ShipwreckModel | undefined;
    try {
      ship = await ShipwreckModel.build(frame, wanted, 5101, (name, ms) =>
        stage.record(`wreck ${name}`, ms),
      );
      if (!ship) return undefined;
      const environment = await stage.step(
          'cavern',
          () => new WreckEnvironment(ship),
        ),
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
    this.scene.add(environment.root, this.link.root, this.snow.points);
    // Dim light from far above (through the kelp and the shaft), deep blue-green fill.
    const { sky, sun, fill } = createLightRig(WATER_PROFILES.wreck);
    this.lights.push(sky, sun, fill);
    this.base.push(sky.intensity, sun.intensity, fill.intensity);
    this.scene.add(sky, sun, fill, this.torch, this.torch.target);
    this.world = new TerrainCollisionWorld(
      new ColliderGrid(environment.colliders),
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
    await Promise.all([
      this.preparation.track('wildlife', life.ready),
      this.preparation.track('rare miniatures', minis.load(fish)),
    ]);
    if (this.disposed) return false;
    this.scene.add(life.root, minis.root);
    this.sightings.push(...minis.sightings);
    this.sightings.push(...life.sightings);
    // Compiled with the torch lit, so it never compiles on the way into the ship.
    this.torch.intensity = WRECK.torch.intensity;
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
        eye.y > SHIP_SPAN.deck - 1
          ? THREE.MathUtils.clamp((d - 1.4) / 3, 0, 1)
          : 1;
    }
    // Playtest: the hold reads dark from outside (its openings and side cuts are inviting black),
    // and the darkness is lifted the moment the swimmer is inside, where the torch takes over.
    if (!this.hold) {
      // The hold's straight run, and narrower pieces towards the bow and stern (inside the hull's
      // taper), so every opening along the ship looks into darkness.
      const dark = new THREE.MeshBasicMaterial({
          color: 0x010406,
          // Playtest: solid from outside (front faces), so every opening reads as darkness and
          // nothing inside shows until the swimmer enters and the torch comes on.
          side: THREE.FrontSide,
          fog: false,
        }),
        group = new THREE.Group(),
        piece = (half: number, z0: number, z1: number, top: number) => {
          const m = new THREE.Mesh(
            new THREE.BoxGeometry(2 * half, top - SHIP.keel - 0.15, z1 - z0),
            dark,
          );
          m.position.set(0, (top + SHIP.keel + 0.15) / 2, (z0 + z1) / 2);
          group.add(m);
        };
      piece(
        SHIP.half - 0.2,
        SHIP.foreZ - 0.2,
        SHIP.aftZ + 0.2,
        SHIP.deck - 0.1,
      );
      piece(
        (SHIP.half - 0.2) * 0.62,
        SHIP.foreZ - 4.5,
        SHIP.foreZ - 0.2,
        SHIP.deck - 0.4,
      );
      piece(
        (SHIP.half - 0.2) * 0.78,
        SHIP.aftZ + 0.2,
        SHIP.aftZ + 3.5,
        SHIP.deck - 0.3,
      );
      group.name = 'Wreck hold darkness';
      // Pass 029D: built in the ship's frame, placed by her pose (list, trim, burial, size).
      group.matrixAutoUpdate = false;
      group.matrix.copy(SHIP_POSE);
      this.scene.add(group);
      this.hold = group;
    }
    // Pass 029D: in the ship's own frame (she is posed and enlarged in the cavern).
    const own = toShip(eye, this.shipEye),
      inside =
        Math.abs(own.x) < SHIP.half + 0.6 &&
        own.y > SHIP.keel - 0.5 &&
        own.y < SHIP.deck + 0.6 &&
        own.z > SHIP.foreZ - 5 &&
        own.z < SHIP.aftZ + 4;
    this.hold.visible = !inside && want < 0.02;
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
    // Only once warmed up, so everything is drawn (and compiled) in the warm-up first.
    if (this.ready && player)
      this.life?.update(dt, active, reducedMotion, player, this.camera);
    if (this.ready) this.minis?.update(dt, active, reducedMotion, player);
    this.snow.update(dt, active, reducedMotion, this.camera.position);
    this.environment.updatePassages(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.link.dispose();
    this.hold?.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.preparation.dispose();
    this.ready = false;
    this.life?.dispose();
    this.minis?.dispose();
    this.snow.dispose();
    this.environment.dispose();
    this.lights.forEach((l) => l.dispose());
    this.torch.dispose();
    this.scene.clear();
  }
}
