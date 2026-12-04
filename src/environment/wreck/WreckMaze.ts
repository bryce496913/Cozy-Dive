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
  return [
    // The tween deck, open at the hold's after end (the way down).
    [
      [-h, TWEEN, hold.foreZ],
      [h, TWEEN + PLATE, hold.aftZ - 2.2],
    ],
    // Upper level: closed forward of the hatch; a baffle aft with its gap to starboard.
    upper(SHIP.hatch.foreZ - 0.6, -h, h),
    upper(hold.aftZ - 3.6, -h, 1.8),
    // Lower level, aft to fore: gaps port, starboard, port; then the breach (starboard).
    lower(hold.aftZ - 4.5, -1.8, h),
    lower(hold.aftZ - 7.5, -h, 1.8),
    lower(hold.aftZ - 10.5, -1.8, h),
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

export interface WreckMaze {
  readonly mesh: THREE.Mesh;
  readonly colliders: ConvexCollider[];
  dispose(): void;
}

export function wreckMaze(): WreckMaze {
  const boxes = wreckMazeBoxes(),
    parts = boxes.map(([a, b]) => {
      const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      return g;
    }),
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
