import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ConvexCollider } from '../../player/collision';
import { boxCollider } from '../passage/Crevice';
import { placed, SHIP, SHIP_POSE } from './WreckLayout';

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

/** Recognizable machinery and cabin fittings, authored in the same frame as their collision. */
function fixtureGeometry(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [],
    addBox = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
    ) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(x, y, z);
      parts.push(g);
    },
    addCylinder = (
      x: number,
      y: number,
      z: number,
      r: number,
      length: number,
      horizontal = false,
    ) => {
      const g = new THREE.CylinderGeometry(r, r, length, 8, 1);
      if (horizontal) g.rotateZ(Math.PI / 2);
      g.translate(x, y, z);
      parts.push(g);
    };
  // Engine block, paired cylinder heads, generator and tank bank.
  addBox(0.78, 2.05, -25.75, 3.15, 2.1, 5.1);
  for (const z of [-27.35, -25.75, -24.15])
    addCylinder(0.8, 3.25, z, 0.42, 2.5, true);
  addBox(-3.25, 1.9, -25.6, 1.2, 1.8, 4);
  for (const z of [-22.35, -21.15]) addCylinder(0, 2.05, z, 0.55, 2.1);
  // Pumps, valve wheels and a control console.
  for (const x of [-1.8, 2.55]) addCylinder(x, 1.65, -28.55, 0.38, 0.9);
  addBox(-2.35, 2.0, -21.4, 1.4, 1.4, 0.55);
  // Crew cabin bunk frames, lockers and a compact mess table on the upper level.
  for (const y of [4.9, 5.8]) {
    addBox(-3.5, y, -26.0, 1.6, 0.09, 0.72);
    addBox(3.5, y, -26.0, 1.6, 0.09, 0.72);
  }
  addBox(-3.75, 5.45, -22.0, 0.65, 1.7, 0.7);
  addBox(0, 4.95, -21.6, 1.5, 0.12, 0.9);
  return parts;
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

export interface WreckMaze {
  readonly mesh: THREE.Mesh;
  readonly colliders: ConvexCollider[];
  dispose(): void;
}

export function wreckMaze(): WreckMaze {
  const boxes = wreckMazeBoxes(),
    structural: THREE.BufferGeometry[] = boxes.map(([a, b]) => {
      const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      return g;
    }),
    parts = [...structural, ...fixtureGeometry()],
    geometry = mergeGeometries(parts)!,
    material = new THREE.MeshStandardMaterial({
      color: 0x4a3a2e,
      roughness: 0.95,
      metalness: 0.2,
    }),
    mesh = new THREE.Mesh(geometry, material);
  parts.forEach((g) => g.dispose());
  mesh.name = 'Wreck hold maze';
  // In the ship's frame (the geometry), placed in the cavern by the same pose as the ship.
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(SHIP_POSE);
  return {
    mesh,
    colliders: wreckMazeColliders(),
    dispose: () => {
      geometry.dispose();
      material.dispose();
      mesh.removeFromParent();
    },
  };
}
