import { describe, expect, it } from 'vitest';
import {
  CAVE_FRAME,
  CAVE_LINK_FRAME,
  CLEFT,
  CLEFT_FRAME,
  CREVICE,
  CREVICE_FRAME,
  GROTTO,
  GROTTO_FRAME,
  ICE_FRAME,
  ICE_GATE_FRAME,
  KELP_FRAME,
  PASSAGE,
  type PassageFrame,
  SECRET_ICE_FRAME,
  SECRET_OUTER_FRAME,
  WRECK_LINK_FRAME,
} from '../src/config/passage';
import type { Vec3 } from '../src/config/world';
import {
  SINKHOLE,
  SINKHOLE_FRAME,
  WRECK,
  WRECK_FRAME,
} from '../src/config/wreck';
import {
  entryDistance,
  mouthDistance,
  type Reach,
  type WaterWorldId,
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
  // Whoever gets to a threshold before the water beyond it has loaded waits there. That wait has to
  // end: the loading must carry on wherever they wait, right up to the threshold and past it.
  const ways: [WaterWorldId, WaterWorldId, PassageFrame, Reach, boolean?][] = [
    ['aquarium', 'outer', CREVICE_FRAME, PASSAGE],
    ['outer', 'kelp', CLEFT_FRAME, CLEFT],
    ['kelp', 'outer', KELP_FRAME, PASSAGE],
    ['kelp', 'cave', GROTTO_FRAME, GROTTO],
    ['cave', 'kelp', CAVE_FRAME, CLEFT],
    ['kelp', 'wreck', SINKHOLE_FRAME, SINKHOLE, true],
    ['wreck', 'kelp', WRECK_FRAME, CLEFT, true],
    ['wreck', 'cave', WRECK_LINK_FRAME, GROTTO],
    ['cave', 'wreck', CAVE_LINK_FRAME, SINKHOLE],
    ['cave', 'ice', ICE_GATE_FRAME, GROTTO],
    ['ice', 'cave', ICE_FRAME, GROTTO],
    ['ice', 'outer', SECRET_ICE_FRAME, PASSAGE],
    ['outer', 'ice', SECRET_OUTER_FRAME, GROTTO],
  ];
  it.each(ways)(
    'goes on loading for a swimmer waiting at the way from %s to %s',
    (from, to, { origin, forward }, reach, shaft) => {
      for (let along = -3; along <= 3; along += 0.25)
        expect(
          worldWanted(
            to,
            from,
            shaft
              ? { ...origin, y: origin.y + along }
              : {
                  x: origin.x + forward.x * along,
                  y: origin.y,
                  z: origin.z + forward.z * along,
                },
            true,
            reach,
            'preload',
          ),
          `${along} m`,
        ).toBe(true);
    },
  );
  it('goes on loading the wreck all the way down the sinkhole', () => {
    for (let y = 14; y >= SINKHOLE.bottom; y -= 0.5)
      expect(
        entryDistance('kelp', 'wreck', { x: SINKHOLE.x, y, z: SINKHOLE.z }),
      ).toBeLessThan(SINKHOLE.preload);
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
