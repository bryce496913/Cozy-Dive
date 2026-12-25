import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ASSET_REGISTRY } from '../src/assets/AssetRegistry';
import { finishLargeCreature } from '../src/creatures/lowPoly/CreatureArt';
import { ReefAsset } from '../validation/ReefAsset';

/**
 * How far each animal reached (m) before the overhaul, strokes included: [min, max] in x, y, z.
 * Routes, passages and resting places were laid out around these, so new anatomy stays inside.
 */
const REACH = {
  reefShark: [
    [-1.492, -0.356, -0.819],
    [1.408, 0.577, 0.819],
  ],
  whitetipShark: [
    [-1.507, -0.359, -0.827],
    [1.393, 0.525, 0.827],
  ],
  hammerhead: [
    [-1.617, -0.344, -0.779],
    [1.434, 0.859, 0.779],
  ],
  scallopedHammerhead: [
    [-1.6, -0.327, -0.735],
    [1.45, 0.645, 0.735],
  ],
  leopardShark: [
    [-0.857, -0.168, -0.375],
    [0.793, 0.243, 0.375],
  ],
  nurseShark: [
    [-1.398, -0.286, -0.642],
    [1.252, 0.345, 0.642],
  ],
  whaleShark: [
    [-1.617, -0.413, -0.961],
    [1.434, 0.586, 0.961],
  ],
  // Its earlier model hung its dorsal under its belly; upright, it reaches higher and less deep.
  greatWhite: [
    [-1.525, -0.647, -0.75],
    [1.525, 0.725, 0.75],
  ],
  eagleRay: [
    [-2.824, -0.705, -1.908],
    [1.526, 0.705, 1.908],
  ],
  batRay: [
    [-2.553, -0.684, -1.85],
    [1.036, 0.684, 1.85],
  ],
  mantaRay: [
    [-2.016, -0.887, -2.4],
    [1.732, 0.887, 2.4],
  ],
  humpbackWhale: [
    [-1.591, -0.535, -1.023],
    [1.459, 0.367, 1.023],
  ],
  minkeWhale: [
    [-1.525, -0.609, -0.671],
    [1.525, 0.609, 0.671],
  ],
  killerWhale: [
    [-1.598, -0.441, -0.584],
    [1.452, 0.909, 0.584],
  ],
  harbourSeal: [
    [-0.893, -0.217, -0.368],
    [0.827, 0.165, 0.368],
  ],
  weddellSeal: [
    [-1.454, -0.355, -0.6],
    [1.346, 0.31, 0.6],
  ],
  weddellSealPup: [
    [-0.753, -0.198, -0.311],
    [0.697, 0.167, 0.311],
  ],
  leopardSeal: [
    [-1.61, -0.393, -0.664],
    [1.49, 0.268, 0.664],
  ],
  seaLion: [
    [-1.058, -0.604, -0.654],
    [1.192, 0.225, 0.654],
  ],
  emperorPenguin: [
    [-0.65, -0.14, -0.413],
    [0.63, 0.338, 0.413],
  ],
  adeliePenguin: [
    [-0.422, -0.138, -0.183],
    [0.358, 0.076, 0.183],
  ],
  seaTurtle: [
    [-0.918, -0.308, -0.991],
    [1.232, 0.314, 0.991],
  ],
  sunfish: [
    [-0.536, -0.925, -0.563],
    [0.611, 0.925, 0.563],
  ],
  seaOtter: [
    [-0.673, -0.169, -0.11],
    [0.627, 0.175, 0.11],
  ],
  polarBear: [
    [-1.258, -0.688, -0.351],
    [1.392, 0.313, 0.351],
  ],
  bottlenoseDolphin: [
    [-1.285, -0.307, -0.399],
    [1.215, 0.502, 0.399],
  ],
  westernGull: [
    [-0.334, -0.365, -0.74],
    [0.346, 0.401, 0.74],
  ],
} as const;
const IDS = Object.keys(REACH) as (keyof typeof REACH)[];

function read(id: keyof typeof REACH) {
  const a = new ReefAsset(`public/${ASSET_REGISTRY[id].path}`);
  return { ...a.primitive('Body'), morphs: a.morphPositions('Body') };
}

describe('large creatures with their own body plans', () => {
  it.each(IDS)('%s stays within the reach its routes were made for', (id) => {
    const { positions: p, morphs } = read(id);
    const [low, high] = REACH[id];
    for (const pose of [undefined, ...morphs])
      for (let i = 0; i < p.length; i++) {
        const v = p[i] + (pose ? pose[i] : 0);
        expect(v).toBeGreaterThan(low[i % 3] - 0.01);
        expect(v).toBeLessThan(high[i % 3] + 0.01);
      }
  });

  it.each(IDS)(
    '%s has a large animal’s detail and is even on both sides',
    (id) => {
      const { positions: p, indices } = read(id);
      // The art direction's range for large creatures.
      expect(indices.length / 3).toBeGreaterThanOrEqual(600);
      expect(indices.length / 3).toBeLessThanOrEqual(2500);
      let low = 0,
        high = 0;
      for (let i = 2; i < p.length; i += 3) {
        low = Math.min(low, p[i]);
        high = Math.max(high, p[i]);
      }
      expect(high + low).toBeCloseTo(0, 2);
    },
  );

  it.each(
    IDS.filter(
      (id) =>
        !/Ray|[Ss]eal|seaLion|Penguin|Turtle|sunfish|Otter|Bear|Gull/.test(id),
    ),
  )('%s carries its dorsal fin above its back', (id) => {
    const { positions: p } = read(id);
    let top = 0,
      under = 0;
    // On the midline ahead of the tail, where only the back, the belly and those fins are. The
    // humpback's is a low hump behind a deep chest, so it is judged where it stands.
    const [back, front, rise] =
      id === 'humpbackWhale' ? [-0.55, -0.3, 1.1] : [-0.55, 0.5, 1.5];
    for (let i = 0; i < p.length; i += 3)
      if (Math.abs(p[i + 2]) < 0.01 && p[i] > back && p[i] < front) {
        top = Math.max(top, p[i + 1]);
        under = Math.min(under, p[i + 1]);
      }
    expect(top).toBeGreaterThan(-under * rise);
  });

  it('keeps the designed mesh at a distance, so markings are never torn', () => {
    const geometry = new THREE.BoxGeometry(2, 1, 1, 4, 4, 4);
    geometry.setAttribute('color', geometry.attributes.position.clone());
    geometry.morphAttributes.position = [geometry.attributes.position.clone()];
    geometry.morphTargetsRelative = true;
    const root = new THREE.Group();
    for (const name of ['Body', 'Body_LOD1']) {
      const mesh = new THREE.Mesh(geometry);
      mesh.name = name;
      root.add(mesh);
    }
    finishLargeCreature(root, 'whaleShark');
    expect((root.getObjectByName('Body_LOD1') as THREE.Mesh).geometry).toBe(
      geometry,
    );
  });
});
