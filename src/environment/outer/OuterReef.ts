import { debrisMaterial, naturalMaterial } from '../shared/NaturalMaterials';
import { facetMaterial, SAND_TONE } from '../shared/TerrainFacets';
import type { SightCandidate } from '../../discovery/journal';
import {
  areaGardens,
  buildCoralGardensAsync,
  type CoralGardens,
  type GardenSpec,
  type GardenWorld,
} from '../shared/CoralGardens';
import { GARDEN_BOULDERS, OUTER_GARDENS } from '../shared/GardenConfig';
import { OUTER } from '../../config/passage';
import * as THREE from 'three';
import { nextFrame, type FrameWait } from '../../rendering/StagedBuild';
import { WATER_PROFILES } from '../../config/waterProfiles';
import { addCaustics } from '../../rendering/atmosphere/Caustics';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { AssetLease, AssetLoader } from '../../assets/AssetLoader';
import { isCollisionNode } from '../../assets/AssetValidation';
import type { ConvexCollider } from '../../player/collision';
import { triplanarMaterial } from '../../rendering/Triplanar';
import { authoredPlantGeometry } from '../AuthoredReef';
import { boxCollider } from '../passage/Crevice';
import { REEF_LAYOUT } from '../ReefLayout';
import { createRockGeometry } from '../RockGeometry';
import { rockCollider } from '../rockCollider';
import {
  coralGeometry,
  coralMaterial,
  coralMotion,
} from '../shared/CoralLibrary';
import { fittedPlant } from '../shared/VegetationLibrary';
import { shapeOf } from '../shared/AttachmentShape';
import {
  ATTACHMENT_PROFILES,
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
  placeAsset,
  type AttachmentProfile,
  type AttachmentRequest,
} from '../shared/SurfaceAttachment';
import { LevelInstances, type DetailLevel } from './LevelInstances';
import { seabedHeight } from './OuterTerrain';
import { ChristmasTreeWorms } from './ChristmasTreeWorms';
import {
  outerReefLayout,
  type ReefFamily,
  type ReefLayout,
  type ReefPlacement,
} from './OuterReefLayout';

/**
 * v0.4 Pass 024: the outer reef, dressed from the same authored reef library as the tank (rocks,
 * corals, soft corals, sea fans, seagrass, shells and rubble), so both places share one look.
 *
 * Every piece is instanced per template and detail level, re-sorted by distance a few times a
 * second, so the reef costs a fixed, small number of draws however many pieces it has. Rocks and
 * corals collide through their authored convex parts; fish get one coarse box per piece. The
 * library is leased from the tank's own loader, so nothing is decoded twice. If it cannot load,
 * plain procedural rocks stand in at the same places.
 */
/**
 * Detail distances (m), chosen from measured library budgets: rocks are 20k / 5k / 1.3k
 * triangles, massive corals 82k (5k far), branching 45k (16k far), plates 17k (no far level),
 * soft corals and fans 7-13k. Beyond the last distance a piece is not drawn (fog hides it).
 */
export const OUTER_DETAIL = {
  /**
   * Playtest fix (pop-in entering the outer reef). The murk is unchanged (`OUTER.fog`: about 96%
   * by 14 m); before, corals, plates and plants stopped being drawn at 14 m and shells at 10 m,
   * inside the murk you can still see into, so they appeared as the swimmer came out of the
   * tunnel. Now nothing appears, vanishes or changes shape nearer than `hidden`, where the haze
   * lets through about 0.1% of a colour (invisible), and cheap stand-ins (rocks' lightest level,
   * coral mounds) carry on to `drawn`, so the reef is already there long before it can be seen.
   * The near detail switches (a few metres away) are as before.
   */
  hidden: 20,
  drawn: 30,
  rock: [4.5, 12, 30],
  /** Large backdrop silhouettes get extra room for their footprint before disappearing. */
  backdrop: 36,
  /** Coral colonies: full, far level, then a 1.3k-triangle mound in their own colour. */
  massive: [3, 20, 30],
  branching: [4, 20],
  plate: 20,
  plant: 20,
  debris: 20,
  /** Re-sort when the eye has moved this far, or this often (s). */
  resortDistance: 1.5,
  resortInterval: 0.4,
} as const;
const CORAL_NODES: Partial<Record<ReefFamily, string>> = {
  branching: 'Coral_Branching',
  massive: 'Coral_Massive',
  plate: 'Coral_Plate',
};
const PLANT_NODES: Partial<Record<ReefFamily, string>> = {
  soft: 'Soft_Coral',
  fan: 'Sea_Fan',
  grass: 'Turtle_Grass',
  blade: 'Meadow_Blade',
};
export const OUTER_PLANT_MOTION: Partial<
  Record<ReefFamily, { sway: number; frequency: number }>
