import { describe, expect, it } from 'vitest';
import { PASSAGE, SECRET, WRECK_CAVE } from '../src/config/passage';
import {
  crossing,
  LINK_DEPTH,
  passageDarkness,
  type WaterWorldId,
} from '../src/player/passage';

const ready = { outer: true, kelp: true, cave: true, ice: true, wreck: true };
/** Each linking tunnel: world, mouth, the way in (unit x/z), and the world it leads to. */
const links: [
  WaterWorldId,
  { x: number; y: number; z: number },
  number,
  number,
  WaterWorldId,
][] = [
  ['outer', SECRET.outer, 0, 1, 'ice'],
  ['ice', SECRET.ice, -1, 0, 'outer'],
  ['cave', WRECK_CAVE.cave, 1, 0, 'wreck'],
  ['wreck', WRECK_CAVE.wreck, 1, 0, 'cave'],
];

describe('linking tunnels darken like the other passages', () => {
  it.each(links)(
    '%s: darkens towards the swap and arrives in the dark',
    (world, mouth, fx, fz, target) => {
      const at = (d: number) => ({
        x: mouth.x + fx * d,
        y: mouth.y,
        z: mouth.z + fz * d,
      });
      expect(passageDarkness(world, at(-6))).toBe(0);
      let last = 0;
      for (let d = 0; d <= LINK_DEPTH; d += 0.3) {
        const dark = passageDarkness(world, at(d));
        expect(dark).toBeGreaterThanOrEqual(last);
        last = dark;
      }
      const swap = at(LINK_DEPTH + PASSAGE.hysteresis + 0.1),
        cross = crossing(world, swap, ready);
      expect(cross?.target).toBe(target);
      expect(passageDarkness(world, swap)).toBeGreaterThan(
        PASSAGE.darkPeak * 0.9,
      );
      // The far end's arrival point is just as dark, clearing as the swimmer swims out.
      const o = cross!.to.origin,
        f = cross!.to.forward,
        arrive = passageDarkness(target, o),
        out = passageDarkness(target, {
          x: o.x + f.x * 2,
          y: o.y,
          z: o.z + f.z * 2,
        });
      expect(arrive).toBeGreaterThan(PASSAGE.darkPeak * 0.9);
      expect(out).toBeLessThan(arrive);
    },
  );
});
