import { describe, expect, it } from 'vitest';
import {
  CAVE_FRAME,
  CLEFT,
  CREVICE,
  GROTTO,
  KELP_FRAME,
  PASSAGE,
  SECRET_ICE_FRAME,
} from '../src/config/passage';
import type { Vec3 } from '../src/config/world';
import { SINKHOLE, WRECK } from '../src/config/wreck';
import {
  entryDistance,
  mouthDistance,
  worldWanted,
} from '../src/player/passage';

const far: Vec3 = { x: 1e4, y: 0, z: 1e4 };
const near = (o: Vec3): Vec3 => ({ x: o.x, y: o.y, z: o.z });

describe('which worlds stay loaded (mobile memory)', () => {
  it('always keeps the world the swimmer is in', () => {
    expect(worldWanted('kelp', 'kelp', far, false, CLEFT, 'release')).toBe(
      true,
    );
  });
  it('lets go of worlds further back once away from their entrances', () => {
    // Deep in the sea cave, far from its tunnels: neither the outer waters nor the kelp forest.
    expect(worldWanted('outer', 'cave', far, true, PASSAGE, 'release')).toBe(
      false,
    );
    expect(worldWanted('kelp', 'cave', far, true, CLEFT, 'release')).toBe(
      false,
    );
    expect(worldWanted('kelp', 'ice', far, true, CLEFT, 'release')).toBe(false);
    expect(worldWanted('wreck', 'cave', far, true, SINKHOLE, 'release')).toBe(
      false,
    );
  });
  it('keeps and reloads a neighbour near the way back to it', () => {
    const atCaveMouth = near(CAVE_FRAME.origin);
    expect(
      worldWanted('kelp', 'cave', atCaveMouth, true, CLEFT, 'preload'),
    ).toBe(true);
    expect(
      worldWanted('kelp', 'cave', atCaveMouth, true, GROTTO, 'release'),
    ).toBe(true);
  });
  it('reloads the outer waters from the kelp forest and from under the ice', () => {
    expect(entryDistance('kelp', 'outer', near(KELP_FRAME.origin))).toBe(0);
    expect(entryDistance('ice', 'outer', near(SECRET_ICE_FRAME.origin))).toBe(
      0,
    );
    expect(
      worldWanted(
        'outer',
        'kelp',
        near(KELP_FRAME.origin),
        true,
        PASSAGE,
        'preload',
      ),
    ).toBe(true);
  });
  it('loads the outer waters from the tank as before', () => {
    const mouth: Vec3 = {
      x: CREVICE.mouthX,
      y: CREVICE.centre.y,
      z: CREVICE.centre.z,
    };
    expect(entryDistance('aquarium', 'outer', mouth)).toBe(
      mouthDistance(mouth),
    );
    expect(
      worldWanted('outer', 'aquarium', mouth, true, PASSAGE, 'preload'),
    ).toBe(true);
    expect(
      worldWanted('outer', 'aquarium', mouth, false, PASSAGE, 'preload'),
    ).toBe(false);
  });
  it('lets the kelp forest go deep in the wreck, below its shaft', () => {
    const shaft = {
      x: WRECK.shaft.x,
      y: WRECK.shaft.threshold,
      z: WRECK.shaft.z,
    };
    const onDeck = { x: shaft.x, y: shaft.y - 24, z: shaft.z };
    expect(
      worldWanted('kelp', 'wreck', onDeck, true, SINKHOLE, 'release'),
    ).toBe(false);
    expect(worldWanted('kelp', 'wreck', shaft, true, SINKHOLE, 'preload')).toBe(
      true,
    );
  });
  it('holds a loaded world a little further out than it starts loading', () => {
    for (const reach of [PASSAGE, CLEFT, GROTTO, SINKHOLE])
      expect(reach.release).toBeGreaterThan(reach.preload);
  });
});