> = {
  soft: { sway: 0.06, frequency: 0.55 },
  fan: { sway: 0.035, frequency: 0.45 },
  grass: { sway: 0.07, frequency: 0.7 },
  blade: { sway: 0.075, frequency: 0.65 },
};

/** A library mesh's material (library pieces are single-material). */
export { hullTop } from '../../player/collision';
import { hullTop } from '../../player/collision';
/** Colonies and soft corals seated on the rock (or sand) actually beneath them. */
export function seatOnRocks(
  placements: readonly ReefPlacement[],
  rocks: readonly ConvexCollider[],
  ground: (x: number, z: number) => number,
): ReefPlacement[] {
  return placements.map((p) => {
    if (!SEATED.has(p.family)) return p;
    let top = ground(p.position.x, p.position.z);
    for (const c of rocks)
      top = Math.max(top, hullTop(c, p.position.x, p.position.z));
    return { ...p, position: { ...p.position, y: top - 0.12 } };
  });
}
/**
 * Pass 027C.2: the outer reef's own habitat overrides of the family profiles (its established
 * layout, not the tank's): massive heads grow on the sand flats as well as the rock (bommies on
 * the reef flat), and turtle grass roots in the sediment pockets on the reef tops too.
 */
const OUTER_PROFILES = {
  massive: {
    ...ATTACHMENT_PROFILES.massive,
    surfaces: [...ATTACHMENT_PROFILES.massive.surfaces, 'sand'],
  },
  seagrass: {
    ...ATTACHMENT_PROFILES.seagrass,
    surfaces: [...ATTACHMENT_PROFILES.seagrass.surfaces, 'reef'],
  },
} as const satisfies Record<string, AttachmentProfile>;
/** Pass 027C.2: families attached through the shared system (hard colonies first). */
const HARD = new Set<ReefFamily>(['branching', 'massive', 'plate']);
const ATTACHED = new Set<ReefFamily>([
  'branching',
  'massive',
  'plate',
  'soft',
  'fan',
  'grass',
  'blade',
]);
const SEATED = new Set<ReefFamily>([
  'branching',
  'massive',
  'plate',
  'soft',
  'fan',
]);
export function placementMatrix(p: ReefPlacement): THREE.Matrix4 {
  // Pass 027C.2: the validated attachment transform, once placed.
  if (p.attached) return new THREE.Matrix4().fromArray(p.attached);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(p.position.x, p.position.y, p.position.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw),
    new THREE.Vector3(p.scale.x, p.scale.y, p.scale.z),
  );
}

export class OuterReef {
  readonly root = new THREE.Group();
  /** Resolves true once dressed from the library (false: procedural stand-ins). */
  readonly ready: Promise<boolean>;
  /** Pass 029A: settles once the coral gardens stand (after `ready`; true if they were added). */
  grown: Promise<boolean> = Promise.resolve(false);
  /** Exact collision for the swimmer. */
  readonly colliders: ConvexCollider[] = [];
  /** Coarse obstacles for fish (one box per rock or colony). */
  readonly fishObstacles: ConvexCollider[] = [];
  /** The seabed's authored sand material, once ready (for the terrain mesh). */
  sand?: THREE.MeshStandardMaterial;
  /** The reef rock material, once ready (for the tunnel and cliff). */
  rock?: THREE.MeshStandardMaterial;
  readonly placements: readonly ReefPlacement[];
  readonly heads: ReefLayout['heads'];
  private readonly debris: Partial<
    Record<'shell' | 'rubble', THREE.MeshStandardMaterial>
  > = {};
  private readonly sets: LevelInstances[] = [];
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures: THREE.Texture[] = [];
  private readonly plantTime = { value: 0 };
  /** Small, shy worms set into the massive colonies. */
  private worms?: ChristmasTreeWorms;
  readonly sightings: SightCandidate[] = [];
  private lease?: AssetLease;
  /**
   * V0.8 Pass 085: the authored outer-reef variants (composed rocks, colonies that grow over the
   * rock, arching seagrass). Absent if it cannot load: the library pieces stand in, as before.
   */
  private variants?: AssetLease;
  /** Placements with colonies seated on the rocks (once the rocks' hulls exist). */
  private seated: readonly ReefPlacement[];
  private readonly eye = new THREE.Vector3(Infinity, 0, 0);
  private sinceSort = Infinity;
  private disposed = false;

