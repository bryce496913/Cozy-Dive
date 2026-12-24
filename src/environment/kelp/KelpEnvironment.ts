import { addStrata, carveStrata } from '../shared/Strata';
import { GROUND_PROFILES } from '../ground/GroundProfile';
import { GroundSurface } from '../ground/GroundSurface';
import { naturalMaterial } from '../shared/NaturalMaterials';
import { terrainSurface } from '../shared/TerrainFacets';
import * as THREE from 'three';
import { drain } from '../shared/AttachmentPlacement';
import { HabitatSurface } from '../shared/HabitatSurface';
import { WATER_PROFILES } from '../../config/waterProfiles';
import { addCaustics } from '../../rendering/atmosphere/Caustics';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KELP, KELP_FRAME, PASSAGE } from '../../config/passage';
import type { ConvexCollider } from '../../player/collision';
import { boxCollider } from '../passage/Crevice';
import { rockShape } from '../RockGeometry';
import { type Geology, placeGeology } from '../shared/Geology';
import { BoulderSurface } from './BoulderSurface';
import { rockCollider } from '../rockCollider';
import {
  ALGA_RESPONSE,
  SwayingAlgae,
  strapAlgaGeometry,
  type AlgaPlacement,
} from '../shared/LargeLife';
import { downstream, stalkTemplate, STALKS } from './KelpStalks';
import { rockLibraryGeometry } from '../shared/RockLibrary';
import {
  inGrottoClear,
  kelpFloor,
  kelpSeabed,
  laneCentre,
  laneWeight,
  overSinkhole,
  sinkholeDip,
} from './KelpTerrain';
import { SINKHOLE } from '../../config/wreck';
import { shaftColliders, shaftLining } from '../shared/Shaft';
import { mouthArch } from '../shared/MouthArch';

/**
 * V0.7 Pass 080: the kelp rock's surface density (world-space repeats per metre). Finer than the
 * cave's broad walls: the boulders are seen close, among the stalks.
 */
// V0.8 Pass 087: a coarser grain (was 1.1 repeats per metre) at a stronger relief (was 0.8): at swimming distance under the
// canopy the fine pores averaged out and the boulders read as smooth blobs.
const KELP_ROCK_GRAIN = 0.5;
/** Astra A10: how far the softest beds are worn back into the boulders (m). */
const LEDGE = 0.16;

/**
 * v0.6 Pass 032: the kelp forest's ground and walls. The tunnel from the cleft runs straight
 * south from its start (capped behind, where the darkness is deepest) through a rock wall, and
 * opens onto a rocky seabed with boulders, under a bright, distant surface. Everything solid is
 * sealed by colliders: the tunnel is the only way in or out. Owns its geometries and materials.
 */
export const KELP_LAYOUT = {
  boulders: 30,
  seed: 32033,
  /** The tunnel's colliders: a square duct a little inside its rock, and its rock's thickness. */
  duct: 1.22,
  wall: 0.6,
} as const;

export interface Boulder {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly height: number;
  readonly yaw: number;
  /** V0.8 Pass 091: the authored rock's surface, for seating life on it (absent on code rock). */
  readonly surface?: BoulderSurface;
}
/** One box round all of `hulls`. */
function hullBox(hulls: readonly ConvexCollider[]): ConvexCollider {
  const box = new THREE.Box3();
  for (const h of hulls) {
    box.expandByPoint(new THREE.Vector3(h.min.x, h.min.y, h.min.z));
    box.expandByPoint(new THREE.Vector3(h.max.x, h.max.y, h.max.z));
  }
  return boxCollider(
    [box.min.x, box.min.y, box.min.z],
    [box.max.x, box.max.y, box.max.z],
  );
}
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
/** Boulders over the forest floor (pure): off the sandy lane and the tunnel's exit, apart. */
export function boulderLayout(): Boulder[] {
  const rand = random(KELP_LAYOUT.seed),
    f = KELP.forest,
    out: Boulder[] = [];
  for (
    let tries = 0;
    out.length < KELP_LAYOUT.boulders && tries < 4000;
    tries++
  ) {
    const x = -f.halfWidth + rand() * f.halfWidth * 2,
      z = f.minZ + rand() * (f.maxZ - f.minZ),
      size = 1.6 + rand() * 2.8,
      height = size * (0.45 + rand() * 0.35),
      yaw = rand() * Math.PI * 2;
    if (
      laneWeight(x, z) > 0.02 ||
      inGrottoClear(x, z, size * 0.6) ||
      (Math.abs(x) < STALKS.exitClear.halfWidth + 1 &&
        z > KELP.tunnel.wallZ - STALKS.exitClear.depth - 2) ||
      out.some((b) => Math.hypot(b.x - x, b.z - z) < (b.size + size) * 0.6)
    )
      continue;
    out.push({ x, y: kelpFloor(x, z), z, size, height, yaw });
  }
  return out;
}

/**
 * Astra A11B: the forest's middle layer (pure): beds of broad-bladed red algae between the canopy's
 * stems and the life on the rocks, where there was bare sand. They line both margins of the sandy
 * lane, in the shade just behind its edge, so they frame the open side and never close it, and
 * keep off the sinkhole, the grotto and the way in.
 */
