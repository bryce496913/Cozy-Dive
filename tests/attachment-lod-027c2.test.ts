import * as THREE from 'three';
import { expect, it } from 'vitest';
import { ReefAsset } from '../validation/ReefAsset';
import {
  nodeColonies,
  planCoralSection,
  type CoralFieldInput,
  type FieldKind,
} from '../src/environment/shared/CoralColonies';
import {
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
} from '../src/environment/shared/SurfaceAttachment';
/** A coral field's node as the loader gives it: its colonies stored in its own data. */
function field(a: ReefAsset, name: string): THREE.Object3D {
  const node = new THREE.Object3D();
  node.name = name;
  node.userData = { ...a.node(name).extras };
  return node;
}
// Pass 027C.2 G: every accepted aquarium colony's root stays in contact with the far-tier rock.
it('G: accepted colony roots hold contact against the LOD1 and LOD2 rocks', () => {
  const a = new ReefAsset('public/assets/models/reef/reef-habitat.glb'),
    doc = (a as unknown as { doc: { nodes: { name: string }[] } }).doc;
  const mesh = (name: string) => {
    const p = a.primitive(name),
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.positions, 3));
    g.setIndex(new THREE.BufferAttribute(p.indices, 1));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  };
  const rocks = (suffix: string) =>
    doc.nodes
      .filter((n) =>
        new RegExp(`^Habitat_Rock_[A-Za-z]+${suffix}$`).test(n.name),
      )
      .map((n) => ({
        mesh: mesh(n.name),
        kind: 'reef' as const,
        id: n.name.replace(/_LOD\d$/, ''),
      }));
  const fields: CoralFieldInput[] = doc.nodes
    .filter((n) => /^Habitat_(Branching|Massive|Soft)_[A-Za-z]+$/.test(n.name))
    .map((n, k) => ({
      name: n.name,
      kind: /^Habitat_(Branching|Massive|Soft)/.exec(n.name)![1] as FieldKind,
      colonies: nodeColonies(field(a, n.name)),
      seed: 6100 + k * 131,
    }));
  const plans = planCoralSection(fields, {
    query: new SurfaceQuery(rocks('')),
    index: new OccupancyIndex(),
    report: new PlacementReport(),
  });
  const out: string[] = [];
  for (const suffix of ['_LOD1', '_LOD2']) {
    const far = new SurfaceQuery(rocks(suffix));
    const gaps: number[] = [];
    for (const list of plans.values())
      for (const p of list) {
        if (!p.record) continue;
        const r = p.record,
          axis = new THREE.Vector3(0, 1, 0).applyQuaternion(r.quaternion);
        const hit = far.cast(
          r.contact.clone().addScaledVector(axis, 0.3),
          axis.clone().negate(),
          0.6,
        );
        gaps.push(hit ? hit.point.clone().sub(r.contact).dot(axis) : NaN);
      }
    const ok = gaps.filter((g) => Number.isFinite(g));
    ok.sort((x, y) => Math.abs(x) - Math.abs(y));
    const q = (f: number) =>
      Math.abs(ok[Math.floor(f * (ok.length - 1))]).toFixed(3);
    expect(gaps.length).toBeGreaterThan(100);
    expect(gaps.length - ok.length).toBe(0);
    expect(Number(q(0.9))).toBeLessThan(0.02);
    expect(Number(q(1))).toBeLessThan(0.06);
    out.push(
      `${suffix}: n ${gaps.length} missing ${gaps.length - ok.length} median ${q(0.5)} p90 ${q(0.9)} p99 ${q(0.99)} max ${q(1)} over3cm ${ok.filter((g) => Math.abs(g) > 0.03).length}`,
    );
  }
  expect(out).toHaveLength(2);
}, 300000);
