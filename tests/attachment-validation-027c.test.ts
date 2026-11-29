import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ReefAsset } from '../validation/ReefAsset';
import {
  fieldColonies,
  libraryField,
  planCoralSection,
  type CoralFieldInput,
  type FieldKind,
} from '../src/environment/shared/CoralColonies';
import {
  ATTACHMENT_PROFILES,
  MAX_CANDIDATES,
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
  allowedDistance,
  occupantOf,
} from '../src/environment/shared/SurfaceAttachment';

/**
 * Pass 027C: the tank's composed sections attached on the real shipped formations (decoded from
 * the GLBs exactly as the game draws them: their raw node geometry, in metres).
 */
const SECTIONS = [
  [
    'reef-habitat.glb',
    /^Habitat_Rock_[A-Za-z]+$/,
    /^Habitat_(Branching|Massive|Soft)_[A-Za-z]+$/,
  ],
  [
    'reef-benchmark.glb',
    /^Reef_(Ridge|Bommie)$/,
    /^Reef_(Branching|Massive|Soft)$/,
  ],
] as const;

function section(file: string, rockRe: RegExp, fieldRe: RegExp) {
  const a = new ReefAsset(`public/assets/models/reef/${file}`),
    doc = (
      a as unknown as { doc: { nodes: { name: string; mesh?: number }[] } }
    ).doc,
    mesh = (name: string) => {
      const p = a.primitive(name),
        g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p.positions, 3));
      g.setIndex(new THREE.BufferAttribute(p.indices, 1));
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
    };
  const supports = doc.nodes
    .filter((n) => rockRe.test(n.name))
    .map((n) => ({ mesh: mesh(n.name), kind: 'reef' as const, id: n.name }));
  const fields: CoralFieldInput[] = doc.nodes
    .filter((n) => fieldRe.test(n.name) && n.mesh !== undefined)
    .map((n, k) => ({
      name: n.name,
      kind: fieldRe.exec(n.name)![1] as FieldKind,
      colonies: fieldColonies(mesh(n.name).geometry),
      seed: 6100 + k * 131,
    }));
  return { supports, fields };
}

describe.each(SECTIONS)(
  'Pass 027C attachment on %s',
  (file, rockRe, fieldRe) => {
    const { supports, fields } = section(file, rockRe, fieldRe);
    const plan = () => {
      const query = new SurfaceQuery(supports),
        index = new OccupancyIndex(),
        report = new PlacementReport();
      return {
        plans: planCoralSection(fields, { query, index, report }),
        query,
        index,
        report,
      };
    };
    const { plans, query, report } = plan();
    const all = [...plans.values()].flat();

    it('roots every accepted colony on the visible rock, supported, neither floating nor buried', () => {
      const accepted = all.filter((p) => !p.skipped);
      for (const p of accepted) {
        const r = p.record!,
          profile = ATTACHMENT_PROFILES[p.family];
        // The contact is on the rock surface itself: a ray down onto it lands within 1 mm.
        const hit = query.below(
          r.contact.x,
          r.contact.z,
          r.contact.y + 0.05,
          0.2,
        )!;
        expect(hit, r.id).toBeDefined();
        expect(Math.abs(hit.point.y - r.contact.y), r.id).toBeLessThan(1e-3);
        expect(r.support01, r.id).toBeGreaterThanOrEqual(profile.minSupport);
        // The root is seated by exactly the family's controlled embed (a few percent of the
        // colony's height): no gap under it, never a deep burial.
        expect(r.position.distanceTo(r.contact), r.id).toBeCloseTo(r.depth, 6);
        expect(r.depth / r.height, r.id).toBeCloseTo(profile.embed, 6);
        expect(r.depth, r.id).toBeLessThan(0.08);
        expect(r.gap, r.id).toBeLessThanOrEqual(
          Math.max(0.01, profile.tolerance * r.height * 4),
        );
      }
    });

    it('keeps hard colonies from merging (shared occupancy, pairwise)', () => {
      const accepted = all.filter(
          (p) =>
            !p.skipped && ATTACHMENT_PROFILES[p.family].occupancy === 'hard',
        ),
        up = new THREE.Vector3(0, 1, 0);
      const occ = accepted.map((p) =>
        occupantOf(
          p.record!.id,
          ATTACHMENT_PROFILES[p.family],
          p.position,
          up.clone().applyQuaternion(p.quaternion),
          { span: 0, height: 0 },
        ),
      );
      // Re-derive each colony's size from the report's own index instead: no two accepted hard
      // occupants closer than the policy allows.
      const index = plan().index;
      let checked = 0;
      for (let i = 0; i < accepted.length; i++) {
        const a = index.get(accepted[i].record!.id)!;
        for (let j = i + 1; j < accepted.length; j++) {
          const b = index.get(accepted[j].record!.id)!;
          if (a.y1 < b.y0 || b.y1 < a.y0) continue;
          checked++;
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(
            allowedDistance(a, b) - 1e-9,
          );
        }
      }
      expect(occ.length).toBe(accepted.length);
      expect(checked).toBeGreaterThan(0);
    });

    it('places most colonies, reports every skip with a reason, and stays bounded', () => {
      expect(report.accepted / report.evaluated).toBeGreaterThan(0.78);
      const reasons = Object.values(report.reasons).reduce((a, b) => a + b, 0);
      expect(reasons).toBe(report.skipped);
      // Two sizes per colony at most, each a bounded candidate ring.
      expect(report.retries).toBeLessThanOrEqual(
        all.length * 2 * MAX_CANDIDATES,
      );
    });

    it('is deterministic and shares one placement between near and far tiers', () => {
      const again = [...plan().plans.values()].flat();
      expect(again.map((p) => [p.skipped, p.position.toArray()])).toEqual(
        all.map((p) => [p.skipped, p.position.toArray()]),
      );
      const field = fields[0],
        fieldPlans = plans.get(field.name)!;
      if (fieldPlans.every((p) => p.skipped)) return;
      const near = libraryField(
          field.colonies,
          field.kind,
          field.seed,
          1,
          1,
          fieldPlans,
        ),
        far = libraryField(
          field.colonies,
          field.kind,
          field.seed,
          0,
          1,
          fieldPlans,
        );
      near.computeBoundingBox();
      far.computeBoundingBox();
      // Same colonies in the same places: the tiers' bounds agree within 8 cm.
      expect(
        near.boundingBox!.min.distanceTo(far.boundingBox!.min),
      ).toBeLessThan(0.08);
      expect(
        near.boundingBox!.max.distanceTo(far.boundingBox!.max),
      ).toBeLessThan(0.08);
    });
  },
);