export const UNDERSTORY = { seed: 111302, every: 2.3, each: 4 } as const;
/** One plant (about 0.8 m across): a rosette of short, broad blades arching out of one holdfast. */
export function understoryRosette(): THREE.BufferGeometry {
  const blades = [0, 1, 2, 3, 4].map((i) => {
    const g = strapAlgaGeometry(
        0.62 + 0.2 * Math.sin(i * 2.4),
        111310 + i,
        [0.2, 0.05, 0.07],
        [0.62, 0.17, 0.2],
      ),
      a = (i / 5) * Math.PI * 2 + 0.3 * Math.sin(i * 5.1);
    // Broader than the open-water straps it is cut from, and leaning out.
    g.scale(2.1, 1, 2.1);
    g.rotateX(i ? 0.5 + 0.2 * Math.sin(i * 3.3) : 0.1);
    g.rotateY(a);
    return g;
  });
  const out = mergeGeometries(blades, false);
  blades.forEach((g) => g.dispose());
  if (!out) throw Error('The kelp understory could not be built');
  return out;
}
export function understoryLayout(): AlgaPlacement[] {
  const rand = random(UNDERSTORY.seed),
    f = KELP.forest,
    out: AlgaPlacement[] = [];
  for (let i = 0; f.maxZ - i * UNDERSTORY.every > f.minZ; i++)
    for (const side of [-1, 1]) {
      const cz = f.maxZ - (i + rand() * 0.6) * UNDERSTORY.every,
        cx =
          laneCentre(cz) +
          side * (f.lane.halfWidth * 1.5 + 0.9 + rand() * rand() * 5);
      for (let k = 0; k < UNDERSTORY.each; k++) {
        const a = rand() * Math.PI * 2,
          r = 0.35 + rand() * 1.5,
          x = cx + Math.sin(a) * r,
          z = cz + Math.cos(a) * r,
          yaw = rand() * Math.PI * 2,
          scale = 0.6 + rand() * 0.85;
        if (
          laneWeight(x, z) > 0.02 ||
          Math.abs(x) > f.halfWidth ||
          inGrottoClear(x, z, 0.8) ||
          overSinkhole(x, z, SINKHOLE.funnel.width) ||
          (Math.abs(x) < STALKS.exitClear.halfWidth + 1 &&
            z > KELP.tunnel.wallZ - STALKS.exitClear.depth - 2)
        )
          continue;
        out.push({ x, y: kelpSeabed(x, z) - 0.04, z, yaw, scale });
      }
    }
  return out;
}

/** v0.6 Pass 036: big rocks along the foot of the side and far walls (pure, deterministic). */
export function wallRockLayout(): Boulder[] {
  const rand = random(36021),
    w = KELP.walls,
    out: Boulder[] = [];
  const add = (x: number, z: number) => {
    const size = 2.4 + rand() * 2.6,
      height = size * (0.5 + rand() * 0.4);
    out.push({
      x,
      y: kelpFloor(x, z),
      z,
      size,
      height,
      yaw: rand() * Math.PI * 2,
    });
  };
  for (const side of [-1, 1])
    for (let z = KELP.tunnel.wallZ - 3; z > w.farZ; z -= 3 + rand() * 2.5)
      add(side * (w.x + 0.2 - rand() * 0.8), z);
  for (let x = -w.x; x < w.x; x += 3 + rand() * 2.5)
    add(x, w.farZ + 0.2 - rand() * 0.8);
  return out;
}

/**
 * V0.8 Pass 095: drop the north wall's triangles over the tunnel's mouth (a little wider than the
 * tunnel, so the stacked rock frames the opening instead of covering it).
 */
export function openTunnelMouth(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position'),
    index = g.getIndex()!,
    keep: number[] = [],
    t = KELP.tunnel,
    open = t.radius + 0.35;
  // Snap every vertex inside the opening onto its rim, so the cut follows the circle (dropping
  // whole grid cells left a sawtooth crown); the covered triangles then collapse onto the rim.
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i),
      dy = p.getY(i) - t.y,
      d = Math.hypot(dx, dy);
    if (d >= open) continue;
    const k = d > 1e-6 ? open / d : 0;
    p.setXY(i, dx * k + (k ? 0 : open), t.y + dy * k);
  }
  for (let i = 0; i < index.count; i += 3) {
    let x = 0,
      y = 0;
    for (let k = 0; k < 3; k++) {
      x += p.getX(index.getX(i + k)) / 3;
      y += p.getY(index.getX(i + k)) / 3;
    }
    if (Math.hypot(x, y - t.y) < open - 1e-3) continue;
    keep.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  g.setIndex(keep);
}

/**
 * v0.6 Pass 052B: how far inside the side and far walls' line their colliders start (m). The rocky
 * face bulges up to 1.1 + 0.25 = 1.35 m out from the line (see tankWalls), so the solid starts just
 * past its deepest lump and none of the rock can be swum into.
 */
export const KELP_WALL_FACE = 1.4;

/** The seabed's colour at (x, z): pale sand in the lane, darker rubble elsewhere, dark in the sinkhole's funnel. */
function sandColour(x: number, z: number): [number, number, number] {
  const lane = laneWeight(x, z),
    speck = 0.08 * Math.sin(x * 3.1 + z * 2.3) * Math.sin(x * 1.7 - z * 2.9),
    // Darker rubble and shell grit between the rocks, paler sand in the lane.
    k =
      // Playtest: the ground texture now carries the golden sand; the vertex colour only shades it.
      (0.8 + 0.16 * lane + speck) *
      (1 - 0.85 * (sinkholeDip(x, z) / SINKHOLE.funnel.depth));
  return [k, k * 0.97, k * 0.93];
}
/** Sand within this distance of the sinkhole's centre is drawn by its finer collar (m). */
const COLLAR = SINKHOLE.radius + SINKHOLE.funnel.width + 0.6;

