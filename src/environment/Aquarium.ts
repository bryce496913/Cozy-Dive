import { ChestGarden } from './ChestGarden';
import { softTerrain } from './shared/TerrainFacets';
import { AnchoredLife } from '../creatures/AnchoredLife';
import { OrnamentSystem } from './ornaments/OrnamentSystem';
import { marineInterests } from './MarineHabitat';
import { HardscapeSystem } from './HardscapeSystem';
import { MeadowSystem } from './MeadowSystem';
import { sandRelief, substrateHeight } from './HabitatRegions';
import { PlantSystem } from './PlantSystem';
import type { HabitatInterest } from '../fish/FishHabitat';
import type { PlayerPresence } from '../fish/FishDiverReaction';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AQUARIUM, type Vec3 } from '../config/world';
import { WATER_PROFILES } from '../config/waterProfiles';
import { LIGHT_BEAMS, TANK_BEAM_TILT } from '../config/lightBeams';
import { beamGeometry, beamMaterial } from './shared/LightBeam';
import { CollisionWorld, type ConvexCollider } from '../player/collision';
import { rockCollider } from './rockCollider';
import { Crevice } from './passage/Crevice';
import { createRockTemplates } from './RockGeometry';
import { FishSystem } from '../fish/FishSystem';

/** Placed procedural rock: authored presentations reuse the exact transform and structural hull. */
export interface RockPlacement {
  readonly mesh: THREE.Mesh;
  /** Index into the major or pebble template family. */
  readonly template: number;
  readonly solid: boolean;
  readonly collider?: ConvexCollider;
}

/**
 * Astra A11: how the tank is put together, seen from inside: a bead of black silicone down each
 * corner, and the frame's lip at the waterline. All of it lies
 * within the swimmer's clearance from the glass. One opaque mesh; `Aquarium.dispose` releases it.
 */
