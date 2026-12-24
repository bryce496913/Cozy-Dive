import type { WallVisitorId } from '../../config/visitors';
import type { SightCandidate } from '../../discovery/journal';
import * as THREE from 'three';
import type { AssetLoader } from '../../assets/AssetLoader';
import { OUTER } from '../../config/passage';
import type { Vec3 } from '../../config/world';
import type { Obstacles } from '../../creatures/cruising';
import type { PlayerPresence } from '../../fish/FishDiverReaction';
import { OuterCreatures, type CruiseGroup } from './OuterCreatures';
import { alone, school, stadium } from './WallVisitors';

/**
 * Playtest: big animals pass by outside the side glass too, not only out past the wall. Each swims
 * a long loop parallel to its side glass (from near the wall's lip back towards the cliff and
 * round), its near lane a few metres beyond the glass, its far lane fading into the haze. They are
 * there from the start of a visit, on the visits drawn for them, unlike the wall's visitors (which
 * arrive during it), and leave the wall's loops untouched.
 */

/** The loops' middle along the reef (z), half their straight length, and their turn radius (m). */
const SIDE_LOOP = { z: -44, half: 8, radius: 4, offset: 4 } as const;

/**
 * A stadium loop running along z beside the glass on `side` (-1 left, +1 right): its near lane
 * `offset` m beyond the glass, its far lane `2 * radius` further out.
 */
export function sideLoop(
  side: -1 | 1,
  y: (z: number) => number,
  reverse = false,
): Vec3[] {
  const s = SIDE_LOOP,
    out = side * (OUTER.glass.halfWidth + s.offset + s.radius);
  // Built along x round the origin, then turned to run along z on its side.
  return stadium(0, 0, s.half, s.radius, () => 0, reverse).map((p) => {
    const z = s.z + p.x;
    return { x: out - side * p.z, y: y(z), z };
  });
}

export const SIDE_VISITORS: readonly CruiseGroup[] = [
  {
    species: 'manta-ray',
    openWater: true,
    waypoints: sideLoop(-1, (z) => 2 + 0.5 * Math.sin(z * 0.2)),
    members: alone,
  },
  {
    species: 'great-hammerhead',
    openWater: true,
    waypoints: sideLoop(-1, () => -8, true),
    members: alone,
  },
  {
    species: 'whale-shark',
    openWater: true,
    waypoints: sideLoop(1, (z) => 5 + 0.4 * Math.sin(z * 0.15), true),
    members: alone,
  },
  {
    species: 'scalloped-hammerhead',
    openWater: true,
    waypoints: sideLoop(1, (z) => -6 + 0.4 * Math.sin(z * 0.2)),
    members: school.slice(0, 4),
  },
];

export class SideVisitors {
  readonly creatures: OuterCreatures;
  readonly ready: Promise<boolean>;
  /** Seen only on the visits they are here. */
  readonly sightings: SightCandidate[] = [];
  private here: ReadonlySet<string> = new Set();
  private settled = false;

  constructor(obstacles: Obstacles, loader: AssetLoader) {
    this.creatures = new OuterCreatures(
      obstacles,
      loader,
      SIDE_VISITORS,
      'Side visitors',
      OUTER.glass.bottom,
    );
    this.ready = this.creatures.ready.then((ok) => {
      this.creatures.sightings.forEach((c, i) => {
        const group = this.creatures.sightingGroupOf[i];
        this.sightings.push({
          ...c,
          visibleFrom: () => this.creatures.isGroupShown(group),
        });
      });
      return ok;
    });
  }
  /**
   * A new visit to the outer reef: only the animals drawn for it are here, circling out at the
   * sides from the start. Call far from the glass (they come and go at once).
   */
  arrive(here: Iterable<WallVisitorId>): void {
    this.here = new Set(here);
    this.settled = false;
  }
  get root(): THREE.Group {
    return this.creatures.root;
  }
  update(
    dt: number,
    active: boolean,
    reducedMotion: boolean,
    player: PlayerPresence,
    camera: THREE.Camera,
  ): void {
    // Once the reef is ready (its warm-up draws every one of them first).
    if (active && !this.settled) {
      this.settled = true;
      SIDE_VISITORS.forEach((g, i) =>
        this.creatures.showGroup(i, this.here.has(g.species)),
      );
    }
    this.creatures.update(dt, active, reducedMotion, player, camera);
  }
  dispose(): void {
    this.sightings.length = 0;
    this.creatures.dispose();
  }
}