export class KelpEnvironment {
  readonly root = new THREE.Group();
  private youngKelp?: SwayingAlgae;
  private understory?: SwayingAlgae;
  // Set as the environment is assembled (see `build`); read them once it is built.
  colliders!: readonly ConvexCollider[];
  /** The hulls of the boulders and the rocks along the walls: what its animals steer round. */
  rockHulls!: readonly ConvexCollider[];
  /** A box round the stone hut by the sinkhole. */
  hut!: ConvexCollider;
  boulders!: readonly Boulder[];
  /** v0.6 Pass 036: the big rocks along the walls' foot (V0.8 Pass 091: exposed for the kelp). */
  wallRocks!: readonly Boulder[];
  /** The rock surfaces (wall, tunnel, boulders). */
  rock!: THREE.MeshStandardMaterial;
  private readonly steps: Generator<void, void>;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly ground = new GroundSurface(
    GROUND_PROFILES.kelp.surface,
    GROUND_PROFILES.kelp.relief.seed,
  );
  private readonly stone = new HabitatSurface('limestone');
  private disposed = false;
  /**
   * @param geology V0.8 Pass 091: the authored coastal rock; without it the boulders and wall rocks
   *   are the code-built rock.
   * @param deferred Leave the assembly to `build()`, so a staged build can spread it over frames;
   *   otherwise it is all done here.
   */
  constructor(geology?: Geology, deferred = false) {
    this.steps = this.assemble(geology);
    if (!deferred) drain(this.steps);
  }
  /** The assembly as steps (each `yield` a point where a frame may be drawn); gives it back built. */
  *build(): Generator<void, KelpEnvironment> {
    yield* this.steps;
    return this;
  }
  private *assemble(geology?: Geology): Generator<void, void> {
    this.root.name = 'Kelp forest ground';
    // V0.7 Pass 080: the kelp boulders and walls were the only rock in the game with no surface
    // maps, so they read as smooth, plastic blobs beside the cave's and reef's carved stone. They
    // now wear the shared world-space rock surface (strata, warped grain, pores) under the same
    // dark coralline-encrusted tint, at the limestone template's roughness.
    this.rock = this.own(
      this.stone.material(
        {
          name: 'Kelp rock',
          // Dark rock, encrusted pinkish-brown (coralline algae) over the vertex mottling.
          color: 0x7d6a62,
          vertexColors: true,
          roughness: 0.9,
        },
        KELP_ROCK_GRAIN,
      ),
    );
    // On dark rock the shared surface's default relief nearly vanishes: the limestone template's
    // full normal strength, so the grain and pores still read under the canopy's dim light.
    this.rock.normalScale.setScalar(1.4);
    // Astra A10: steeply bedded, jointed coast rock.
    addStrata(this.rock, 'coast');
    // V0.7 Pass 075: the shared sediment surface (wandering ripples, grain and grit, world-space
    // triplanar), tinted by the seabed's vertex colours; it was a plain colour field.
    // Playtest: the shared ground system's fine golden sand with pebbles.
    const sand = this.own(
        this.ground.material({
          name: 'Kelp seabed',
          vertexColors: true,
          roughness: 1,
        }),
      ),
      tunnel = this.own(
        this.stone.material(
          {
            name: 'Kelp tunnel',
            vertexColors: true,
            roughness: 0.9,
            side: THREE.DoubleSide,
          },
          KELP_ROCK_GRAIN,
        ),
      ),
      surface = this.own(
        new THREE.MeshBasicMaterial({
          name: 'Kelp surface',
          color: 0xb9e3c4,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        }),
      );
    addStrata(tunnel, 'coast');
    // V0.7 Pass 064: dappled surface caustics on the lane's shallow sand.
    const caustics = WATER_PROFILES.kelp.caustics;
    if (caustics) addCaustics(sand, caustics);
    // The seabed's shape, then (a frame later) its softened shading: each about 0.1 s.
    const bed = this.seabed();
    yield;
    this.add(bed, sand, 'Kelp seabed');
    yield;
    this.add(this.wallMesh(), this.rock, 'Kelp wall');
    // Playtest: the tunnel's wall dressed like the forest's other walls: boulders and ledges
    // standing out of it at different sizes and heights, fronted by a band of kelp.
    this.add(
      carveStrata(this.tunnelWallRocks(), 'coast', LEDGE),
      this.rock,
      'Kelp wall boulders',
    );
    // Match the other world passages with the shared continuous rock formation. It grows out of
    // the north wall and curls into the tube, leaving a clean, fully dressed swim opening.
    this.add(
      mouthArch(
        { x: 0, y: KELP.tunnel.y, radius: KELP.tunnel.radius },
        KELP.tunnel.wallZ,
        -1,
        {
          stone: [0.38, 0.32, 0.29],
          silt: 0.2,
          reach: 2.5,
          proud: 0.8,
          seed: 32095,
        },
      ),
      tunnel,
      'Kelp tunnel entrance arch',
    );
    this.youngKelp = this.wallKelp();
    this.root.add(this.youngKelp.mesh);
    this.understory = new SwayingAlgae(
      'Kelp understory',
      understoryRosette(),
      understoryLayout(),
      { amount: 0.1, ...ALGA_RESPONSE.strap },
      0.8,
    );
    this.root.add(this.understory.mesh);
    this.add(this.tunnelMesh(), tunnel, 'Kelp tunnel');
    yield;
    // The sinkhole down to the shipwreck: a rock-lined shaft, darkening to black below.
    // Its lining starts under the funnel's lip, so the sand overlaps its top edge.
    const rim = kelpSeabed(SINKHOLE.x + SINKHOLE.radius, SINKHOLE.z),
      shaft = {
        x: SINKHOLE.x,
        z: SINKHOLE.z,
        radius: SINKHOLE.radius,
        top: rim + 0.14,
        bottom: SINKHOLE.bottom,
      };
    this.add(
      shaftLining(
        shaft,
        (y) =>
          Math.max(0.02, 0.35 * (1 - (rim - y) / (rim - SINKHOLE.threshold))),
        3,
      ),
      this.own(
        new THREE.MeshStandardMaterial({
          name: 'Kelp sinkhole',
          vertexColors: true,
          roughness: 0.96,
          side: THREE.BackSide,
          // Not hazed by the water's colour: it stays a dark hole, not a pale one.
          fog: false,
        }),
      ),
      'Kelp sinkhole',
    );
    const floor = new THREE.CircleGeometry(SINKHOLE.radius + 0.8, 20);
    floor.rotateX(-Math.PI / 2);
    floor.translate(SINKHOLE.x, SINKHOLE.bottom, SINKHOLE.z);
    floor.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        new Float32Array(floor.getAttribute('position').count * 3).fill(0.01),
        3,
      ),
    );
    this.add(
      floor,
      this.own(
        new THREE.MeshBasicMaterial({
          name: 'Kelp sinkhole depths',
          color: 0x020303,
          fog: false,
        }),
      ),
      'Kelp sinkhole floor',
    );
    const colliders: ConvexCollider[] = [
      ...this.tunnelColliders(),
      ...this.wallColliders(),
      // The shaft's rock, just below the sand's rim (so the swimmer glides over the rim and down).
      ...shaftColliders(
        { ...shaft, top: rim - 0.4, bottom: SINKHOLE.bottom - 1 },
        1.4,
      ),
    ];
    const firstRock = colliders.length,
      rocks: THREE.BufferGeometry[] = [],
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    // V0.8 Pass 091: an authored coastal rock variant in the same box as the code rock it replaces.
    const authored = (name: string, b: Boulder, sink: number) => {
      const piece = geology?.piece(name);
      if (!piece) return undefined;
      const g = placeGeology(
        piece,
        {
          x: b.x,
          y: b.y + b.height * sink,
          z: b.z,
          w: b.size,
          h: b.height,
          d: b.size,
          yaw: b.yaw,
        },
        colliders,
      );
      // Astra A10: its soft beds worn back, once its collider is made and before life settles on it.
      rocks.push(carveStrata(g, 'coast', LEDGE));
      return g;
    };
    this.boulders = boulderLayout().map((b, i) => {
      const placed = authored(`KelpRock_${(i * 5 + 1) % 6}`, b, 0.2);
      if (placed)
        // Its surface on the same ellipsoid frame the code rock's seats use (see onBoulder).
        return {
          ...b,
          surface: new BoulderSurface(placed, {
            x: b.x,
            cy: b.y + b.height * 0.2,
            z: b.z,
            rx: b.size * 0.46,
            ry: b.height * 0.5,
          }),
        };
      const g = rockShape(32100 + (i % 12) * 17, i % 4, 3);
      g.computeBoundingBox();
      const box = g.boundingBox!,
        size = box.getSize(new THREE.Vector3()),
        centre = box.getCenter(new THREE.Vector3());
      e.set(0, b.yaw, 0);
      q.setFromEuler(e);
      const scale = new THREE.Vector3(
        b.size / size.x,
        b.height / size.y,
        b.size / size.z,
      );
      // Sunk a third into the seabed, so it sits in it rather than on it.
      m.compose(
        new THREE.Vector3(b.x, b.y + b.height * 0.2, b.z),
        q,
        scale,
      ).multiply(
        new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z),
      );
      colliders.push(rockCollider(g, m));
      rocks.push(g.applyMatrix4(m));
      return b;
    });
    yield;
    // v0.6 Pass 036: big rocks piled along the foot of the tank's walls.
    this.wallRocks = wallRockLayout();
    this.wallRocks.forEach((b, i) => {
      if (authored(`KelpRock_${(i * 7 + 4) % 6}`, b, 0.25)) return;
      const g = rockShape(36100 + (i % 12) * 7, i % 4, 2);
      g.computeBoundingBox();
      const box = g.boundingBox!,
        size = box.getSize(new THREE.Vector3()),
        centre = box.getCenter(new THREE.Vector3());
      e.set(0, b.yaw, 0);
      q.setFromEuler(e);
      m.compose(
        new THREE.Vector3(b.x, b.y + b.height * 0.25, b.z),
        q,
        new THREE.Vector3(b.size / size.x, b.height / size.y, b.size / size.z),
      ).multiply(
        new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z),
      );
      colliders.push(rockCollider(g, m));
      rocks.push(g.applyMatrix4(m));
    });
    yield;
    const firstStone = colliders.length;
    // The sinkhole's hiding place: a stone hut beside the boulder, entered from its open side.
    const beside = this.boulders.reduce((best, b) =>
        Math.hypot(b.x - SINKHOLE.x, b.z - SINKHOLE.z) <
        Math.hypot(best.x - SINKHOLE.x, best.z - SINKHOLE.z)
          ? b
          : best,
      ),
      away = Math.atan2(SINKHOLE.z - beside.z, SINKHOLE.x - beside.x),
      lip = kelpFloor(SINKHOLE.x, SINKHOLE.z);
    const stone = (
      seed: number,
      x: number,
      y: number,
      z: number,
      size: THREE.Vector3,
      yaw: number,
      tilt: number,
    ) => {
      const g = rockShape(seed, seed % 4, 2);
      g.computeBoundingBox();
      const box = g.boundingBox!,
        span = box.getSize(new THREE.Vector3()),
        centre = box.getCenter(new THREE.Vector3());
      e.set(0, yaw, tilt, 'YXZ');
      q.setFromEuler(e);
      m.compose(
        new THREE.Vector3(x, y, z),
        q,
        new THREE.Vector3(size.x / span.x, size.y / span.y, size.z / span.z),
      ).multiply(
        new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z),
      );
      colliders.push(rockCollider(g, m));
      rocks.push(carveStrata(g.applyMatrix4(m), 'coast', LEDGE));
    };
    // Playtest: a stone hut over the sinkhole. A wall of stacked stones rings the hole, open on
    // the side facing away from the boulder (the way in), and a roof of large slabs rests on top
    // of the wall all round, so nothing floats.
    const WALL_R = SINKHOLE.radius + 0.75,
      WALL_TOP = lip + 2.7,
      DOOR_HALF = 0.62,
      COURSES = 3,
      STONES = 16;
    for (let k = 0; k < STONES; k++) {
      const off = (k / STONES) * Math.PI * 2 - Math.PI;
      if (Math.abs(off) < DOOR_HALF) continue;
      const ang = away + off,
        x = SINKHOLE.x + Math.cos(ang) * WALL_R,
        z = SINKHOLE.z + Math.sin(ang) * WALL_R,
        foot = kelpFloor(x, z) - 0.3,
        course = (WALL_TOP + 0.25 - foot) / COURSES;
      for (let c = 0; c < COURSES; c++)
        stone(
          41300 + k * 7 + c,
          x,
          foot + course * (c + 0.5),
          z,
          new THREE.Vector3(1.05, course * 1.3, 1.25),
          -ang + c * 0.4,
          (c % 2 ? 1 : -1) * 0.05,
        );
    }
    // Door posts either side of the way in, tall and solid.
    for (const side of [-1, 1]) {
      const ang = away + side * (DOOR_HALF + 0.12),
        x = SINKHOLE.x + Math.cos(ang) * WALL_R,
        z = SINKHOLE.z + Math.sin(ang) * WALL_R,
        foot = kelpFloor(x, z) - 0.3,
        height = WALL_TOP + 0.3 - foot;
      stone(
        41390 + side,
        x,
        foot + height / 2,
        z,
        new THREE.Vector3(1.2, height, 1.2),
        -ang,
        0,
      );
    }
    // The roof: one big capstone across the middle, and slabs round it overlapping the wall.
    stone(
      41011,
      SINKHOLE.x,
      WALL_TOP + 0.35,
      SINKHOLE.z,
      new THREE.Vector3(WALL_R * 2 + 0.6, 0.8, WALL_R * 2 - 0.4),
      -away,
      0.04,
    );
    for (let k = 0; k < 5; k++) {
      const ang = away + Math.PI + (k - 2) * 0.75,
        x = SINKHOLE.x + Math.cos(ang) * WALL_R * 0.7,
        z = SINKHOLE.z + Math.sin(ang) * WALL_R * 0.7;
      stone(
        41020 + k * 11,
        x,
        WALL_TOP + 0.55,
        z,
        new THREE.Vector3(2.1, 0.6, 1.7),
        -ang,
        0.1,
      );
    }
    const merged = mergeGeometries(rocks, false);
    rocks.forEach((g) => g.dispose());
    // Pass 024: the boulders are faceted Blender rock in clean colour blocks.
    if (merged)
      this.add(
        merged,
        this.own(addStrata(naturalMaterial('volcanic'), 'coast')),
        'Kelp boulders',
      );
    yield;
    this.add(this.tankWalls(), this.rock, 'Kelp tank walls');
    this.rockHulls = colliders.slice(firstRock);
    this.hut = hullBox(colliders.slice(firstStone));
    colliders.push(...this.tankWallColliders());
    const sky = new THREE.PlaneGeometry(260, 260);
    sky.rotateX(Math.PI / 2);
    sky.translate(0, KELP.surfaceY, -40);
    const top = this.add(sky, surface, 'Kelp surface');
    top.renderOrder = -1;
    this.colliders = colliders;
  }

  private own<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }
  private add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    name: string,
  ): THREE.Mesh {
    // Pass 027B: soft low-poly natural surfaces (ice keeps its facets).
    geometry = terrainSurface(geometry, material);
    this.geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.root.add(mesh);
    return mesh;
  }
  /** The forest floor as a height field: pale sand in the lane, darker rubble and rock elsewhere. */
  private seabed(): THREE.BufferGeometry {
    const b = KELP.bounds,
      w = b.max.x - b.min.x + 40,
      d = KELP.tunnel.wallZ + 4 - (b.min.z - 10),
      // Playtest: about 0.6 m between vertices, for the ground system's bumps.
      g = new THREE.PlaneGeometry(w, d, Math.ceil(w / 0.6), Math.ceil(d / 0.6));
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, KELP.tunnel.wallZ + 4 - d / 2);
    const pos = g.getAttribute('position'),
      colors: number[] = [],
      // V0.7 Pass 070: silt and grit gather round each boulder's foot, so rock and sand meet
      // as one ground (colour only: the floor's height, and so navigation, is unchanged).
      boulders = boulderLayout();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      pos.setY(i, kelpSeabed(x, z));
      const c = sandColour(x, z);
      let contact = 0;
      for (const b of boulders) {
        const d = Math.hypot(x - b.x, z - b.z) / (b.size * 0.5);
        if (d < 1.9)
          contact = Math.max(contact, 1 - Math.max(0, (d - 0.85) / 1.05));
      }
      const k = 1 - 0.28 * contact;
      colors.push(c[0] * k, c[1] * k * 0.98, c[2] * k * 0.95);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    // Open round the sinkhole: drop the coarse triangles there; a finer collar of sand (drawn
    // with the seabed) slopes smoothly down to the shaft's round lip instead.
    const flat = g.toNonIndexed();
    g.dispose();
    const p = flat.getAttribute('position'),
      n = flat.getAttribute('normal'),
      c = flat.getAttribute('color'),
      keep: number[] = [],
      normals: number[] = [],
      tints: number[] = [];
    for (let t = 0; t < p.count; t += 3) {
      let inside = true;
      for (let k = t; k < t + 3; k++)
        if (!overSinkhole(p.getX(k), p.getZ(k), COLLAR - SINKHOLE.radius - 0.4))
          inside = false;
      if (inside) continue;
      for (let k = t; k < t + 3; k++) {
        keep.push(p.getX(k), p.getY(k), p.getZ(k));
        normals.push(n.getX(k), n.getY(k), n.getZ(k));
        tints.push(c.getX(k), c.getY(k), c.getZ(k));
      }
    }
    flat.dispose();
    // The collar: a fine ring from the lip out under the coarse mesh's ragged edge.
    const ring = new THREE.RingGeometry(
      SINKHOLE.radius + 0.02,
      COLLAR + 1.2,
      56,
      18,
    );
    ring.rotateX(-Math.PI / 2);
    ring.translate(SINKHOLE.x, 0, SINKHOLE.z);
    const rp = ring.getAttribute('position');
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i),
        z = rp.getZ(i);
      // Just under the coarse sand where they overlap, so the coarse mesh wins there.
      const r = Math.hypot(x - SINKHOLE.x, z - SINKHOLE.z);
      rp.setY(i, kelpSeabed(x, z) - (r > COLLAR - 0.6 ? 0.03 : 0));
    }
    const collar = ring.toNonIndexed();
    ring.dispose();
    collar.deleteAttribute('uv');
    const cp = collar.getAttribute('position');
    const tint: number[] = [];
    for (let i = 0; i < cp.count; i++)
      tint.push(...sandColour(cp.getX(i), cp.getZ(i)));
    collar.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    collar.computeVertexNormals();
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
    base.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    base.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
    const out = mergeGeometries([base, collar], false);
    base.dispose();
    collar.dispose();
    if (!out) throw Error('The kelp seabed could not be built');
    return out;
  }
  /** A rough rock wall across the forest's north side, open only at the tunnel's exit. */
  /** Playtest: boulders over the tunnel's wall, its opening left clear. */
  private tunnelWallRocks(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [],
      t = KELP.tunnel,
      // Account for each wall boulder's full reach, not just its centre. The previous clearance
      // still allowed the largest pieces to hang across the mouth.
      clear = t.radius + 3.2,
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      h = (k: number, a: number) => {
        const v = Math.sin(k * 127.1 + a * 311.7) * 43758.5453;
        return v - Math.floor(v);
      };
    let k = 0;
    for (let gx = -KELP.walls.x + 1; gx <= KELP.walls.x - 1; gx += 2.6)
      for (let gy = 0; gy < 17; gy += 2.4, k++) {
        const x = gx + (h(k, 1) - 0.5) * 1.6,
          ground = kelpSeabed(x, t.wallZ - 1),
          y = ground + gy + (h(k, 2) - 0.5) * 1.2;
        if (Math.hypot(x, y - t.y) < clear) continue;
        // Thinner towards the top: the wall shows through between the higher ledges.
        if (h(k, 3) < gy / 26) continue;
        const size = 1.6 + h(k, 4) * 2.4 * (1 - gy / 30),
          g = rockLibraryGeometry({
            family: (['boulder', 'layered', 'rounded', 'shelf'] as const)[
              k % 4
            ],
            variant: k,
            nonIndexed: true,
          });
        g.computeBoundingBox();
        const b = g.boundingBox!,
          sc = size / Math.max(1e-6, b.max.x - b.min.x);
        e.set(
          (h(k, 5) - 0.5) * 0.6,
          h(k, 6) * Math.PI * 2,
          (h(k, 7) - 0.5) * 0.6,
        );
        m.compose(
          new THREE.Vector3(x, y, t.wallZ - 0.3 - h(k, 8) * 1.2),
          q.setFromEuler(e),
          new THREE.Vector3(sc, sc * (0.6 + h(k, 9) * 0.5), sc * 0.85),
        );
        g.applyMatrix4(m);
        for (const name of Object.keys(g.attributes))
          if (!['position', 'normal', 'color'].includes(name))
            g.deleteAttribute(name);
        parts.push(g);
      }
    const merged = mergeGeometries(parts)!;
    parts.forEach((g) => g.dispose());
    return merged;
  }
  /**
   * Playtest: a band of kelp along the foot of the tunnel's wall (clear of the opening). A09: young
   * plants, moving in the current. They were still, and each the tank's whole three-plant stand
   * (12,000 triangles) shrunk to a sprig.
   */
  private wallKelp(): SwayingAlgae {
    const height = 5,
      g = stalkTemplate(height, 211, 3, 0),
      p = g.getAttribute('position'),
      sway = new Float32Array(p.count),
      t = KELP.tunnel,
      spots: AlgaPlacement[] = [];
    for (let i = 0; i < p.count; i++)
      sway[i] = Math.max(0, Math.min(1, p.getY(i) / height));
    g.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
    g.deleteAttribute('kelpFlex');
    for (let x = -KELP.walls.x + 1.5; x <= KELP.walls.x - 1.5; x += 1.7) {
      if (Math.abs(x) < t.radius + 1.2) continue;
      const z = t.wallZ - 1.4 - (Math.sin(x * 3.1) * 0.5 + 0.5) * 1.6;
      spots.push({
        x,
        y: kelpSeabed(x, z) - 0.05,
        z,
        yaw: downstream(Math.sin(x * 5.7) * 0.5 + 0.5),
        scale: 0.28 + (Math.sin(x * 7.3) * 0.5 + 0.5) * 0.2,
      });
    }
    return new SwayingAlgae(
      'Kelp wall kelp',
      g,
      spots,
      { amount: 0.6, lag: 1.4, ripple: 0.14, rate: 0.7 },
      0.8,
    );
  }
  /** A09: advance the young kelp's current (still while paused or with reduced motion). */
  update(dt: number, active: boolean, reducedMotion: boolean): void {
    this.youngKelp?.update(dt, active, reducedMotion);
    this.understory?.update(dt, active, reducedMotion);
  }
  private wallMesh(): THREE.BufferGeometry {
    const R = KELP.tunnel.radius + 0.12,
      g = new THREE.RingGeometry(R, 90, 48, 26),
      pos = g.getAttribute('position'),
      colors: number[] = [],
      cy = KELP.tunnel.y;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        r = Math.hypot(x, y),
        rough =
          0.5 +
          0.5 * Math.sin(x * 0.31 + y * 0.23) * Math.sin(x * 0.17 - y * 0.41),
        fine = 0.5 + 0.5 * Math.sin(x * 1.3 + y * 1.1);
      const depth = Math.min(1.1, (r - R) * 0.55) + rough * 2.2 + fine * 0.35;
      pos.setXYZ(i, x, cy + y, KELP.tunnel.wallZ + Math.max(0, depth));
      const tone = 0.3 + rough * 0.18 + fine * 0.06;
      // Coralline pink and olive patches on dark rock.
      colors.push(tone * 0.95, tone * 0.82, tone * 0.78);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    // V0.8 Pass 095: the ring faces +z, away from the forest. Since the wall took the shared
    // (front-sided) rock material, it was culled from inside the forest, leaving the tunnel's
    // tube floating in open water. Wind it to face the forest (-z).
    const index = g.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, b);
    }
    g.computeVertexNormals();
    return g;
  }
  /** Inside-facing tube from just behind its start to the wall, black at the start, lit at the exit. */
  private tunnelMesh(): THREE.BufferGeometry {
    const t = KELP.tunnel,
      from = t.startZ + 0.2,
      to = t.wallZ - 0.4,
      steps = 40,
      around = 28,
      positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const z = from + ((to - from) * i) / steps,
        past = KELP_FRAME.origin.z - z,
        light = Math.max(
          0,
          Math.min(1, (past - 0.4) / (PASSAGE.darkReach + 4)),
        );
      for (let j = 0; j <= around; j++) {
        const a = (j / around) * Math.PI * 2,
          bump = 0.12 * Math.sin(a * 3 + z * 1.7) * Math.sin(a * 5 - z * 0.9),
          r = t.radius + bump;
        positions.push(Math.cos(a) * r, t.y + Math.sin(a) * r, z);
        const tone =
          (0.08 + 0.32 * light * light) * (0.85 + 0.15 * Math.sin(a * 7 + z));
        colors.push(tone, tone * 0.95, tone * 0.85);
      }
    }
    for (let i = 0; i < steps; i++)
      for (let j = 0; j < around; j++) {
        const a = i * (around + 1) + j,
          b = a + around + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  /** A square duct a little inside the tube's rock, capped behind its start. */
  private tunnelColliders(): ConvexCollider[] {
    const t = KELP.tunnel,
      d = KELP_LAYOUT.duct,
      w = KELP_LAYOUT.wall,
      z0 = t.wallZ - 0.5,
      z1 = t.startZ + 0.6,
      y = t.y;
    return [
      boxCollider([d, y - d - w, z0], [d + w, y + d + w, z1]),
      boxCollider([-d - w, y - d - w, z0], [-d, y + d + w, z1]),
      boxCollider([-d - w, y + d, z0], [d + w, y + d + w, z1]),
      boxCollider([-d - w, y - d - w, z0], [d + w, y - d, z1]),
      boxCollider(
        [-d - w, y - d - w, t.startZ + 0.2],
        [d + w, y + d + w, z1 + w],
      ),
    ];
  }
  /**
   * v0.6 Pass 036: the tank's rock walls on the sides and far end: lumpy faces of stacked rock
   * rising from the seabed past the surface, bulging out up to a metre or so from their line.
   */
  private tankWalls(): THREE.BufferGeometry {
    const w = KELP.walls,
      faces: THREE.BufferGeometry[] = [],
      y0 = -3,
      y1 = KELP.surfaceY + 4,
      near = KELP.tunnel.wallZ + 2;
    // Each face: a start and end along the wall's line, and its inward direction.
    const lines: [number, number, number, number, number, number][] = [
      // x0, z0, x1, z1, inward x, inward z
      [-w.x, near, -w.x, w.farZ - 2, 1, 0],
      [w.x, w.farZ - 2, w.x, near, -1, 0],
      [-w.x - 2, w.farZ, w.x + 2, w.farZ, 0, 1],
      // V0.8 Pass 095: the north wall too (it was the plain ring alone), opened round the tunnel.
      [w.x + 2, KELP.tunnel.wallZ, -w.x - 2, KELP.tunnel.wallZ, 0, -1],
    ];
    for (const [x0, z0, x1, z1, nx, nz] of lines) {
      const length = Math.hypot(x1 - x0, z1 - z0),
        g = new THREE.PlaneGeometry(
          length,
          y1 - y0,
          Math.ceil(length / 0.8),
          Math.ceil((y1 - y0) / 0.8),
        ),
        pos = g.getAttribute('position'),
        colors: number[] = [];
      for (let i = 0; i < pos.count; i++) {
        const u = (pos.getX(i) + length / 2) / length,
          y = pos.getY(i) + (y0 + y1) / 2,
          x = x0 + (x1 - x0) * u,
          z = z0 + (z1 - z0) * u,
          // Stacked boulders: broad lumps, smaller lumps on them, and cracks between.
          a = x * 0.37 + z * 0.37,
          lump =
            0.5 +
            0.5 * Math.sin(a * 0.9 + y * 0.55) * Math.sin(a * 0.45 - y * 0.8),
          small =
            0.5 +
            0.5 * Math.sin(a * 2.3 + y * 1.9) * Math.sin(a * 1.7 - y * 2.2),
          crack = Math.abs(Math.sin(a * 0.6 + Math.sin(y * 0.4) * 1.2)),
          bulge = 1.1 * lump + 0.25 * small - 0.35 * (1 - crack),
          floor = kelpFloor(x, z),
          // The foot of the wall sits in the sand.
          base = y < floor ? floor : y;
        pos.setXYZ(i, x + nx * bulge, base, z + nz * bulge);
        const tone =
            (0.24 + lump * 0.14 + small * 0.06) * (0.55 + 0.45 * crack),
          // Coralline pink low down, olive and brown above.
          pink = Math.max(0, 1 - (y - floor) / 6);
        colors.push(
          tone * (0.95 + 0.1 * pink),
          tone * (0.85 - 0.1 * pink),
          tone * (0.72 + 0.05 * pink),
        );
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      g.deleteAttribute('uv');
      if (nz < 0) openTunnelMouth(g);
      faces.push(g);
    }
    const merged = mergeGeometries(faces, false)!;
    faces.forEach((g) => g.dispose());
    // Each face's winding (along its line, then up) already faces into the forest.
    merged.computeVertexNormals();
    return merged;
  }
  /** Solid rock behind the tank's side and far walls. */
  private tankWallColliders(): ConvexCollider[] {
    const b = KELP.bounds,
      w = KELP.walls;
    return [
      boxCollider(
        [b.min.x - 1, b.min.y - 1, b.min.z - 1],
        [-w.x, b.max.y + 1, b.max.z + 1],
      ),
      boxCollider(
        [w.x, b.min.y - 1, b.min.z - 1],
        [b.max.x + 1, b.max.y + 1, b.max.z + 1],
      ),
      boxCollider(
        [b.min.x - 1, b.min.y - 1, b.min.z - 1],
        [b.max.x + 1, b.max.y + 1, w.farZ],
      ),
    ];
  }
  /** Everything behind the wall's face is rock, except the tunnel (sealed by its own duct). */
  private wallColliders(): ConvexCollider[] {
    const b = KELP.bounds,
      R = KELP.tunnel.radius,
      y = KELP.tunnel.y,
      // V0.8 Pass 095: from just inside the north wall's rocky face, like the other walls.
      z0 = KELP.tunnel.wallZ - KELP_WALL_FACE,
      z1 = KELP.tunnel.wallZ + 1.4;
    // v0.6 Pass 052B: the side and far walls are solid just inside their rocky face, so the rock
    // itself stops the swimmer (the easing now starts only a few metres short of it).
    const w = KELP.walls,
      face = KELP_WALL_FACE;
    return [
      boxCollider(
        [w.x - face, b.min.y - 1, w.farZ - 4],
        [b.max.x + 1, b.max.y + 1, z0],
      ),
      boxCollider(
        [b.min.x - 1, b.min.y - 1, w.farZ - 4],
        [-w.x + face, b.max.y + 1, z0],
      ),
      boxCollider(
        [b.min.x - 1, b.min.y - 1, b.min.z - 1],
        [b.max.x + 1, b.max.y + 1, w.farZ + face],
      ),
      boxCollider([b.min.x - 1, b.min.y - 1, z0], [-R, b.max.y + 1, z1]),
      boxCollider([R, b.min.y - 1, z0], [b.max.x + 1, b.max.y + 1, z1]),
      boxCollider([-R, y + R, z0], [R, b.max.y + 1, z1]),
      boxCollider([-R, b.min.y - 1, z0], [R, y - R, z1]),
    ];
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.youngKelp?.dispose();
    this.understory?.dispose();
    this.root.clear();
    this.ground.dispose();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.stone.dispose();
  }
}
