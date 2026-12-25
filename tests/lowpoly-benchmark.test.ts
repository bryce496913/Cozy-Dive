import { describe, expect, it } from 'vitest';
import { ASSET_REGISTRY } from '../src/assets/AssetRegistry';
import { BLENDER_LARGE_CREATURES } from '../src/creatures/lowPoly/blenderAuthored';
import {
  LARGE_CREATURE_IDS,
  largeCreatureDesign,
} from '../src/creatures/lowPoly/designs';
import { ReefAsset } from '../validation/ReefAsset';

/**
 * The official faceted low-poly style's first Blender-authored creatures (humpback whale, emperor
 * penguin, harbour seal, blacktip reef shark): the runtime contract the generated builders defined,
 * the style's facet and colour-blocking rules, and each animal's own propulsion.
 */
const CASES = [
  ['humpbackWhale', 'Humpback_Root', 'vertical'],
  ['minkeWhale', 'Minke_Root', 'vertical'],
  ['emperorPenguin', 'EmperorPenguin_Root', 'flippers'],
  ['harbourSeal', 'Seal_Root', 'lateral'],
  ['reefShark', 'Shark_Root', 'lateral'],
  // Pass B3
  ['weddellSeal', 'WeddellSeal_Root', 'lateral'],
  ['weddellSealPup', 'WeddellSealPup_Root', 'lateral'],
  ['adeliePenguin', 'AdeliePenguin_Root', 'flippers'],
  ['polarBear', 'PolarBear_Root', 'paddle'],
  ['eagleRay', 'Ray_Root', 'wings'],
  ['mantaRay', 'Manta_Root', 'wings'],
  ['batRay', 'BatRay_Root', 'wings'],
  // Pass B4
  ['whitetipShark', 'Whitetip_Root', 'lateral'],
  ['greatWhite', 'GreatWhite_Root', 'lateral'],
  ['leopardShark', 'LeopardShark_Root', 'lateral'],
  ['nurseShark', 'NurseShark_Root', 'lateral'],
  ['hammerhead', 'Hammerhead_Root', 'lateral'],
  ['scallopedHammerhead', 'ScallopedHammerhead_Root', 'lateral'],
  ['whaleShark', 'WhaleShark_Root', 'lateral'],
  // Pass B5
  ['seaTurtle', 'Turtle_Root', 'flippers'],
  ['sunfish', 'Sunfish_Root', 'tall'],
  ['seaLion', 'SeaLion_Root', 'flippers'],
  ['leopardSeal', 'LeopardSeal_Root', 'lateral'],
  ['killerWhale', 'Orca_Root', 'vertical'],
  // Octopus and otter remake
  ['seaOtter', 'Otter_Root', 'vertical'],
] as const;

describe('Blender faceted low-poly benchmark creatures', () => {
  it('replaces exactly these generated builders (the rest keep theirs until their pass)', () => {
    expect([...BLENDER_LARGE_CREATURES].sort()).toEqual(
      CASES.map((c) => c[0]).sort(),
    );
    for (const id of BLENDER_LARGE_CREATURES)
      expect(LARGE_CREATURE_IDS).toContain(id);
  });

  it.each(CASES)(
    '%s keeps the contract: root, one Body mesh at every distance, rest pose',
    (id, root) => {
      const a = new ReefAsset(`public/${ASSET_REGISTRY[id].path}`);
      expect(a.has(root)).toBe(true);
      const body = a.node('Body').mesh,
        lod = a.node('Body_LOD1').mesh;
      expect(lod).toBe(body);
      const mesh = a.doc.meshes[body!] as (typeof a.doc.meshes)[number] & {
        weights?: number[];
      };
      expect(mesh.primitives).toHaveLength(1);
      expect((mesh.weights ?? [0, 0]).every((w) => w === 0)).toBe(true);
      expect(a.morphPositions('Body')).toHaveLength(2);
    },
  );

  it.each(CASES)(
    '%s is to scale, head towards +X, faceted and colour-blocked',
    (id, _root, kind) => {
      const a = new ReefAsset(`public/${ASSET_REGISTRY[id].path}`),
        p = a.primitive('Body'),
        lo = [Infinity, Infinity, Infinity],
        hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.positions.length; i++) {
        lo[i % 3] = Math.min(lo[i % 3], p.positions[i]);
        hi[i % 3] = Math.max(hi[i % 3], p.positions[i]);
      }
      const size = hi.map((v, k) => v - lo[k]);
      // The longest dimension equals the design's target size: the body along X, or for a ray
      // its wingspan (Z) or whip tail (X), never its height.
      expect(Math.max(...size)).toBeCloseTo(largeCreatureDesign(id).target, 2);
      if (kind === 'wings') expect(size[1]).toBeLessThan(0.2 * size[2]);
      // The sunfish is a tall disc: its fins make it taller than it is long.
      else if (kind === 'tall') expect(size[1]).toBeGreaterThan(size[0]);
      else expect(size[0]).toBeGreaterThanOrEqual(Math.max(size[1], size[2]));
      const triangles = p.indices.length / 3;
      // A designed low-poly mesh: enough faces for the silhouette, far from the dense assets.
      expect(triangles).toBeGreaterThan(kind === 'wings' ? 120 : 200);
      expect(triangles).toBeLessThan(2500);
      // Flat shading: every face has its own corners (no smoothing across facets).
      expect(p.positions.length / 3).toBeGreaterThanOrEqual(triangles * 1.5);
      // Clean colour blocking: a small palette of solid region colours, not noise.
      const colours = new Set<string>(),
        stride = p.colors!.length / (p.positions.length / 3);
      for (let i = 0; i < p.colors!.length; i += stride)
        colours.add(
          [0, 1, 2].map((k) => p.colors![i + k].toFixed(3)).join(','),
        );
      expect(colours.size).toBeGreaterThanOrEqual(3);
      expect(colours.size).toBeLessThanOrEqual(12);
      // Flat colour blocks only: no image maps at all.
      expect((a.doc as { images?: unknown[] }).images ?? []).toHaveLength(0);
    },
  );

  it.each(CASES)('%s strokes with its own propulsion', (id, _root, kind) => {
    const a = new ReefAsset(`public/${ASSET_REGISTRY[id].path}`),
      [left] = a.morphPositions('Body');
    let x = 0,
      y = 0,
      z = 0;
    for (let i = 0; i < left.length; i += 3) {
      x += Math.abs(left[i]);
      y += Math.abs(left[i + 1]);
      z += Math.abs(left[i + 2]);
    }
    // Whales beat their flukes up and down; penguins row with flippers (up/down); the shark and
    // the seal sweep side to side.
    // A bear paddles fore and aft; rays beat their wings up and down.
    // The sunfish sculls its tall dorsal and anal fins side to side.
    if (kind === 'lateral' || kind === 'tall') expect(z).toBeGreaterThan(5 * y);
    else if (kind === 'paddle') expect(x).toBeGreaterThan(y + z);
    else expect(y).toBeGreaterThan(z);
    expect(x + y + z).toBeGreaterThan(0);
  });
});
