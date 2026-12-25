import * as THREE from 'three';
import {
  attachEnvironment,
  attachEnvironmentSteps,
  drain,
  environmentQuery,
  type EnvironmentAttachment,
  type InstancedAttachment,
} from './shared/AttachmentPlacement';
import {
  ATTACHMENT_PROFILES,
  type AttachmentProfile,
  type SurfaceKind,
} from './shared/SurfaceAttachment';
import { placementMemo } from './shared/PlacementMemo';
import type { GrowthMode } from './wreck/WreckGrowth';
import { SHIP, wreckShade } from './wreck/WreckLayout';
import {
  gardenSteps,
  areaGardens,
  type CoralGardens,
} from './shared/CoralGardens';
import {
  CAVE_ARCHES,
  CAVE_CENTRE_GARDENS,
  CAVE_GARDENS,
  GARDEN_BOULDERS,
  ICE_ARCHES,
  ICE_CENTRE_GARDENS,
  ICE_GARDENS,
  WRECK_DECK_GARDENS,
  WRECK_GARDENS,
} from './shared/GardenConfig';

/**
 * Pass 027C.2: the shared attachment system's integration in the worlds beyond the aquarium and
 * the outer reef (which plan their own growth through it). Each world's instanced surface growth
 * is attached to that world's visible surfaces (classified here by the meshes' own names) in one
 * occupancy context per world, through `attachEnvironment`, and its placement report is kept
 * for diagnostics. The worlds' growth keeps its own designed distribution: its current transforms
 * are the intended placements.
 */

/** A world's growth placement result, kept by its scene (and its coral gardens, if any). */
export type WorldAttachment = EnvironmentAttachment & {
  readonly gardens?: CoralGardens;
};

/** Visible meshes under `root` whose names match. */
function meshesNamed(root: THREE.Object3D, name: RegExp): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.visible && name.test(o.name)) out.push(o);
  });
  return out;
}

/** Attach a world's gardens to `parent`, releasing them with the world's attachment. */
function withGardens(
  result: EnvironmentAttachment,
  gardens: CoralGardens | undefined,
  parent: THREE.Object3D,
): WorldAttachment {
  if (!gardens) return result;
  parent.add(gardens.root);
  return {
    ...result,
    gardens,
    dispose: () => {
      result.dispose();
      gardens.dispose();
    },
  };
}

const instanced = (root: THREE.Object3D, name: string): THREE.InstancedMesh => {
  const o = root.getObjectByName(name);
  if (!(o instanceof THREE.InstancedMesh)) throw Error(`Missing ${name}`);
  return o;
};
const withSurfaces = (
  p: AttachmentProfile,
  extra: readonly SurfaceKind[],
): AttachmentProfile => ({ ...p, surfaces: [...p.surfaces, ...extra] });

/** The sea cave: crusts, tube sponges and sea squirts grow straight out of the walls and roof. */
export function attachCaveGrowth(
  environment: THREE.Object3D,
  growth: THREE.Object3D,
): WorldAttachment {
  return drain(attachCaveGrowthSteps(environment, growth));
}
/** `attachCaveGrowth` as steps (yielding while its gardens grow), for a staged build. */
export function* attachCaveGrowthSteps(
  environment: THREE.Object3D,
  growth: THREE.Object3D,
  memo = placementMemo('cave'),
): Generator<void, WorldAttachment> {
  const query = environmentQuery(
    [environment],
    (n) =>
      n === 'Cave wall' || n === 'Cave chimney'
        ? 'caveWall'
        : n === 'Cave sand'
          ? 'sand'
          : n === 'Cave boulders'
            ? 'rock'
            : undefined,
    undefined,
    memo,
  );
  const wall = (name: string): InstancedAttachment => ({
    mesh: instanced(growth, name),
    profile: ATTACHMENT_PROFILES.encrusting,
    search: 'axis',
    // The wall and its chimney are one rock face, drawn from inside (its winding faces the rock).
    multiSupport: true,
    requireFacing: false,
  });
  let gardens: CoralGardens | undefined;
  const result = yield* attachEnvironmentSteps(
    query,
    [wall('Encrusting sponges'), wall('Tube sponges'), wall('Sea squirts')],
    undefined,
    // Pass 027D.2: localised sponge gardens on the boulders and the floor around them.
    function* (q, index, report) {
      const boulders = meshesNamed(environment, /^Cave boulders$/);
      if (!boulders.length) return;
      gardens = yield* gardenSteps(
        [
          ...areaGardens(boulders, CAVE_GARDENS.cell, CAVE_GARDENS.formations),
          ...CAVE_CENTRE_GARDENS,
        ],
        {
          query: q,
          index,
          report,
          supports: boulders,
          palette: 'cave',
          span: CAVE_GARDENS.span,
          lodDistance: CAVE_GARDENS.lodDistance,
          boulders: GARDEN_BOULDERS.cave,
          arches: CAVE_ARCHES,
        },
      );
    },
  );
  return withGardens(result, gardens, growth);
}

