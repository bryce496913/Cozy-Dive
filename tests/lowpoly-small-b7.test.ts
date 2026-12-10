import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  brittleStarGeometry,
  brittleStarGeometryCoded,
  cucumberGeometry,
  cucumberGeometryCoded,
  salpGeometry,
  salpGeometryCoded,
  scallopGeometry,
  scallopGeometryCoded,
  seaPenGeometry,
  seaPenGeometryCoded,
  urchinGeometry,
  urchinGeometryCoded,
} from '../src/environment/ice/IceExtras';
import {
  combJellyShape,
  combJellyShapeCoded,
} from '../src/environment/ice/IceCritterShapes';
import {
  seaStarShape,
  seaStarShapeCoded,
} from '../src/environment/kelp/KelpShapes';
import {
  shrimpGeometry,
  shrimpGeometryCoded,
} from '../src/environment/cave/CaveVisitors';
import {
  DEN,
  lobsterAntennae,
  lobsterAntennaeCoded,
  lobsterDen,
  denDarkness,
} from '../src/environment/cave/CaveLobsters';

/**
 * Pass B7: the remaining static small creatures, the lobster's antennae and its den, authored in
 * Blender (tools/art/lowpoly/small_b7.py) in the bounds and frames of the code shapes they replace.
 */
const PAIRS: [
  string,
  () => THREE.BufferGeometry,
  () => THREE.BufferGeometry,
][] = [
  ['urchin', urchinGeometry, urchinGeometryCoded],
  ['brittle star', brittleStarGeometry, brittleStarGeometryCoded],
  ['sea cucumber', cucumberGeometry, cucumberGeometryCoded],
  ['scallop', scallopGeometry, scallopGeometryCoded],
  ['sea pen', seaPenGeometry, seaPenGeometryCoded],
  ['salp', salpGeometry, salpGeometryCoded],
  ['sea star', seaStarShape, seaStarShapeCoded],
  ['cleaner shrimp', shrimpGeometry, shrimpGeometryCoded],
  ['comb jelly', combJellyShape, combJellyShapeCoded],
  ['lobster antennae', lobsterAntennae, lobsterAntennaeCoded],
];
const bounds = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};
function colours(g: THREE.BufferGeometry): number {
  const c = g.getAttribute('color'),
    seen = new Set<string>();
  for (let i = 0; i < c.count; i++)
    seen.add([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(3)).join());
  return seen.size;
}

describe('Pass B7 Blender small creatures', () => {
  it.each(PAIRS)(
    '%s keeps the code shape’s size, footprint and resting height, faceted and colour-blocked',
    (_name, build, coded) => {
      const g = build(),
        old = coded(),
        a = bounds(g),
        b = bounds(old),
        sa = a.getSize(new THREE.Vector3()),
        sb = b.getSize(new THREE.Vector3()),
        largest = Math.max(sb.x, sb.y, sb.z);
      expect(Math.max(sa.x, sa.y, sa.z) / largest).toBeGreaterThan(0.9);
      expect(Math.max(sa.x, sa.y, sa.z) / largest).toBeLessThan(1.1);
      const ca = a.getCenter(new THREE.Vector3()),
        cb = b.getCenter(new THREE.Vector3());
      expect(Math.hypot(ca.x - cb.x, ca.z - cb.z)).toBeLessThan(0.1 * largest);
      expect(Math.abs(a.min.y - b.min.y)).toBeLessThan(0.1 * largest);
      expect(g.index).toBeNull();
      for (const attr of ['position', 'normal', 'color'])
        expect(g.getAttribute(attr).count).toBe(
          g.getAttribute('position').count,
        );
      const triangles = g.getAttribute('position').count / 3;
      expect(triangles).toBeLessThan(old.getAttribute('position').count / 3);
      expect(colours(g)).toBeGreaterThanOrEqual(2);
      expect(colours(g)).toBeLessThanOrEqual(8);
      g.dispose();
      old.dispose();
    },
  );

  it('builds the lobster den in its frame: mouth at z 0, floor at y 0, a dark hole behind', () => {
    const g = lobsterDen(),
      b = bounds(g);
    // The stones round the mouth sit a little sunk into the sand (playtest: the soft arch that
    // replaced the authored den sits a further 2 cm down).
    expect(b.min.y).toBeGreaterThanOrEqual(-0.04);
    expect(b.min.z).toBeLessThan(-DEN.deep);
    expect(b.max.x).toBeGreaterThan(DEN.half);
    // Playtest: the hole's darkness is its own black box filling the back, behind the mouth and
    // within the arch.
    const dark = bounds(denDarkness());
    expect(dark.max.z).toBeLessThan(0);
    expect(dark.min.z).toBeLessThan(-DEN.deep * 1.5);
    expect(dark.min.y).toBeLessThan(0);
    expect(dark.max.x).toBeLessThanOrEqual(b.max.x);
    // Playtest: a boulder closes the back of the arch, beyond the end of the darkness.
    expect(b.min.z).toBeLessThan(dark.min.z);
    g.dispose();
  });
});
