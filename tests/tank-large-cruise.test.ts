import { describe, expect, it } from 'vitest';
import { TANK_BABIES, isLargeMiniature } from '../src/config/babies';
import { TankBaby } from '../src/creatures/babies/TankBaby';

/** Playtest: the large miniatures cruise the open water instead of waiting where they were placed. */
describe('large tank creatures cruise', () => {
  const habitat = { solids: [], floor: () => 0 },
    eye = { x: 0, y: 4, z: 7 };
  it('every large swimming miniature travels round the tank, clear and inside it', () => {
    const swimmers = TANK_BABIES.filter(
      (d) =>
        isLargeMiniature(d) &&
        d.motion !== 'crawl' &&
        d.motion !== 'still' &&
        d.id !== 'spotted-eagle-ray',
    );
    expect(swimmers.length).toBeGreaterThan(0);
    for (const d of swimmers) {
      const b = new TankBaby(d, habitat, eye),
        start = { ...b.position };
      let travelled = 0,
        last = { ...start };
      for (let i = 0; i < 30 * 40; i++) {
        b.update(1 / 30, true, false);
        travelled += Math.hypot(
          b.position.x - last.x,
          b.position.y - last.y,
          b.position.z - last.z,
        );
        last = { ...b.position };
        expect(
          b.navigation.safe(b.position.x, b.position.y, b.position.z),
          d.id,
        ).toBe(true);
      }
      expect(travelled, d.id).toBeGreaterThan(4);
    }
  });
});
