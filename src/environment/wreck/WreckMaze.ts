import * as THREE from 'three';
import type { ConvexCollider } from '../../player/collision';
import { boxCollider } from '../passage/Crevice';
import {
  cargoDetail,
  crewCabin,
  engineRoomFittings,
  generatorSet,
  holdPlating,
  mainEngine,
  tankBank,
} from './WreckInterior';
import {
  bridgeFittings,
  deckFittings,
  gearFittings,
  houseFittings,
  hullFittings,
  sternFittings,
} from './WreckExterior';
import { placed, SHIP, SHIP_POSE } from './WreckLayout';
import { Fittings } from './WreckParts';

type Box = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
];

/** Playtest: the hold's maze, its plate thickness (m) and the tween deck's height. */
const PLATE = 0.14;
const TWEEN = 3.6;

/**
 * Playtest: a maze through the hold. Down the cargo hatch onto a tween deck, aft past a baffle and
 * down through the opening at the hold's after end; then forward along the bottom, zig-zagging
 * through gaps in three baffles, to the torn breach in the starboard side.
 */
export function wreckMazeBoxes(): Box[] {
  const h = SHIP.half - 0.15,
    hold = SHIP.hold,
    floor = hold.floor,
    top = SHIP.deck,
    lower = (z: number, x0: number, x1: number): Box => [
      [x0, floor, z - PLATE / 2],
      [x1, TWEEN, z + PLATE / 2],
    ],
    upper = (z: number, x0: number, x1: number): Box => [
      [x0, TWEEN + PLATE, z - PLATE / 2],
      [x1, top, z + PLATE / 2],
    ];
  const deckEnd = hold.aftZ - 2.1;
  return [
    // The partial tween deck is cut around the hatch and open at its aft end.
    [
      [-h, TWEEN, hold.foreZ],
      [h, TWEEN + PLATE, SHIP.hatch.foreZ],
    ],
    [
      [-h, TWEEN, SHIP.hatch.aftZ],
      [h, TWEEN + PLATE, deckEnd],
    ],
    [
      [-h, TWEEN, SHIP.hatch.foreZ],
      [-SHIP.hatch.half, TWEEN + PLATE, SHIP.hatch.aftZ],
    ],
    [
      [SHIP.hatch.half, TWEEN, SHIP.hatch.foreZ],
      [h, TWEEN + PLATE, SHIP.hatch.aftZ],
    ],
    // Upper level: closed forward of the hatch; a baffle aft with its gap to starboard.
    upper(SHIP.hatch.foreZ - 0.6, -h, h),
    upper(hold.aftZ - 3.6, -h, 2.15),
    // Lower level, aft to fore: gaps port, starboard, port; then the breach (starboard).
    lower(-25.2, -h, 2.15),
    lower(-31.3, -2.15, h),
    lower(-37.2, -h, 2.15),
    // Engine bed, generator and tank banks: substantial but with a generous route around them.
    [
      [-0.8, floor, -28.3],
      [2.35, 3.35, -23.2],
    ],
    [
      [-3.85, floor, -27.6],
      [-2.65, 2.75, -23.6],
    ],
    [
      [-0.65, floor, -22.9],
      [0.65, 3.15, -20.5],
    ],
    // Crew-level compartment walls, their broad central/side openings reading as broken doors.
    [
      [-h, 4.45, -27.9],
      [-1.15, top, -27.72],
    ],
    [
      [1.15, 4.45, -27.9],
      [h, top, -27.72],
    ],
    [
      [-h, 4.45, -24.2],
      [1.65, top, -24.02],
    ],
  ];
}

/**
 * Pass 029 cleanup: the maze's colliders in the cavern. The boxes are in the ship's frame; like the
 * hull's own colliders they are placed with `SHIP_POSE` (its list, trim and burial). Shared by the
 * swimmer's collision and the fish's steering.
 */
export function wreckMazeColliders(): ConvexCollider[] {
  return wreckMazeBoxes().map(([a, b]) =>
    placed(boxCollider([...a], [...b]), SHIP_POSE),
  );
}

/** Which of `wreckMazeBoxes` are machines, drawn as machinery filling their collider. */
const ENGINE = 9,
  GENERATOR = 10,
  TANKS = 11;

export interface WreckMaze {
  /** The hold's decks, bulkheads, machinery and quarters. */
  readonly mesh: THREE.Mesh;
  /**
   * Astra A11: the fittings on the ship's outside and in her bridge. Both meshes join the cavern
   * only once the growth is settled, so no colony ever takes them for hull.
   */
  readonly fittings: THREE.Mesh;
  readonly colliders: ConvexCollider[];
  dispose(): void;
}

/** What fills the hold, in the ship's frame. */
export function wreckInterior(): THREE.BufferGeometry {
  const boxes = wreckMazeBoxes(),
    f = new Fittings();
  holdPlating(
    f,
    boxes.filter((_, i) => i < ENGINE || i > TANKS),
  );
  mainEngine(f, boxes[ENGINE]);
  generatorSet(f, boxes[GENERATOR]);
  tankBank(f, boxes[TANKS]);
  engineRoomFittings(f);
  crewCabin(f);
  cargoDetail(f);
  return f.build();
}
/** The ship's exterior and bridge fittings, in her frame. */
export function wreckFittings(): THREE.BufferGeometry {
  const f = new Fittings();
  hullFittings(f);
  deckFittings(f);
  gearFittings(f);
  houseFittings(f);
  sternFittings(f);
  bridgeFittings(f);
  return f.build();
}

export function wreckMaze(): WreckMaze {
  // The wreck's own painted, corroded steel (as `ShipwreckModel`), one-sided: in the
  // hold every hidden back would be lit by the torch as well.
  const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.06,
      flatShading: true,
    }),
    placedMesh = (geometry: THREE.BufferGeometry, name: string) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      // In the ship's frame (the geometry), placed in the cavern by the same pose as the ship.
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(SHIP_POSE);
      return mesh;
    },
    mesh = placedMesh(wreckInterior(), 'Wreck hold maze'),
    fittings = placedMesh(wreckFittings(), 'Wreck made fittings');
  return {
    mesh,
    fittings,
    colliders: wreckMazeColliders(),
    dispose: () => {
      for (const m of [mesh, fittings]) {
        m.geometry.dispose();
        m.removeFromParent();
      }
      material.dispose();
    },
  };
}
