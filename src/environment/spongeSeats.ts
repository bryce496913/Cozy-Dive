import type * as THREE from 'three';

type Triple = readonly [number, number, number];
/** One clump of a sponge mesh, by its bounds (world, m), and how far it moves to meet the rock. */
export interface SpongeSeat {
  readonly min: Triple;
  readonly max: Triple;
  readonly move: Triple;
}
/**
 * Model and performance pass: the reef's sponges were grown over the rocks as they were before
 * those were sculpted again, which left some clumps hanging a hand's breadth clear of the new
 * surface. Each moves the shortest way that sets about a fifth of its main body on the rock
 * (`tests/sponge-seats.test.ts` checks every clump against the shipped rock).
 */
export const SPONGE_SEATS: Readonly<Record<string, readonly SpongeSeat[]>> = {
  Reef_Sponge: [
    {
      min: [-6.04, 0.88, 2.2],
      max: [-5.66, 1.24, 2.65],
      move: [-0.03, -0.05, -0.07],
    },
    {
      min: [-6.76, 0.26, 3.81],
      max: [-6.34, 0.63, 4.13],
      move: [-0.13, 0.08, -0.07],
    },
    {
      min: [-10.98, 1.68, 3.51],
      max: [-10.72, 1.97, 3.79],
      move: [0.2, 0.04, -0.02],
    },
    {
      min: [-10.83, 1.1, 2.5],
      max: [-10.58, 1.43, 2.73],
      move: [0.03, 0.01, 0.09],
    },
  ],
  Habitat_Sponge_EastChannel: [
    {
      min: [5.6, 1.46, -5.8],
      max: [6.09, 1.9, -5.37],
      move: [0.06, -0.05, 0.05],
    },
    {
      min: [5.54, 0.54, 1.67],
      max: [6.0, 0.93, 2.14],
      move: [0.0, -0.01, -0.03],
    },
  ],
  Habitat_Sponge_EastMassif: [
    {
      min: [11.73, 0.73, -7.52],
      max: [12.0, 1.15, -7.31],
      move: [-0.02, 0, -0.11],
    },
    {
      min: [6.58, 1.99, -9.81],
      max: [7.07, 2.55, -9.4],
      move: [-0.01, -0.02, 0.17],
    },
  ],
  Habitat_Sponge_EastOutcrops: [
    {
      min: [8.5, 0.31, 2.33],
      max: [8.71, 0.67, 2.52],
      move: [0.13, -0.01, 0.01],
    },
    {
      min: [10.38, 0.21, 3.37],
      max: [10.71, 0.71, 3.83],
      move: [-0.04, 0.01, -0.01],
    },
  ],
  Habitat_Sponge_EastTerraces: [
    {
      min: [14.66, 2.01, -5.26],
      max: [14.96, 2.44, -4.91],
      move: [-0.05, -0.02, -0.03],
    },
  ],
  Habitat_Sponge_WestMassif: [
    {
      min: [-11.16, 1.45, -9.07],
      max: [-10.88, 1.87, -8.78],
      move: [0.08, -0.05, 0.02],
    },
    {
      min: [-14.67, 0.88, -4.22],
      max: [-14.29, 1.2, -3.93],
      move: [-0.04, 0.0, -0.07],
    },
    {
      min: [-14.28, 0.09, -6.11],
      max: [-13.68, 0.7, -5.57],
      move: [-0.04, 0.01, 0.01],
    },
    {
      min: [-8.63, 1.51, -9.07],
      max: [-8.33, 1.76, -8.81],
      move: [-0.07, -0.04, 0.05],
    },
    {
      min: [-15.91, 1.73, -5.23],
      max: [-15.65, 1.91, -4.95],
      move: [0.01, -0.03, -0.01],
    },
  ],
  Habitat_Sponge_WestOutcrops: [
    {
      min: [-13.36, 0.26, 5.18],
      max: [-13.15, 0.65, 5.42],
      move: [-0.04, 0.01, 0.02],
    },
  ],
  Habitat_Sponge_WestTerraces: [
    {
      min: [-15.44, 0.25, -3.87],
      max: [-15.12, 0.67, -3.61],
      move: [0.04, 0.01, 0.09],
    },
    {
      min: [-10.42, 1.02, -4.06],
      max: [-10.06, 1.4, -3.47],
      move: [-0.03, -0.05, 0.01],
    },
  ],
};
/** How far outside its clump's bounds a lower detail level's vertex may lie. */
const SLACK = 0.04;
/** Move the clumps of the sponge mesh `name` (any detail level of it) onto the rock, in place. */
export function seatSponge(name: string, geometry: THREE.BufferGeometry): void {
  const p = geometry.getAttribute('position');
  for (const { min, max, move } of SPONGE_SEATS[name] ?? [])
    for (let i = 0; i < p.count; i++) {
      const at = [p.getX(i), p.getY(i), p.getZ(i)];
      if (at.every((v, k) => v >= min[k] - SLACK && v <= max[k] + SLACK))
        p.setXYZ(i, at[0] + move[0], at[1] + move[1], at[2] + move[2]);
    }
  geometry.boundingBox = geometry.boundingSphere = null;
}
