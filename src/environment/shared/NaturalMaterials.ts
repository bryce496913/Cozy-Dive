import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRockGeometry } from '../RockGeometry';
import { rockMaterial } from './RockSurface';

/**
 * Pass 024c: the shared natural material families. Every natural surface is flat-shaded vertex
 * colour (the geometry carries tonal blocks); a family is the tint and roughness laid over it.
 * No photographic maps, no strong per-face colour noise: lighting reveals the facets.
 */
export const NATURAL_FAMILIES = {
  /** Warm sandstone-like tank and reef-top rock. */
  sandstone: { tint: 0xf0f4f6, roughness: 0.92 },
  /** Muted grey stone of the outer reef and its backdrops. */
  greyStone: { tint: 0xe4e6dc, roughness: 0.92 },
  /** Dark volcanic-like boulders (kelp forest, sea cave). */
  volcanic: { tint: 0xffffff, roughness: 0.94 },
  /** Reef foundations and distant backdrop reef. */
  reefFoundation: { tint: 0xd6dcd9, roughness: 0.92 },
  /** Pale glacial dropstones under the ice. */
  glacialStone: { tint: 0xdfe6ea, roughness: 0.9 },
  sand: { tint: 0xb8aa8a, roughness: 1 },
  sediment: { tint: 0xffffff, roughness: 1 },
  ice: { tint: 0xffffff, roughness: 0.55 },
} as const;
export type NaturalFamily = keyof typeof NATURAL_FAMILIES;

/**
 * Pass 028: shells and coral rubble on the sand, flat-shaded in clean pale tones (they wore the
 * Pass 015 photographic coral maps). Caller-owned.
 */
export function debrisMaterial(
  kind: 'shell' | 'rubble',
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: kind === 'shell' ? 0xeadfca : 0xd6c3ad,
    roughness: 0.85,
    metalness: 0,
    flatShading: true,
  });
  m.name = `Pass028_${kind}`;
  return m;
}

/** A flat-shaded natural material of a family. Caller-owned. */
export function naturalMaterial(
  family: NaturalFamily,
): THREE.MeshStandardMaterial {
  const spec = NATURAL_FAMILIES[family],
    m = rockMaterial(spec.tint);
  m.roughness = spec.roughness;
  m.name = `Pass024_${family}`;
  return m;
}

/**
 * A natural rock grouping: one main mass and two or three smaller supporting stones of compatible
 * families, resting against its foot at varied scales and turns, with deliberate gaps between
 * them. Every stone is embedded slightly below y 0 (seated, never floating). Deterministic for a
 * seed; returns merged, flat-faceted geometry. Caller-owned.
 */
export function rockCluster(seed: number, size = 1): THREE.BufferGeometry {
  let state = seed >>> 0;
  const random = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const main = [0, 1, 2, 5][Math.floor(random() * 4)],
    parts: THREE.BufferGeometry[] = [],
    place = (
      family: number,
      scale: THREE.Vector3,
      x: number,
      z: number,
      turn: number,
    ) => {
      const g = createRockGeometry(seed * 31 + parts.length * 97, family, 2);
      g.scale(scale.x, scale.y, scale.z);
      g.rotateY(turn);
      g.computeBoundingBox();
      // Seat it: a tenth of its height below the sand.
      const b = g.boundingBox!;
      g.translate(x, -b.min.y - 0.1 * (b.max.y - b.min.y), z);
      g.deleteAttribute('uv');
      parts.push(g);
    };
  place(
    main,
    new THREE.Vector3(size, size * (0.75 + random() * 0.35), size * 0.85),
    0,
    0,
    random() * Math.PI * 2,
  );
  const supports = 2 + Math.floor(random() * 2),
    start = random() * Math.PI * 2;
  for (let i = 0; i < supports; i++) {
    const angle = start + (i * Math.PI * 2) / supports + random() * 0.6,
      s = size * (0.3 + random() * 0.25),
      // Against the main mass's foot, leaving a little negative space.
      reach = size * 0.95 + s * 0.6;
    place(
      [4, 6, 3][i % 3],
      new THREE.Vector3(s, s * (0.6 + random() * 0.3), s * 0.9),
      Math.cos(angle) * reach,
      Math.sin(angle) * reach,
      random() * Math.PI * 2,
    );
  }
  const merged = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  merged.name = 'Rock cluster';
  return merged;
}
