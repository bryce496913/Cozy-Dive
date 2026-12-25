import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ReefAsset } from '../validation/ReefAsset';
import {
  nodeColonies,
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
  NARROW_OVERLAP,
} from '../src/environment/shared/SurfaceAttachment';
import { sphereOverlap } from '../src/environment/shared/AttachmentShape';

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

/** A coral field's node as the loader gives it: its colonies stored in its own data. */
function field(a: ReefAsset, name: string): THREE.Object3D {
  const node = new THREE.Object3D();
  node.name = name;
  node.userData = { ...a.node(name).extras };
  return node;
}
function section(file: string, rockRe: RegExp, fieldRe: RegExp) {
  const a = new ReefAsset(`public/assets/models/reef/${file}`),
    doc = (a as unknown as { doc: { nodes: { name: string }[] } }).doc,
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
    .filter((n) => fieldRe.test(n.name))
    .map((n, k) => ({
      name: n.name,
      kind: fieldRe.exec(n.name)![1] as FieldKind,
      colonies: nodeColonies(field(a, n.name)),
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
        // Pass 027C.2: the colony's real base, through its final transform, is supported (its
        // footprint samples on the surface or within the permitted seat), and no more of its body
        // than the family allows meets the rock.
        expect(r.footprint, r.id).toBeDefined();
        expect(r.footprint!.fraction, r.id).toBeGreaterThanOrEqual(
          profile.minSupport,
        );
        expect(r.penetration, r.id).toBeLessThanOrEqual(profile.maxPenetration);
      }
    });

    it('keeps hard colonies from merging (shared occupancy, pairwise)', () => {
      // Pass 027C.2: pairs inside the broad-phase distance are allowed only when their real
      // shapes (sphere proxies at their final transforms) do not substantially overlap.
      const { index } = plan(),
        hard = [...index.all()].filter((o) => o.occupancy === 'hard');
      let close = 0;
      for (let i = 0; i < hard.length; i++)
        for (let j = i + 1; j < hard.length; j++) {
          const a = hard[i],
            b = hard[j];
          if (a.y1 < b.y0 || b.y1 < a.y0) continue;
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          expect(d, `${a.id} / ${b.id}`).toBeGreaterThanOrEqual(
            0.9 * (a.root + b.root) - 1e-9,
          );
          if (d >= allowedDistance(a, b)) continue;
          close++;
          expect(a.spheres && b.spheres, `${a.id} / ${b.id}`).toBeTruthy();
          expect(sphereOverlap(a.spheres!, b.spheres!)).toBeLessThanOrEqual(
            NARROW_OVERLAP['hard/hard'],
          );
          expect(sphereOverlap(b.spheres!, a.spheres!)).toBeLessThanOrEqual(
            NARROW_OVERLAP['hard/hard'],
          );
        }
      expect(hard.length).toBeGreaterThan(5);
      expect(close).toBeGreaterThanOrEqual(0);
    });

    it('places most colonies, reports every skip with a reason, and stays bounded', () => {
      // Playtest (16faac9): growth now needs the support's outward face, so spots on culled
      // undersides (where coral floated) are refused: about 77% (was over 78%).
      expect(report.accepted / report.evaluated).toBeGreaterThan(0.75);
      const reasons = Object.values(report.reasons).reduce((a, b) => a + b, 0);
      expect(reasons).toBe(report.skipped);
      // Two sizes per colony at most, each a bounded candidate ring.
      expect(report.retries).toBeLessThanOrEqual(
        all.length * 3 * MAX_CANDIDATES,
      );
      // Pass 027C.2: one logical outcome per colony, however many candidates it tried.
      expect(report.evaluated).toBe(all.length);
      expect(report.accepted + report.skipped).toBe(report.evaluated);
      expect(report.candidates).toBeGreaterThanOrEqual(report.evaluated);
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