export function tankJoints(): THREE.Mesh {
  const W = 18,
    D = 14,
    H = 14,
    bead = 0.2,
    parts: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      // Three faces across the corner, hollow toward the water as a drawn bead is.
      const g = new THREE.CylinderGeometry(
        bead,
        bead,
        H,
        3,
        1,
        true,
        0,
        Math.PI / 2,
      );
      g.scale(-1, 1, -1);
      g.translate(bead, 0, bead);
      g.scale(-x, 1, -z);
      g.translate(x * W, H / 2, z * D);
      parts.push(g);
    }
  for (const s of [-1, 1]) {
    // The frame's lip round the top.
    parts.push(
      new THREE.BoxGeometry(W * 2, 0.5, 0.24).translate(
        0,
        H - 0.1,
        s * (D - 0.12),
      ),
      new THREE.BoxGeometry(0.24, 0.5, D * 2).translate(
        s * (W - 0.12),
        H - 0.1,
        0,
      ),
    );
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!merged) throw Error('The tank joints could not be built');
  const mesh = new THREE.Mesh(
    merged,
    new THREE.MeshStandardMaterial({
      color: 0x1a201f,
      roughness: 0.5,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
  );
  mesh.name = 'Tank glass joints';
  return mesh;
}
// Seeded scenery stays reproducible; no asset downloads or runtime randomness.
function randomSource(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export class Aquarium {
  readonly root = new THREE.Group();
  readonly collision: CollisionWorld;
  private readonly solidColliders: ConvexCollider[];
  /** The fish habitat's interest points (shared with the fish simulation by reference). */
  private readonly interestPoints: HabitatInterest[];
  /** V0.8 Pass 082: interest points withheld while a presentation override covers them. */
  private suspendedInterests: { interest: HabitatInterest; index: number }[] =
    [];
  readonly rockColliders: readonly ConvexCollider[];
  readonly rocks: readonly RockPlacement[];
  readonly sand: THREE.Mesh;
  readonly hardscape: HardscapeSystem;
  readonly ornaments: OrnamentSystem;
  readonly grass: MeadowSystem;
  readonly fish: FishSystem;
  readonly anchoredLife: AnchoredLife;
  /** v0.4 Pass 023: the hidden crevice leading to the outer waters. */
  readonly crevice: Crevice;
  readonly plants: PlantSystem;
  /** Pass 026: the plants framing the treasure chest. */
  private chestGarden?: ChestGarden;
  private readonly motes: THREE.Points;
  private readonly beams: THREE.Group;
  constructor() {
    const rand = randomSource(1729);
    const colliders: ConvexCollider[] = [];
    this.solidColliders = colliders;
    const interests: HabitatInterest[] = [];
    this.interestPoints = interests;
    const sandGeometry = new THREE.PlaneGeometry(36, 28, 90, 70);
    sandGeometry.rotateX(-Math.PI / 2);
    const positions = sandGeometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        z = positions.getZ(i);
      positions.setY(i, substrateHeight(x, z));
      color.setHSL(
        0.11,
        0.23,
        0.64 + 0.035 * Math.sin(x * 2.6 + z * 0.65) + rand() * 0.04,
      );
      color.toArray(colors, i * 3);
    }
    sandGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Pass 027B: soft low-poly sand (smooth tones and normals; Pass 024b blocked it per facet).
    const sand = new THREE.Mesh(
      softTerrain(sandGeometry),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
      }),
    );
    sand.name = 'Tank seabed';
    this.root.add(sand);
    this.sand = sand;

    const rockTemplates = createRockTemplates();
    let rockIndex = 0,
      pebbleIndex = 0;
    const rocks: RockPlacement[] = [];
    this.rocks = rocks;
    const rockMaterials = [0x71827b, 0x858575, 0x929083, 0x62777a].map(
      (c) =>
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.96,
          vertexColors: true,
          metalness: 0,
        }),
    );
    const rock = (x: number, z: number, size: number, solid = true): void => {
      const template = solid
        ? rockIndex % rockTemplates.major.length
        : pebbleIndex % rockTemplates.pebbles.length;
      const geometry = solid
        ? rockTemplates.major[rockIndex++ % rockTemplates.major.length]
        : rockTemplates.pebbles[pebbleIndex++ % rockTemplates.pebbles.length];
      const mesh = new THREE.Mesh(
        geometry,
        rockMaterials[Math.floor(rand() * rockMaterials.length)],
      );
      mesh.name = `Rock ${solid ? rockIndex : 34 + pebbleIndex}`;
      const height = size * (0.7 + rand() * 0.4);
      mesh.scale.set(size, height, size * (0.65 + rand() * 0.5));
      mesh.position.set(x, height * 0.61, z);
      mesh.rotation.set(rand() * 0.3, rand() * 6, rand() * 0.25);
      mesh.updateMatrix();
      const collider = solid ? rockCollider(geometry, mesh.matrix) : undefined;
      if (collider) colliders.push(collider);
      rocks.push({ mesh, template, solid, collider });
      this.root.add(mesh);
    };
    // The central sand channel is open, with planted rocky banks on either side.
    for (let i = 0; i < 34; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      rock(side * (5.5 + rand() * 10), -11 + rand() * 19, 0.6 + rand() * 2.0);
    }
    for (let i = 0; i < 55; i++)
      rock(-17 + rand() * 34, -13 + rand() * 26, 0.08 + rand() * 0.24, false);
    this.rockColliders = colliders.slice();
    this.hardscape = new HardscapeSystem(this.rockColliders);
    this.root.add(this.hardscape.root);
    colliders.push(...this.hardscape.colliders);
    this.ornaments = new OrnamentSystem(colliders);
    this.root.add(this.ornaments.root);
    colliders.push(...this.ornaments.colliders);
    interests.push(...this.ornaments.anchors);
    this.collision = new CollisionWorld(colliders, AQUARIUM);
    this.detailSand([
      ...this.rockColliders,
      ...this.hardscape.colliders,
      ...this.ornaments.colliders,
    ]);

    interests.push(
      ...marineInterests([...this.rockColliders, ...this.hardscape.colliders]),
    );
    const vegetationSolids = [
      ...this.rockColliders,
      ...this.hardscape.colliders,
      ...this.ornaments.vegetationColliders,
    ];
    this.plants = new PlantSystem(vegetationSolids, 1, 48193, [
      ...this.rockColliders,
      ...this.hardscape.colliders,
    ]);
    interests.push(...this.plants.interests);
    this.root.add(this.plants.root);
    this.grass = new MeadowSystem(vegetationSolids, this.plants.material);
    this.root.add(this.grass.root);
    // Pass 026: a small planted bed framing the treasure chest (its front stays open sand).
    const chest = this.ornaments.models.find((m) => m.kind === 'chest');
    if (chest) {
      this.chestGarden = new ChestGarden(chest, this.plants.material);
      this.root.add(this.chestGarden.root);
    }
    interests.push(...this.grass.interests, ...this.hardscape.interests);
    // Keep the pre-vegetation-pass scenery RNG stream for existing suspended particles.
    // Each of the former 65 plants consumed 3 placement + 5 * 3 leaf samples.
    for (let i = 0; i < 65 * 18; i++) rand();

    // Glass perimeter: translucent panels and restrained structural seams.
    const glass = new THREE.MeshBasicMaterial({
      color: 0x6dccc2,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const x of [-18, 18]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(28, 14), glass);
      panel.rotation.y = Math.PI / 2;
      panel.position.set(x, 7, 0);
      this.root.add(panel);
    }
    for (const z of [-14, 14]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(36, 14), glass);
      panel.position.set(0, 7, z);
      this.root.add(panel);
    }
    const box = new THREE.BoxGeometry(36, 14, 28);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(box),
      new THREE.LineBasicMaterial({
        color: 0x93c3b7,
        transparent: true,
        opacity: 0.3,
      }),
    );
    box.dispose();
    edges.position.y = 7;
    this.root.add(edges);
    this.root.add(tankJoints());
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 28, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x96d5c2,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.15,
      }),
    );
    surface.rotation.x = Math.PI / 2;
    surface.position.y = AQUARIUM.max.y;
    this.root.add(surface);

    const dust = new Float32Array(210 * 3);
    for (let i = 0; i < 210; i++) {
      dust[i * 3] = -18 + rand() * 36;
      dust[i * 3 + 1] = rand() * 14;
      dust[i * 3 + 2] = -14 + rand() * 28;
    }
    const particles = new THREE.BufferGeometry();
    particles.setAttribute('position', new THREE.BufferAttribute(dust, 3));
    this.motes = new THREE.Points(
      particles,
      new THREE.PointsMaterial({
        color: 0xc2e9d6,
        size: 0.035,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      }),
    );
    this.root.add(this.motes);
    this.beams = new THREE.Group();
    this.beams.name = 'Tank light shafts';
    // V0.7 Pass 064: soft layered beams (bright under the surface, fading with depth, soft edges)
    // replace the flat uniform cylinders, which read as sheets.
    const shafts = WATER_PROFILES.tank.shafts;
    if (shafts) {
      const geometry = beamGeometry({
        length: AQUARIUM.max.y - 0.4,
        topRadius: 0.45,
        bottomRadius: 1.7,
        intensity: shafts.intensity,
        tint: shafts.tint,
        topFade: 0.12,
      });
      const material = beamMaterial('Tank light shaft');
      for (const [i, [x, z]] of LIGHT_BEAMS.tank.beams.entries()) {
        const beam = new THREE.Mesh(geometry, material);
        beam.name = `Tank light shaft ${i}`;
        beam.position.set(x, LIGHT_BEAMS.tank.top, z);
        beam.rotation.z = TANK_BEAM_TILT;
        beam.renderOrder = 2;
        this.beams.add(beam);
      }
    }
    this.root.add(this.beams);
    for (const rock of this.rockColliders) {
      const x = (rock.min.x + rock.max.x) / 2,
        y = (rock.min.y + rock.max.y) / 2,
        z = (rock.min.z + rock.max.z) / 2;
      interests.push(
        {
          kind: 'rock-edge',
          position: { x: rock.min.x, y, z },
          normal: { x: -1, y: 0, z: 0 },
        },
        {
          kind: 'rock-edge',
          position: { x: rock.max.x, y, z },
          normal: { x: 1, y: 0, z: 0 },
        },
        {
          kind: 'rock-edge',
          position: { x, y: rock.max.y, z },
          normal: { x: 0, y: 1, z: 0 },
        },
      );
    }
    for (const z of [-8, -4, 0, 4, 8])
      interests.push({
        kind: 'open-water',
        position: { x: 0, y: 5, z },
        normal: { x: 0, y: 0, z: 0 },
      });
    for (const x of [-2, 2])
      for (const z of [-8, -4, 0, 4, 8])
        interests.push({
          kind: 'substrate',
          position: { x, y: substrateHeight(x, z), z },
          normal: { x: 0, y: 1, z: 0 },
        });
    this.anchoredLife = new AnchoredLife(
      { bounds: AQUARIUM, rocks: colliders },
      this.rockColliders,
      this.plants.placements,
      [
        ...this.ornaments.surfaceGroups,
        ...this.hardscape.formations.map((f, i) => ({
          id: `coral-${f.kind}-${i}`,
          colliders: f.colliders,
        })),
        { id: 'reef', colliders: this.rockColliders },
      ],
    );
    this.root.add(this.anchoredLife.root);
    this.fish = new FishSystem({
      bounds: AQUARIUM,
      rocks: colliders,
      creatureAnchors: [this.anchoredLife.anemone.host],
      interests,
      substrateHeight,
    });
    this.root.add(this.fish.root);
    // Pass 023: added last, in the clear space behind the central channel, so every earlier
    // placement (drawn from the shared random stream) is unchanged. Fish and the swimmer share the
    // same collider list, so both treat the outcrop as solid.
    this.crevice = new Crevice();
    this.root.add(this.crevice.root);
    colliders.push(...this.crevice.colliders);
  }
  /**
   * Replace the accepted coarse sand (whose RNG draws are preserved above) with a denser rippled
   * substrate. Uses its own seed; contact shading and banking come from nearby structural hulls.
   */
  private detailSand(solids: readonly ConvexCollider[]): void {
    const g = new THREE.PlaneGeometry(36, 28, 216, 168);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position,
      colors = new Float32Array(p.count * 3),
      color = new THREE.Color(),
      grain = randomSource(271828),
      // Each structure's upright faces (x, y, z, offset, and how far each leans): a flat list, for
      // every grain of the bed is measured against every face near it.
      footprints = solids.map(({ min, max, planes }) => ({
        x0: min.x - 0.8,
        x1: max.x + 0.8,
        z0: min.z - 0.8,
        z1: max.z + 0.8,
        faces: Float64Array.from(
          planes.flatMap((q) => {
            const h = Math.hypot(q.x, q.z);
            return h < 0.2 ? [] : [q.x, q.y * 0.05, q.z, q.offset, h];
          }),
        ),
      }));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      // Signed distance to the nearest structure footprint at sand level (planes are unit length).
      let distance = Infinity;
      for (const { x0, x1, z0, z1, faces } of footprints) {
        if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        let d = -Infinity;
        for (let f = 0; f < faces.length; f += 5) {
          const away =
            (faces[f] * x + faces[f + 1] + faces[f + 2] * z - faces[f + 3]) /
            faces[f + 4];
          if (away > d) d = away;
        }
        distance = Math.min(distance, d);
      }
      const contact = Math.max(0, Math.min(1, 1 - distance / 0.6));
      const relief = sandRelief(x, z, contact);
      p.setY(i, substrateHeight(x, z) + relief);
      const crest = relief / 0.03;
      color.setHSL(
        0.105 + (grain() - 0.5) * 0.012,
        0.2 + contact * 0.04,
        0.6 +
          0.04 * Math.min(1, crest) +
          (grain() - 0.5) * 0.03 -
          contact * 0.1,
      );
      color.toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    this.sand.geometry.dispose();
    this.sand.geometry = g;
  }
  /** Presentation overrides replace only their own structural hulls; the shared habitat keeps its identity. */
  replacePresentationColliders(
    previous: readonly ConvexCollider[],
    next: readonly ConvexCollider[],
  ): void {
    let insertion = this.solidColliders.length;
    for (const collider of previous) {
      const index = this.solidColliders.indexOf(collider);
      if (index >= 0) {
        insertion = Math.min(insertion, index);
        this.solidColliders.splice(index, 1);
      }
    }
    this.solidColliders.splice(
      insertion,
      0,
      ...next.filter((c) => !this.solidColliders.includes(c)),
    );
  }
  /**
   * V0.8 Pass 082: withhold the interest points a presentation override has covered with solid
   * rock, so no fish is sent into it. `restoreInterests` puts them back in their places.
   */
  suspendInterests(covered: (p: Readonly<Vec3>) => boolean): void {
    this.restoreInterests();
    for (let i = this.interestPoints.length - 1; i >= 0; i--) {
      const interest = this.interestPoints[i];
      if (!covered(interest.position)) continue;
      this.suspendedInterests.push({ interest, index: i });
      this.interestPoints.splice(i, 1);
    }
  }
  restoreInterests(): void {
    for (let k = this.suspendedInterests.length - 1; k >= 0; k--) {
      const { interest, index } = this.suspendedInterests[k];
      this.interestPoints.splice(index, 0, interest);
    }
    this.suspendedInterests = [];
  }
  update(
    time: number,
    reducedMotion: boolean,
    dt = 0,
    active = false,
    player?: PlayerPresence,
  ): void {
    this.ornaments.update(
      dt,
      active,
      reducedMotion,
      player,
      this.fish.simulation.fish,
    );
    // Surface riders sample this frame’s shader clock.
    this.plants.update(dt, active, reducedMotion);
    this.anchoredLife.update(dt, active, reducedMotion, player);
    this.fish.update(dt, active, reducedMotion, player);
    this.motes.position.y = reducedMotion ? 0 : Math.sin(time * 0.15) * 0.18;
    this.beams.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.12) * 0.015;
  }
  dispose(): void {
    this.chestGarden?.dispose();
    this.crevice.dispose();
    this.anchoredLife.dispose();
    this.ornaments.dispose();
    this.fish.dispose();
    this.grass.dispose();
    this.hardscape.dispose();
    this.plants.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.root.traverse((object) => {
      if (
        object instanceof THREE.Mesh ||
        object instanceof THREE.Points ||
        object instanceof THREE.LineSegments
      ) {
        geometries.add(object.geometry);
        if (Array.isArray(object.material))
          object.material.forEach((m) => materials.add(m));
        else materials.add(object.material);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.root.clear();
  }
}
