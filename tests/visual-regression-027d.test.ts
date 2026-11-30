import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ReefAsset } from '../validation/ReefAsset';
import { visibleBounds } from '../src/collection/AlbumPreviews';
import { CORAL_MESHES } from '../src/environment/shared/coralMeshes';
import { coralMaterial } from '../src/environment/shared/CoralLibrary';
import type { CompactMesh } from '../src/environment/shared/compactMesh';
import { ROCK_MESHES } from '../src/environment/shared/rockMeshes';

/**
 * Pass 027D: regression tests for the confirmed visual-integration defects (see
 * docs/low-poly/PASS_027D_VISUAL_REGRESSION_CLEANUP.md). They read the shipped geometry itself.
 */

/** Edges of a triangle list keyed by their (unordered) vertex pair, with each use's direction. */
function edgeUses(f: readonly number[]): Map<string, [number, boolean][]> {
  const edges = new Map<string, [number, boolean][]>();
  for (let t = 0; t < f.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = f[t + k],
        b = f[t + ((k + 1) % 3)],
        key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key)!.push([t / 3, a < b]);
    }
  return edges;
}

/**
 * Winding consistency per connected surface: across every manifold edge the two faces must
 * traverse it in opposite directions. Returns the faces wound against their neighbours, in
 * surfaces that are orientable (no edge shared by more than two faces).
 */
function windingConflicts(m: CompactMesh): number {
  const f = m.f,
    edges = edgeUses(f),
    faceEdges: string[][] = [];
  for (let t = 0; t < f.length; t += 3) {
    const keys: string[] = [];
    for (let k = 0; k < 3; k++) {
      const a = f[t + k],
        b = f[t + ((k + 1) % 3)];
      keys.push(a < b ? `${a},${b}` : `${b},${a}`);
    }
    faceEdges.push(keys);
  }
  const seen = new Uint8Array(faceEdges.length);
  let conflicts = 0;
  for (let s = 0; s < faceEdges.length; s++) {
    if (seen[s]) continue;
    const comp = [s],
      stack = [s];
    seen[s] = 1;
    let manifold = true,
      bad = 0;
    while (stack.length) {
      const t = stack.pop()!;
      for (const key of faceEdges[t]) {
        const uses = edges.get(key)!;
        if (uses.length > 2) manifold = false;
        if (uses.length !== 2) continue;
        if (uses[0][1] === uses[1][1]) bad++;
        const o = uses[0][0] === t ? uses[1][0] : uses[0][0];
        if (!seen[o]) {
          seen[o] = 1;
          comp.push(o);
          stack.push(o);
        }
      }
    }
    if (manifold) conflicts += bad / 2;
  }
  return conflicts;
}

/** Signed volume (m³) of a closed compact mesh (millimetre positions). */
function signedVolume(m: CompactMesh): number {
  let vol = 0;
  const v = m.v,
    f = m.f;
  for (let t = 0; t < f.length; t += 3) {
    const [a, b, c] = [f[t] * 3, f[t + 1] * 3, f[t + 2] * 3];
    vol +=
      (v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) -
        v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) +
        v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c])) /
      6;
  }
  return vol / 1e9;
}

const boundaryEdges = (m: CompactMesh) =>
  [...edgeUses(m.f).values()].filter((u) => u.length === 1).length;

describe('C. coral topology', () => {
  it('every orientable coral surface winds consistently (smooth normals do not cancel)', () => {
    for (const [name, mesh] of Object.entries(CORAL_MESHES))
      expect(windingConflicts(mesh), name).toBe(0);
  });

  it('solid massive and brain colonies are closed and wind outwards', () => {
    for (const [name, mesh] of Object.entries(CORAL_MESHES)) {
      if (!/^(massive|brain)_/.test(name)) continue;
      expect(boundaryEdges(mesh), name).toBe(0);
      expect(signedVolume(mesh), name).toBeGreaterThan(0);
    }
  });

  it('the sea cave sun-coral cups are closed solids wound outwards (single-sided)', () => {
    const cups = CORAL_MESHES.sunCoralCups;
    expect(boundaryEdges(cups)).toBe(0);
    expect(signedVolume(cups)).toBeGreaterThan(0);
  });

  it('keeps the intentional openings: tube sponges and plates stay open', () => {
    for (const [name, mesh] of Object.entries(CORAL_MESHES))
      if (/^(sponge|plate)_/.test(name))
        expect(boundaryEdges(mesh), name).toBeGreaterThan(0);
  });

  it('coral still draws both faces (thin plates, fans and open tubes)', () => {
    const m = coralMaterial();
    expect(m.side).toBe(THREE.DoubleSide);
    expect(m.transparent).toBe(false);
    expect(m.depthWrite).toBe(true);
    m.dispose();
  });
});