/** The wreck: growth on the hull's plating, the decks and the cavern's rock. */
export function attachWreckGrowth(
  cavern: THREE.Object3D,
  growth: readonly { mesh: THREE.InstancedMesh; mode: GrowthMode }[],
): WorldAttachment {
  return drain(attachWreckGrowthSteps(cavern, growth));
}
/** `attachWreckGrowth` as steps (yielding while its gardens grow), for a staged build. */
export function* attachWreckGrowthSteps(
  cavern: THREE.Object3D,
  growth: readonly { mesh: THREE.InstancedMesh; mode: GrowthMode }[],
  memo = placementMemo('wreck'),
): Generator<void, WorldAttachment> {
  const own = new Set<THREE.Object3D>(growth.map((g) => g.mesh)),
    query = environmentQuery(
      [cavern],
      (n) =>
        /sand|seabed/i.test(n)
          ? 'sediment'
          : /light|glow|beam|window|sky/i.test(n)
            ? undefined
            : /^Wreck (roof|far wall|near wall|west wall|east wall|shaft top|rocks)/.test(
                  n,
                )
              ? 'rock'
              : 'wreck',
      own,
      memo,
    );
  let gardens: CoralGardens | undefined;
  const result = yield* attachEnvironmentSteps(
    query,
    growth.map(({ mesh, mode }) => ({
      mesh,
      profile:
        mode === 'fan'
          ? ATTACHMENT_PROFILES.fan
          : ATTACHMENT_PROFILES.encrusting,
      // Every kind is searched back along its own growth axis (decks: straight down).
      search: 'axis',
      // The plating's winding is not reliable (drawn double-sided): nearest hit along the axis.
      requireFacing: false,
      // The hull is one structure built of many plates: a crust may span their seams.
      multiSupport: true,
    })),
    undefined,
    // Pass 027D.2: coral gardens on the cavern's rock and the seabed around it, clear of the
    // hull (its sides, openings and the swim around it) and of the shaft down from the kelp.
    function* (q, index, report) {
      const rocks = meshesNamed(
        cavern,
        /^Wreck (rocks|far wall|near wall|west wall|east wall)/,
      );
      if (!rocks.length) return;
      const keepOut: { x: number; z: number; r: number }[] = [
        { x: 0, z: -26.5, r: 3.5 },
      ];
      for (let z = SHIP.bowZ - 4; z <= SHIP.sternZ + 4; z += 4)
        keepOut.push({ x: 0, z, r: SHIP.half + WRECK_GARDENS.hullClearance });
      gardens = yield* gardenSteps(
        areaGardens(rocks, WRECK_GARDENS.cell, WRECK_GARDENS.formations),
        {
          query: q,
          index,
          report,
          supports: rocks,
          palette: 'wreck',
          span: WRECK_GARDENS.span,
          lodDistance: WRECK_GARDENS.lodDistance,
          boulders: GARDEN_BOULDERS.wreck,
          keepOut,
        },
      );
      // Pass 029C review: hard coral across the ship's exterior decks and roofs. Only what is
      // at deck level or above (never the lower hull or seabed), never inside its rooms, and
      // clear of the hatch, the shaft's arrival and the deckhouse door.
      const ship: THREE.Mesh[] = [];
      cavern.traverse((o) => {
        if (
          o instanceof THREE.Mesh &&
          !(o instanceof THREE.InstancedMesh) &&
          !own.has(o) &&
          !/sand|seabed|light|glow|beam|window|sky|maze|darkness/i.test(
            o.name,
          ) &&
          !/^Wreck (roof|far wall|near wall|west wall|east wall|shaft|rocks)/.test(
            o.name,
          )
        )
          ship.push(o);
      });
      if (!ship.length) return;
      const deck = yield* gardenSteps(
        areaGardens(
          ship,
          WRECK_DECK_GARDENS.cell,
          WRECK_DECK_GARDENS.formations,
        ),
        {
          query: q,
          index,
          report,
          supports: ship,
          palette: 'wreck',
          span: WRECK_GARDENS.span * 0.8,
          lodDistance: WRECK_GARDENS.lodDistance,
          minY: SHIP.deck - 0.3,
          exclude: (p) => wreckShade(p) > 0,
          keepOut: [
            { x: 0, z: (SHIP.hatch.foreZ + SHIP.hatch.aftZ) / 2, r: 3 },
            { x: 0, z: -26.5, r: 2.2 },
          ],
        },
      );
      if (gardens) {
        gardens.root.add(deck.root);
        const shore = gardens,
          base = shore.dispose.bind(shore);
        gardens = {
          ...shore,
          colliders: [...shore.colliders, ...deck.colliders],
          colonies: shore.colonies + deck.colonies,
          dispose: () => {
            deck.dispose();
            base();
          },
        };
      } else gardens = deck;
    },
  );
  return withGardens(result, gardens, cavern);
}

