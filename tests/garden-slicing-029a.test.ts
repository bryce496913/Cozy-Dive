import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCoralGardens,
  buildCoralGardensAsync,
  GARDEN_SLICE_MS,
  surfaceTriangles,
  type GardenSpec,
  type GardenWorld,
} from '../src/environment/shared/CoralGardens';
import {
  OccupancyIndex,
  SurfaceQuery,
} from '../src/environment/shared/SurfaceAttachment';

/**
 * Pass 029A: the aquarium → outer reef transition sat in a black tunnel for minutes because the
 * outer reef's coral gardens were placed in multi-second blocks (one per garden) before the reef
 * opened. The async build must now yield inside a garden, in short slices, and place the same
 * colonies as the synchronous build.
 */
function world(): GardenWorld {
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40, 8, 8).rotateX(-Math.PI / 2),
  );
  const rock = new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 4));
  rock.position.set(0, 0.6, 0);
  sand.updateMatrixWorld(true);
  rock.updateMatrixWorld(true);
  return {
    query: new SurfaceQuery([
      { mesh: sand, kind: 'sand', id: 'sand' },
      { mesh: rock, kind: 'rock', id: 'rock' },
    ]),
    index: new OccupancyIndex(),
    supports: [rock],
    palette: 'tank',
    span: 0.4,
    lodDistance: 20,
  };
}
const specs: GardenSpec[] = [
  {
    id: 't-0',
    x: 0,
    z: 0,
    radius: 4,
    families: { massive: 1, brain: 1 },
    tone: 'natural',
    colonies: 24,
    foundations: 4,
    seed: 29001,
  },
];

afterEach(() => vi.restoreAllMocks());

describe('Pass 029A: coral gardens never hold the page in one block', () => {
  it('the async build yields inside a garden and places what the sync build places', async () => {
    const sync = buildCoralGardens(specs, world());
    // A slow clock: every reading is a full slice later, so each check point yields.
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(
      () => (t += GARDEN_SLICE_MS + 1),
    );
    let pauses = 0;
    const sliced = await buildCoralGardensAsync(specs, world(), async () => {
      pauses++;
    });
    expect(pauses).toBeGreaterThan(specs.length * 4);
    if (!sliced) throw Error('not cancelled, so built');
    expect(sliced.colonies).toBe(sync.colonies);
    expect(sliced.foundations).toBe(sync.foundations);
    sync.dispose();
    sliced.dispose();
  });

  it('Pass 029B: a build released part way stops, returns nothing and frees what it made', async () => {
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(
      () => (t += GARDEN_SLICE_MS + 1),
    );
    const disposed = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    let pauses = 0;
    const result = await buildCoralGardensAsync(
      specs,
      world(),
      async () => {
        pauses++;
      },
      () => pauses >= 3,
    );
    expect(result).toBeUndefined();
    expect(pauses).toBe(3);
    expect(disposed).toHaveBeenCalled();
  });

  it('samples coral roots only from upward faces (no colony on a culled underside)', () => {
    const up = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    );
    const down = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(Math.PI / 2),
    );
    up.updateMatrixWorld(true);
    down.updateMatrixWorld(true);
    expect(surfaceTriangles([up], 0, 0, 3, 0.35, Infinity).tris.length).toBe(
      18,
    );
    expect(surfaceTriangles([down], 0, 0, 3, 0.35, Infinity).tris.length).toBe(
      0,
    );
  });
});

describe('playtest: hard coral is solid', () => {
  it('every colony, small ones included, gets a collider', () => {
    const g = buildCoralGardens(specs, world());
    expect(g.colonies).toBeGreaterThan(0);
    expect(g.colliders.length).toBeGreaterThanOrEqual(g.colonies);
    g.dispose();
  });
});