  constructor(
    loader: AssetLoader,
    private readonly plantSource: THREE.MeshStandardMaterial,
    private readonly frame: FrameWait = nextFrame,
  ) {
    this.root.name = 'Outer reef';
    const layout = outerReefLayout();
    this.placements = layout.placements;
    this.heads = layout.heads;
    this.seated = this.placements;
    this.ready = this.started.then(() => this.load(loader));
  }
  /**
   * Start building (leasing the library, instancing, collision). Until then the reef costs
   * nothing: the outer waters call this at the tank-side preload boundary so the yielded batches
   * can run throughout the approach and tunnel swim.
   */
  begin(): void {
    this.go();
  }
  private go: () => void = () => {};
  private readonly started = new Promise<void>((resolve) => {
    this.go = resolve;
  });

  private own<T extends THREE.Material | THREE.BufferGeometry>(value: T): T {
    if (value instanceof THREE.Material) this.materials.add(value);
    else this.geometries.add(value);
    return value;
  }
  private node(name: string): THREE.Mesh | undefined {
    const n = this.lease?.model.getObjectByName(name);
    return n instanceof THREE.Mesh ? n : undefined;
  }
  private part(name: string): THREE.Mesh {
    const n = this.node(name);
    if (!n) throw Error(`Missing reef node ${name}`);
    return n;
  }
  private standard(name: string): THREE.MeshStandardMaterial {
    const m = this.part(name).material;
    if (!(m instanceof THREE.MeshStandardMaterial))
      throw Error(`${name}: reef material is not PBR`);
    return m;
  }

  private async load(loader: AssetLoader): Promise<boolean> {
    try {
      this.lease = await loader.acquire('reef');
    } catch {
      if (!this.disposed) this.buildFallback();
      return false;
    }
    if (this.disposed) {
      this.lease.release();
      this.lease = undefined;
      return false;
    }
    try {
      this.variants = await loader.acquire('reefOuter');
      this.variants.model.updateMatrixWorld(true);
    } catch (error) {
      console.warn(
        'Cozy Diver: outer reef variants unavailable; using the library pieces.',
        error,
      );
    }
    if (this.disposed) {
      this.release();
      return false;
    }
    try {
      this.lease.model.updateMatrixWorld(true);
      await this.build();
      // Pass 028: the coral gardens (seconds of placement). Pass 029A: the reef opens without
      // waiting for them (the tunnel stayed black for the whole placement, which held the page in
      // multi-second blocks); they grow in afterwards in short slices, out in the haze, and
      // `grown` settles once they stand, their boulders added to `colliders`.
      const pending = this.pendingGardens;
      this.pendingGardens = undefined;
      if (pending)
        this.grown = buildCoralGardensAsync(
          pending.specs,
          pending.world,
          () => new Promise((resolve) => setTimeout(resolve, 0)),
          // Pass 029B: released mid-growth, the build stops at its next slice.
          () => this.disposed,
        )
          .then((gardens) => {
            if (!gardens) return false;
            if (this.disposed) {
              gardens.dispose();
              return false;
            }
            this.gardens = gardens;
            this.root.add(gardens.root);
            this.colliders.push(...gardens.colliders);
            return true;
          })
          .catch((error: unknown) => {
            console.error(
              'Cozy Diver: outer coral gardens unavailable.',
              error,
            );
            return false;
          })
          .finally(() => pending.release());
      return true;
    } catch (error) {
      if (this.disposed) {
        this.release();
        return false;
      }
      console.error('Cozy Diver: outer reef dressing unavailable.', error);
      this.clear();
      this.buildFallback();
      return false;
    }
  }