/** The Antarctic garden: sponges, soft corals, anemones and feather stars on mud and stone. */
export function attachIceGrowth(
  environment: THREE.Object3D,
  garden: {
    readonly attachable: Record<
      'sponges' | 'corals' | 'columns' | 'crowns' | 'feathers',
      THREE.InstancedMesh
    >;
    rebase(): void;
  },
): WorldAttachment {
  return drain(attachIceGrowthSteps(environment, garden));
}
/** `attachIceGrowth` as steps (yielding while its gardens grow), for a staged build. */
export function* attachIceGrowthSteps(
  environment: THREE.Object3D,
  garden: {
    readonly attachable: Record<
      'sponges' | 'corals' | 'columns' | 'crowns' | 'feathers',
      THREE.InstancedMesh
    >;
    rebase(): void;
  },
  memo = placementMemo('ice'),
): Generator<void, WorldAttachment> {
  const query = environmentQuery(
      [environment],
      (n) =>
        n === 'Ice seabed'
          ? 'sediment'
          : n === 'Dropstones' || n === 'Ice rock wall'
            ? 'rock'
            : n === 'Icebergs and sea ice'
              ? 'ice'
              : undefined,
      undefined,
      memo,
    ),
    g = garden.attachable,
    mud: SurfaceKind[] = ['sediment'];
  let gardens: CoralGardens | undefined;
  const result = yield* attachEnvironmentSteps(
    query,
    [
      // Largest first: the glass sponges, then the soft corals, anemones and feather stars.
      {
        mesh: g.sponges,
        profile: withSurfaces(ATTACHMENT_PROFILES.sponge, mud),
        search: 'down',
      },
      {
        mesh: g.corals,
        profile: withSurfaces(ATTACHMENT_PROFILES.soft, mud),
        search: 'down',
      },
      {
        mesh: g.columns,
        profile: ATTACHMENT_PROFILES.anemone,
        search: 'down',
        partners: [g.crowns],
      },
      {
        mesh: g.feathers,
        profile: withSurfaces(ATTACHMENT_PROFILES.fan, mud),
        search: 'down',
      },
    ],
    undefined,
    // Playtest: cold-water gardens and boulders on the stones and the mud, and an arch to swim
    // through over a sand lane (after the garden's own life, in the same occupancy).
    function* (q, index, report) {
      const stones = meshesNamed(environment, /^(Dropstones|Ice rock wall)$/);
      if (!stones.length) return;
      gardens = yield* gardenSteps(
        [
          ...areaGardens(stones, ICE_GARDENS.cell, ICE_GARDENS.formations),
          ...ICE_CENTRE_GARDENS,
        ],
        {
          query: q,
          index,
          report,
          supports: stones,
          palette: 'ice',
          span: ICE_GARDENS.span,
          lodDistance: ICE_GARDENS.lodDistance,
          boulders: GARDEN_BOULDERS.ice,
          arches: ICE_ARCHES,
        },
      );
    },
  );
  garden.rebase();
  return withGardens(result, gardens, environment);
}

/** The kelp forest: each stalk's holdfast on the seabed or a boulder, the stalk growing up. */
export function attachKelpGrowth(
  environment: THREE.Object3D,
  stalks: THREE.Object3D,
  memo = placementMemo('kelp'),
): WorldAttachment {
  const query = environmentQuery(
      [environment],
      (n) =>
        n === 'Kelp seabed'
          ? 'sand'
          : /boulder|rock|geology/i.test(n) && n !== 'Kelp tank walls'
            ? 'rock'
            : n === 'Kelp wall'
              ? 'rock'
              : undefined,
      undefined,
      memo,
    ),
    meshes: THREE.InstancedMesh[] = [];
  stalks.traverse((o) => {
    if (o instanceof THREE.InstancedMesh && /^Kelp stalks /.test(o.name))
      meshes.push(o);
  });
  return attachEnvironment(
    query,
    meshes.map((mesh) => ({
      mesh,
      profile: ATTACHMENT_PROFILES.kelp,
      search: 'down',
      // A stalk stays in its own patch of the forest.
      reach: 0.6,
    })),
  );
}