describe('B. rock geometry', () => {
  it('the shared rock library is closed, consistently wound and free of degenerate faces', () => {
    for (const [name, mesh] of Object.entries(ROCK_MESHES)) {
      expect(windingConflicts(mesh), name).toBe(0);
      if (!/^(arch|wall)_/.test(name)) {
        expect(boundaryEdges(mesh), name).toBe(0);
        expect(signedVolume(mesh), name).toBeGreaterThan(0);
      }
    }
  });

  /** Share of manifold edges whose faces fold back on each other (dihedral beyond 160°). */
  function foldedShare(a: ReefAsset, name: string): number {
    const { positions: p, indices: f } = a.primitive(name),
      ids = new Map<string, number>(),
      weld = new Int32Array(p.length / 3);
    for (let i = 0; i < weld.length; i++) {
      const key = `${p[i * 3].toFixed(4)},${p[i * 3 + 1].toFixed(4)},${p[i * 3 + 2].toFixed(4)}`;
      if (!ids.has(key)) ids.set(key, ids.size);
      weld[i] = ids.get(key)!;
    }
    const normals: THREE.Vector3[] = [],
      edges = new Map<string, number[]>(),
      A = new THREE.Vector3(),
      B = new THREE.Vector3(),
      C = new THREE.Vector3();
    for (let t = 0; t < f.length; t += 3) {
      A.fromArray(p, f[t] * 3);
      B.fromArray(p, f[t + 1] * 3);
      C.fromArray(p, f[t + 2] * 3);
      normals.push(B.clone().sub(A).cross(C.clone().sub(A)).normalize());
      for (let k = 0; k < 3; k++) {
        const x = weld[f[t + k]],
          y = weld[f[t + ((k + 1) % 3)]],
          key = x < y ? `${x},${y}` : `${y},${x}`;
        if (!edges.has(key)) edges.set(key, []);
        edges.get(key)!.push(t / 3);
      }
    }
    let manifold = 0,
      folded = 0;
    for (const ts of edges.values()) {
      if (ts.length !== 2) continue;
      manifold++;
      if (normals[ts[0]].dot(normals[ts[1]]) < Math.cos((160 * Math.PI) / 180))
        folded++;
    }
    return folded / manifold;
  }

  it('aquarium formations: no crumpled, folded surface (one known open defect, bounded)', () => {
    const a = new ReefAsset('public/assets/models/reef/reef-habitat.glb'),
      formations = [
        'EastChannel',
        'EastMassif',
        'EastOutcrops',
        'EastTerraces',
        'WestOutcrops',
        'WestTerraces',
      ];
    for (const f of formations)
      expect(foldedShare(a, `Habitat_Rock_${f}`), f).toBeLessThan(0.01);
    // D-04 (open, P2): the West Massif's west end, where three composed rocks interpenetrate,
    // folds 795 of its ~9,400 edges. It needs a local remesh in Blender (not available to this
    // pass); this bound keeps it from growing until that repair lands.
    expect(foldedShare(a, 'Habitat_Rock_WestMassif')).toBeLessThan(0.09);
  }, 120000);
});

describe('G. field guide framing', () => {
  it('frames a preview by what it draws: hidden parts do not shrink the creature', () => {
    const model = new THREE.Group(),
      body = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.3)),
      hidden = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20)),
      lod = new THREE.Group();
    hidden.position.set(30, 0, 0);
    lod.visible = false;
    lod.add(hidden);
    model.add(body, lod);
    const box = visibleBounds(model),
      size = box.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(1, 5);
    expect(size.y).toBeCloseTo(0.5, 5);
    expect(box.max.x).toBeCloseTo(0.5, 5);
  });
});