  /** A mesh of the variants asset, by name. */
  private variant(name: string): THREE.Mesh {
    const n = this.variants?.model.getObjectByName(name);
    if (!(n instanceof THREE.Mesh)) throw Error(`Missing reef variant ${name}`);
    return n;
  }
  /** Hull geometries of a library piece, in its own space (built once per template). */
  private hulls(
    root: string,
    model = this.lease!.model,
  ): THREE.BufferGeometry[] {
    const node = model.getObjectByName(root),
      out: THREE.BufferGeometry[] = [];
    node?.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !isCollisionNode(o)) return;
      const p = o.geometry.getAttribute('position'),
        points: THREE.Vector3[] = [];
      for (let i = 0; i < p.count; i++)
        points.push(new THREE.Vector3().fromBufferAttribute(p, i));
      out.push(this.own(new ConvexGeometry(points)));
    });
    return out;
  }
  /** Add collision (exact for the swimmer, a box for fish) for copies of one piece. */
  private collide(
    hulls: THREE.BufferGeometry[],
    matrices: THREE.Matrix4[],
  ): void {
    for (const m of matrices) {
      const min = new THREE.Vector3(Infinity, Infinity, Infinity),
        max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      for (const hull of hulls) {
        const c = rockCollider(hull, m);
        this.colliders.push(c);
        min.min(new THREE.Vector3(c.min.x, c.min.y, c.min.z));
        max.max(new THREE.Vector3(c.max.x, c.max.y, c.max.z));
      }
      if (hulls.length)
        this.fishObstacles.push(
          boxCollider([min.x, min.y, min.z], [max.x, max.y, max.z]),
        );
    }
  }
  private add(
    name: string,
    levels: DetailLevel[],
    material: THREE.Material,
    matrices: THREE.Matrix4[],
  ): void {
    const set = new LevelInstances(name, levels, material, matrices);
    for (const mesh of set.drawn) this.root.add(mesh);
    this.sets.push(set);
  }
  private groups(family: ReefFamily): Map<number, THREE.Matrix4[]> {
    const map = new Map<number, THREE.Matrix4[]>();
    for (const p of this.seated)
      if (p.family === family) {
        let list = map.get(p.template);
        if (!list) map.set(p.template, (list = []));
        list.push(placementMatrix(p));
      }
    return map;
  }
  private plantMaterial(
    source: string,
    coral = false,
  ): THREE.MeshStandardMaterial {
    const base = this.standard(source),
      m = this.own(this.plantSource.clone());
    if (coral) {
      // Pass 022: soft coral and sea fans show the coral library's flat colour blocks.
      m.map = null;
      m.normalMap = null;
      m.roughnessMap = null;
      m.color.set(0xffffff);
      m.vertexColors = true;
      m.flatShading = true;
      m.roughness = 0.86;
    } else {
      m.map = base.map;
      m.normalMap = base.normalMap;
      m.normalScale.set(0.6, 0.6);
      m.roughnessMap = base.roughnessMap;
      m.roughness = 0.9;
    }
    // The tank's sway shader, driven by this reef's own clock.
    const inject = this.plantSource.onBeforeCompile,
      time = this.plantTime;
    m.onBeforeCompile = (shader, renderer) => {
      inject.call(this.plantSource, shader, renderer);
      shader.uniforms.plantTime = time;
    };
    m.customProgramCacheKey = () =>
      coral ? 'cozy-plants-coral-v1' : 'cozy-plants-authored-v2';
    return m;
  }

  private async build(): Promise<void> {
    const yieldBuild = async () => {
      await this.frame();
      if (this.disposed) throw Error('Outer reef build cancelled');
    };
    const D = OUTER_DETAIL;
    // Rocks: three detail levels, the reef's tinted limestone.
    // Pass 024: the faceted rock surface (tinted a little, as the reef's limestone was).
    this.rock = this.own(naturalMaterial('greyStone'));
    const v = this.variants?.model;
    // V0.8 Pass 085: the composed variants' own families (as in the tank): limestone reading its
    // painted weathering, colonies with relief maps of their kind and their painted colour.
    const composed = v ? this.composedMaterials() : undefined;
    // Pass 027C.2: the visible rock each colony may grow on (one support per rock).
    const rockSupports: {
      geometry: THREE.BufferGeometry;
      matrices: THREE.Matrix4[];
    }[] = [];
    for (const [t, matrices] of this.groups('rock')) {
      await yieldBuild();
      rockSupports.push({
        geometry:
          v && composed
            ? this.variant(`OuterRock_${t}`).geometry
            : this.part(`Rock_${t}_LOD1`).geometry,
        matrices,
      });
      if (v && composed) {
        this.add(
          `Outer rock ${t}`,
          [
            {
              geometry: this.variant(`OuterRock_${t}`).geometry,
              until: D.drawn,
            },
            { geometry: null, until: Infinity },
          ],
          composed.rock,
          matrices,
        );
        this.collide(this.hulls(`OuterRock_${t}_Root`, v), matrices);
        continue;
      }
      this.add(
        `Outer rock ${t}`,
        // One level at every distance (no detail popping as the swimmer comes close).
        [
          { geometry: this.part(`Rock_${t}_LOD1`).geometry, until: D.drawn },
          // Pass 026: beyond this the fog has them entirely.
          { geometry: null, until: Infinity },
        ],
        this.rock,
        matrices,
      );
      this.collide(this.hulls(`Rock_${t}_Root`), matrices);
    }
    // Backdrop: far detail only, a little cooler and darker.
    const backdrop = this.own(this.rock.clone());
    backdrop.onBeforeCompile = this.rock.onBeforeCompile;
    backdrop.customProgramCacheKey = this.rock.customProgramCacheKey;
    backdrop.color.setHex(0xc6ceca);
    for (const [t, matrices] of this.groups('backdrop')) {
      await yieldBuild();
      if (v && composed) {
        // Distant silhouettes: the same composed forms, a little cooler (one level, as before).
        this.add(
          `Outer backdrop ${t}`,
          [
            {
              geometry: this.variant(`OuterRock_${t}`).geometry,
              until: D.backdrop,
            },
            { geometry: null, until: Infinity },
          ],
          composed.backdrop,
          matrices,
        );
        this.collide(this.hulls(`OuterRock_${t}_Root`, v), matrices);
        continue;
      }
      this.add(
        `Outer backdrop ${t}`,
        [
          { geometry: this.part(`Rock_${t}_LOD2`).geometry, until: D.backdrop },
          { geometry: null, until: Infinity },
        ],
        backdrop,
        matrices,
      );
      this.collide(this.hulls(`Rock_${t}_Root`), matrices);
    }
    // Pass 027C.2: attach colonies, soft corals, fans and seagrass to the visible rock and sand
    // through the shared attachment system (was: collider hull tops, minus a fixed 12 cm).
    this.seated = this.attachGrowth(rockSupports);
    // Corals: authored materials (the massive colonies triplanar, as in the tank).
    const massive = this.own(
      triplanarMaterial(this.standard('Coral_Massive_0'), {
        scale: REEF_LAYOUT.coralTexelScale,
        ao: 0.5,
        // Playtest: the brain corals' ridges, on their light model, at every distance.
        ridges: { frequency: 22, depth: 0.035 },
      }),
    );
    massive.vertexColors = true;
    const colonies: {
      geometry: THREE.BufferGeometry;
      matrices: THREE.Matrix4[];
    }[] = [];
    // Pass 022: every hard coral, at every distance tier, shares the flat colour-block surface.
    const coralSurface = this.own(coralMaterial());
    for (const family of ['branching', 'massive', 'plate'] as const)
      for (const [t, matrices] of this.groups(family)) {
        await yieldBuild();
        const geometry = this.coralFor(family, t);
        if (v && composed) {
          // V0.8 Pass 085: colonies that grow over the rock (encrusting fields with skirts that
          // drape over its edges, thickets and bush clusters, tables on short stalks).
          const name = `OuterCoral_${family}_${t}`;
          if (family === 'massive') colonies.push({ geometry, matrices });
          this.add(
            `Outer coral ${name}`,
            [
              { geometry, until: D.drawn },
              { geometry: null, until: Infinity },
            ],
            coralSurface,
            matrices,
          );
          this.collide(this.hulls(`${name}_Root`, v), matrices);
          continue;
        }
        const name = `${CORAL_NODES[family]}_${t}`,
          material = coralSurface;
        if (family === 'massive') colonies.push({ geometry, matrices });
        this.add(
          `Outer coral ${name}`,
          [
            { geometry, until: D.drawn },
            { geometry: null, until: Infinity },
          ],
          material,
          matrices,
        );
        this.collide(this.hulls(`${name}_Root`), matrices);
      }
    this.worms = new ChristmasTreeWorms(colonies);
    this.root.add(this.worms.root);
    this.sightings.push(...this.worms.sightings);
    // Soft corals, sea fans and seagrass, swaying in the reef's current.
    const tissue = this.plantMaterial('Sea_Fan_0', true),
      // Pass 023: seagrass shows the plant library's flat colour blocks too.
      algae = this.plantMaterial('Caulerpa_0', true);
    for (const family of ['soft', 'fan', 'grass', 'blade'] as const)
      for (const [t, matrices] of this.groups(family)) {
        await yieldBuild();
        // V0.8 Pass 085: arching turtle-grass tufts (built once in `plantFor`).
        const geometry = this.plantFor(family, t);
        this.add(
          `Outer ${family} ${t}`,
          [
            { geometry, until: D.drawn },
            { geometry: null, until: Infinity },
          ],
          family === 'soft' || family === 'fan' ? tissue : algae,
          matrices,
        );
      }
    // Shells and rubble, only near the eye.
    for (const family of ['shell', 'rubble'] as const)
      for (const [t, matrices] of this.groups(family)) {
        await yieldBuild();
        const node = this.part(
          `${family === 'shell' ? 'Shell' : 'Rubble'}_${t}`,
        );
        this.add(
          `Outer ${family} ${t}`,
          [
            { geometry: node.geometry, until: D.drawn },
            { geometry: null, until: Infinity },
          ],
          // Pass 028: faceted, flat-toned debris (the photographic coral maps are retired).
          (this.debris[family] ??= this.own(debrisMaterial(family))),
          matrices,
        );
      }
    // The seabed's sand.
    const sand = this.standard('Sand_Material'),
      m = this.own(sand.clone());
    for (const slot of ['map', 'normalMap', 'roughnessMap'] as const) {
      const texture = m[slot];
      if (!texture) continue;
      const t = texture.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(36, 36);
      t.needsUpdate = true;
      this.textures.push(t);
      m[slot] = t;
    }
    m.normalScale.set(0.9, 0.9);
    m.vertexColors = true;
    m.roughness = 1;
    // Pass 024b: faceted sand in colour blocks, no photographic maps.
    facetMaterial(m);
    // The sand map's mean tone, which it used to multiply in.
    m.color.setHex(SAND_TONE);
    // V0.7 Pass 064: surface caustics on the shallow reef-top sand.
    const caustics = WATER_PROFILES.outer.caustics;
    if (caustics) addCaustics(m, caustics);
    this.sand = m;
  }

  /**
   * V0.8 Pass 085: the Pass 082B material families for the authored variants (shared shader
   * programs with the tank's composed reef): rock reads its weathering from vertex alpha.
   */
  private composedMaterials(): Record<
    'rock' | 'backdrop' | 'branching' | 'massive' | 'plate',
    THREE.MeshStandardMaterial
  > {
    const relief = (name: string) => {
      const m = this.own(this.standard(name).clone());
      m.map = null;
      return m;
    };
    const family = (
      source: THREE.MeshStandardMaterial,
      scale: number,
      roughness: number,
      surface = false,
    ) => {
      const m = this.own(
        triplanarMaterial(source, { scale, ao: 0.4, surface }),
      );
      m.vertexColors = true;
      m.roughness = roughness;
      return m;
    };
    // Pass 024: composed rock and distant silhouettes share the faceted rock surface.
    const rock = this.own(naturalMaterial('sandstone')),
      backdrop = this.own(naturalMaterial('reefFoundation'));
    const massive = family(
      relief('Coral_Massive_2'),
      REEF_LAYOUT.coralTexelScale * 1.4,
      0.7,
    );
    massive.side = THREE.DoubleSide;
    const plate = family(
      relief('Coral_Massive_2'),
      REEF_LAYOUT.coralTexelScale * 1.4,
      0.65,
    );
    plate.side = THREE.DoubleSide;
    return {
      rock,
      backdrop,
      branching: family(
        relief('Coral_Branching_0'),
        REEF_LAYOUT.coralTexelScale * 2.2,
        0.6,
      ),
      massive,
      plate,
    };
  }
  private release(): void {
    this.lease?.release();
    this.lease = undefined;
    this.variants?.release();
    this.variants = undefined;
  }

  /** If the library cannot load: plain rocks at the same places, so the reef is still solid. */
  private buildFallback(): void {
    const material = this.own(
      new THREE.MeshStandardMaterial({
        color: 0x7d8a80,
        vertexColors: true,
        roughness: 0.96,
      }),
    );
    for (const [t, matrices] of this.groups('rock')) {
      const geometry = this.own(createRockGeometry(9300 + t * 31, t % 4));
      this.add(
        `Outer rock ${t} (fallback)`,
        [{ geometry, until: Infinity }],
        material,
        matrices,
      );
      for (const m of matrices) {
        const c = rockCollider(geometry, m);
        this.colliders.push(c);
        this.fishObstacles.push(
          boxCollider([c.min.x, c.min.y, c.min.z], [c.max.x, c.max.y, c.max.z]),
        );
      }
    }
  }

  private readonly growthGeometry = new Map<string, THREE.BufferGeometry>();
  /** A hard coral template's geometry (built once: measured for attachment, then drawn). */
  private coralFor(
    family: 'branching' | 'massive' | 'plate',
    t: number,
  ): THREE.BufferGeometry {
    const key = `${family}/${t}`;
    let g = this.growthGeometry.get(key);
    if (!g)
      this.growthGeometry.set(
        key,
        (g = this.own(
          coralGeometry({
            family:
              family === 'massive' ? (t === 0 ? 'brain' : 'massive') : family,
            seed: 2290 + t * 83,
            detail: 0,
          }),
        )),
      );
    return g;
  }
  /** A soft coral, fan or seagrass template's geometry (built once, with its motion). */
  private plantFor(
    family: 'soft' | 'fan' | 'grass' | 'blade',
    t: number,
  ): THREE.BufferGeometry {
    const key = `${family}/${t}`;
    let g = this.growthGeometry.get(key);
    if (g) return g;
    const motion = OUTER_PLANT_MOTION[family]!,
      v = this.variants?.model,
      organic =
        v && (family === 'grass' || family === 'blade')
          ? this.variant(`OuterPlant_${family}`)
          : undefined;
    g = this.own(
      family === 'soft' || family === 'fan'
        ? coralMotion(
            coralGeometry({ family, seed: 2320 + t * 47 }),
            motion.sway,
            motion.frequency,
            t * 1.3,
          )
        : authoredPlantGeometry(
            // Pass 023: the plant library, fitted to the template it replaces.
            this.own(
              fittedPlant(
                family === 'blade' ? 'meadowBlade' : 'seagrass',
                2400 + t * 53,
                (organic ?? this.part(`${PLANT_NODES[family]}_${t}`)).geometry,
              ),
            ),
            motion,
          ),
    );
    this.growthGeometry.set(key, g);
    return g;
  }
  /** Pass 027C.2: the outer reef's growth placement report (diagnostics). */
  readonly placementReport = new PlacementReport();
  /**
   * Pass 027C.2: attach the reef's growth to the visible rock (one support per rock) and the
   * seabed (an analytic height field), through the shared attachment system, in one occupancy
   * context: hard colonies first (largest first), then soft corals and fans, then seagrass.
   * Each placement's real shape is validated at its final transform; a placement that finds no
   * acceptable spot within its bounded search is left out (reported), never left floating.
   */
  private attachGrowth(
    rocks: readonly {
      geometry: THREE.BufferGeometry;
      matrices: THREE.Matrix4[];
    }[],
  ): ReefPlacement[] {
    const query = new SurfaceQuery(),
      index = new OccupancyIndex(1),
      report = this.placementReport,
      basic = new THREE.MeshBasicMaterial();
    let n = 0;
    const rockMeshes: THREE.Mesh[] = [];
    for (const { geometry, matrices } of rocks)
      for (const m of matrices) {
        const mesh = new THREE.Mesh(geometry, basic);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(m);
        mesh.matrixWorld.copy(m);
        query.add({ mesh, kind: 'reef', id: `outer-rock-${n++}` });
        rockMeshes.push(mesh);
      }
    query.addHeightField({
      id: 'outer-seabed',
      kind: 'sand',
      height: seabedHeight,
    });
    const profileFor = (f: ReefFamily) =>
      f === 'grass' || f === 'blade'
        ? OUTER_PROFILES.seagrass
        : f === 'soft' || f === 'fan'
          ? ATTACHMENT_PROFILES[f]
          : f === 'massive'
            ? OUTER_PROFILES.massive
            : ATTACHMENT_PROFILES[f as 'branching' | 'plate'];
    const geometryFor = (p: ReefPlacement) =>
      p.family === 'branching' || p.family === 'massive' || p.family === 'plate'
        ? this.coralFor(p.family, p.template)
        : this.plantFor(
            p.family as 'soft' | 'fan' | 'grass' | 'blade',
            p.template,
          );
    const growth = this.placements
        .map((p, k) => ({ p, k }))
        .filter(({ p }) => ATTACHED.has(p.family)),
      rank = (f: ReefFamily) =>
        HARD.has(f) ? 0 : f === 'soft' || f === 'fan' ? 1 : 2,
      size = (p: ReefPlacement) => Math.max(p.scale.x, p.scale.z);
    growth.sort(
      (a, b) =>
        rank(a.p.family) - rank(b.p.family) ||
        size(b.p) - size(a.p) ||
        a.k - b.k,
    );
    const placed = new Map<number, ReefPlacement | null>();
    for (const { p, k } of growth) {
      const shape = shapeOf(geometryFor(p)),
        extent = shape.max.clone().sub(shape.min),
        scale = new THREE.Vector3(p.scale.x, p.scale.y, p.scale.z),
        span = Math.max(extent.x * scale.x, extent.z * scale.z),
        height = extent.y * scale.y,
        ground = seabedHeight(p.position.x, p.position.z),
        request = (f: number): AttachmentRequest => ({
          id: `outer-${p.family}-${k}`,
          profile: profileFor(p.family),
          x: p.position.x,
          z: p.position.z,
          // From above the tallest rock here, down to the seabed.
          top: Math.max(p.position.y, ground) + height + 3,
          far: Math.max(p.position.y, ground) - ground + height + 4,
          span: span * f,
          height: height * f,
          yaw: p.yaw,
          reach: Math.max(0.2, 0.6 * span),
          shape,
          scale: scale.clone().multiplyScalar(f),
        }),
        result = placeAsset(
          [request(1), request(0.85), request(0.7)],
          query,
          index,
          report,
        );
      if (!result) {
        placed.set(k, null);
        continue;
      }
      const position = new THREE.Vector3().setFromMatrixPosition(
        result.record.matrix,
      );
      placed.set(k, {
        ...p,
        position: { x: position.x, y: position.y, z: position.z },
        attached: result.record.matrix.toArray(),
      });
    }
    // Pass 027D.2: coral gardens across the reef, one per area of rock, after the reef's own
    // growth (so they fill around it, never through it), through the same query and occupancy.
    // Pass 027D.2: coral gardens across the reef, after the reef's own growth, in the same query
    // and occupancy. Pass 028: built a garden at a time by `load()` (see `pendingGardens`).
    this.pendingGardens = {
      specs: areaGardens(
        rockMeshes,
        OUTER_GARDENS.cell,
        OUTER_GARDENS.formations,
      ),
      world: {
        query,
        index,
        report,
        supports: rockMeshes,
        palette: 'tank',
        span: OUTER_GARDENS.span,
        lodDistance: OUTER_GARDENS.lodDistance,
        boulders: GARDEN_BOULDERS.outer,
        keepOut: [
          // The tunnel's mouth in the cliff, the octopus's den and its creeping ground.
          {
            x: OUTER.tunnel[OUTER.tunnel.length - 1].x,
            z: OUTER.cliffZ - 3,
            r: 4.5,
          },
          ...OUTER_GARDENS.keepOut,
        ],
      },
      release: () => {
        query.dispose();
        basic.dispose();
      },
    };
    this.occupancy = index;
    return this.placements.flatMap((p, k) => {
      if (!placed.has(k)) return [p];
      const q = placed.get(k);
      return q ? [q] : [];
    });
  }
  /** Pass 027C.2: the reef's shared occupancy (accepted growth), for audits and habitats. */
  occupancy?: OccupancyIndex;
  /** Pass 027D.2: the reef's composed coral gardens. */
  gardens?: CoralGardens;
  /** Pass 028: gardens planned by `attachGrowth`, built across frames by `load()`. */
  private pendingGardens?: {
    readonly specs: readonly GardenSpec[];
    readonly world: GardenWorld;
    readonly release: () => void;
  };

  /** Placements as drawn: colonies seated on the rocks beneath them once ready (Pass 025). */
  get drawnPlacements(): readonly ReefPlacement[] {
    return this.seated;
  }
  /** Re-sort pieces into detail levels as the eye moves, and advance the plants' sway. */
  update(eye: THREE.Vector3, dt: number, reducedMotion: boolean): void {
    if (this.disposed) return;
    if (!reducedMotion) this.plantTime.value += Math.min(dt, 0.1);
    this.worms?.update(eye, dt, reducedMotion);
    this.sinceSort += dt;
    if (
      this.eye.distanceTo(eye) < OUTER_DETAIL.resortDistance &&
      this.sinceSort < OUTER_DETAIL.resortInterval
    )
      return;
    this.eye.copy(eye);
    this.sinceSort = 0;
    for (const set of this.sets) set.update(eye.x, eye.y, eye.z);
  }
  /**
   * v0.6 Pass 041: show one copy of every piece at every detail level (for the warm-up in the
   * tunnel, so nothing uploads on first sight), then sort them for `eye` again.
   */
  primeAll(): void {
    for (const set of this.sets) set.primeAll();
  }
  resort(eye: THREE.Vector3): void {
    this.eye.copy(eye);
    this.sinceSort = 0;
    for (const set of this.sets) set.update(eye.x, eye.y, eye.z);
  }
  /** Copies drawn at each level, summed over the reef (for budgets). */
  drawnCounts(): { pieces: number; draws: number } {
    let pieces = 0,
      draws = 0;
    for (const set of this.sets)
      for (const n of set.counts()) {
        pieces += n;
        if (n) draws++;
      }
    return { pieces, draws };
  }

  private clear(): void {
    this.worms?.dispose();
    this.worms = undefined;
    this.sightings.length = 0;
    this.sets.forEach((s) => s.dispose());
    this.sets.length = 0;
    this.colliders.length = 0;
    this.fishObstacles.length = 0;
    this.root.clear();
    this.geometries.forEach((g) => g.dispose());
    this.geometries.clear();
    this.materials.forEach((m) => m.dispose());
    this.materials.clear();
    this.textures.forEach((t) => t.dispose());
    this.textures.length = 0;
    this.sand = undefined;
    this.rock = undefined;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.gardens?.dispose();
    this.gardens = undefined;
    this.clear();
    this.release();
  }
}
