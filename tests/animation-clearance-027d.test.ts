import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ReefAsset } from '../validation/ReefAsset';
import { authoredPlantGeometry } from '../src/environment/AuthoredReef';
import { plantFlowAt } from '../src/environment/PlantAnimation';
import { REEF_HABITAT } from '../src/environment/ReefHabitat';
import { OUTER_PLANT_MOTION } from '../src/environment/outer/OuterReef';
import { COLONY_SOFT_MOTION } from '../src/environment/shared/CoralColonies';
import {
  coralGeometry,
  coralMotion,
  coralPlacementShape,
} from '../src/environment/shared/CoralLibrary';
import {
  fittedPlant,
  plantKindForNode,
} from '../src/environment/shared/VegetationLibrary';
import {
  ATTACHMENT_PROFILES,
  OccupancyIndex,
  PlacementReport,
  SurfaceQuery,
  animationClearance,
  attach,
  bodyPenetration,
  type AttachmentProfile,
} from '../src/environment/shared/SurfaceAttachment';

/**
 * Pass 027D: dedicated animation-clearance regression (left open by Pass 027C.2). The attachment
 * system sweeps each flexible asset's upper body by its profile's motion envelope; these tests
 * check that (1) the envelope covers the deformation the plant shader really draws for every
 * shipped flexible geometry and sway, measured from the geometry's own motion attribute and a CPU
 * reference of the shader's flow, and (2) a placement whose root and resting body are valid, but
 * whose moving body would pass through rigid rock, is rejected for its motion.
 */

/** The largest current displacement the shader draws per unit flex (sampled over long times). */
function flowPeak(frequency: number): number {
  let peak = 0;
  for (let t = 0; t < 3000; t += 0.29)
    for (const [x, z] of [
      [0, 0],
      [3.1, -7.4],
      [-11.2, 5.3],
      [19.7, 12.9],
    ])
      for (const h of [0.6, 1])
        peak = Math.max(peak, plantFlowAt(t, h, 0.7, frequency, x, z));
  return peak;
}

/** Peak tip displacement over height, from a geometry's own `plantMotion` (flex = h² × sway). */
function bendRatio(geometry: THREE.BufferGeometry): number {
  const motion = geometry.getAttribute('plantMotion');
  geometry.computeBoundingBox();
  const b = geometry.boundingBox!,
    height = b.max.y - Math.min(0, b.min.y);
  let flex = 0;
  for (let i = 0; i < motion.count; i++) flex = Math.max(flex, motion.getX(i));
  return (flowPeak(motion.getW(0)) * flex) / height;
}

describe('A. the motion envelope covers the shipped deformation', () => {
  it('the shader flow peaks at a bounded, non-trivial displacement', () => {
    const peak = flowPeak(0.7);
    expect(peak).toBeGreaterThan(1.2);
    expect(peak).toBeLessThan(1.6);
  });

  it('soft corals and fans: aquarium colonies and the outer reef', () => {
    const cases: [string, THREE.BufferGeometry, AttachmentProfile][] = [];
    for (let seed = 0; seed < 6; seed++) {
      cases.push([
        `aquarium soft ${seed}`,
        coralMotion(
          coralGeometry({ family: 'soft', seed: 2260 + seed * 43 }),
          COLONY_SOFT_MOTION.sway,
          COLONY_SOFT_MOTION.frequency,
        ),
        ATTACHMENT_PROFILES.soft,
      ]);
      for (const family of ['soft', 'fan'] as const) {
        const m = OUTER_PLANT_MOTION[family]!;
        cases.push([
          `outer ${family} ${seed}`,
          coralMotion(
            coralGeometry({ family, seed: 2320 + seed * 47 }),
            m.sway,
            m.frequency,
          ),
          ATTACHMENT_PROFILES[family],
        ]);
      }
    }
    for (const [name, g, profile] of cases) {
      const ratio = bendRatio(g);
      expect(ratio, name).toBeGreaterThan(0.02);
      expect(ratio, name).toBeLessThanOrEqual(profile.motion);
    }
  });

  it('aquarium and outer reef plants, fitted to their real templates', () => {
    const habitat = new ReefAsset('public/assets/models/reef/reef-habitat.glb'),
      outer = new ReefAsset('public/assets/models/reef/reef-outer.glb'),
      node = (a: ReefAsset, name: string) => {
        const p = a.primitive(name),
          g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.positions, 3));
        g.setIndex(new THREE.BufferAttribute(p.indices, 1));
        return g;
      },
      profileFor = (kind: string) =>
        /grass|blade/i.test(kind)
          ? ATTACHMENT_PROFILES.seagrass
          : ATTACHMENT_PROFILES.algae,
      plants = REEF_HABITAT.plantMotion;
    for (const [plant, motion] of Object.entries(plants)) {
      const name = `Habitat_Plant_${plant}`,
        kind = plantKindForNode(name)!,
        g = authoredPlantGeometry(
          fittedPlant(kind, 3300, node(habitat, name)),
          motion,
        );
      expect(bendRatio(g), name).toBeLessThanOrEqual(profileFor(kind).motion);
    }
    for (const family of ['grass', 'blade'] as const) {
      const name = `OuterPlant_${family}`,
        g = authoredPlantGeometry(
          fittedPlant(plantKindForNode(name)!, 2400, node(outer, name)),
          OUTER_PLANT_MOTION[family]!,
        );
      expect(bendRatio(g), name).toBeLessThanOrEqual(
        ATTACHMENT_PROFILES.seagrass.motion,
      );
    }
  });
});

describe('B. moving geometry against rigid rock', () => {
  const basic = new THREE.MeshBasicMaterial(),
    slab = (w: number, h: number, d: number, x: number, y: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic);
      m.position.set(x, y, 0);
      m.updateMatrixWorld(true);
      return m;
    };

  it('rejects a soft coral whose root and resting body clear a rock its sway would cut', () => {
    const coral = coralPlacementShape('soft', 5, 1),
      shape = coral.shape,
      scale = coral.scale.clone(),
      height = (shape.max.y - shape.min.y) * scale.y,
      profile: AttachmentProfile = {
        ...ATTACHMENT_PROFILES.soft,
        surfaces: ['rock'],
      },
      base = new THREE.Matrix4().compose(
        new THREE.Vector3(0, -shape.min.y * scale.y, 0),
        new THREE.Quaternion(),
        scale,
      );
    // The resting upper body's reach either side (x): the colony grows in a narrow crevice.
    let edge = 0;
    const v = new THREE.Vector3();
    for (let i = 0; i < shape.body.length; i += 3) {
      const u = (shape.body[i + 1] - shape.min.y) / (shape.max.y - shape.min.y);
      if (u < 0.75) continue;
      v.set(shape.body[i], shape.body[i + 1], shape.body[i + 2]).applyMatrix4(
        base,
      );
      edge = Math.max(edge, Math.abs(v.x));
    }
    // Rock faces just beyond the resting body on both sides, inside the sway: the tips reach them.
    const sweep = profile.motion * height,
      face = edge + sweep * 0.2,
      floor = slab(6, 1, 6, 0, -0.5),
      rock = slab(1, height * 3, 3, face + 0.5, height * 1.5),
      query = new SurfaceQuery([
        { mesh: floor, kind: 'rock', id: 'floor' },
        { mesh: rock, kind: 'rock', id: 'boulder' },
        {
          mesh: slab(1, height * 3, 3, -face - 0.5, height * 1.5),
          kind: 'rock',
          id: 'wall',
        },
      ]),
      request = {
        id: 'soft-by-rock',
        profile,
        x: 0,
        z: 0,
        top: 2,
        span: Math.max(
          (shape.max.x - shape.min.x) * scale.x,
          (shape.max.z - shape.min.z) * scale.z,
        ),
        height,
        yaw: 0,
        reach: 0,
        shape,
        scale,
      };
    // Statically valid: nothing of the resting body is inside the rock.
    expect(bodyPenetration(query, shape, base, 1)).toBe(0);
    // In motion: the swept tips meet the rock.
    expect(
      animationClearance(
        query,
        shape,
        base,
        new THREE.Vector3(0, 1, 0),
        profile.motion,
        height,
      ),
    ).toBeGreaterThan(0.1);
    const report = new PlacementReport();
    expect(
      attach(request, query, new OccupancyIndex(), report),
    ).toBeUndefined();
    expect(report.candidateReasons.animation ?? 0).toBeGreaterThan(0);
    // The same colony, rigid (no sway), is placed: the motion alone is what is rejected.
    expect(
      attach(
        { ...request, profile: { ...profile, motion: 0 } },
        query,
        new OccupancyIndex(),
      ),
    ).toBeDefined();
    // And with the rock moved clear of the sweep, the swaying colony is placed too.
    const clear = new SurfaceQuery([
      { mesh: floor, kind: 'rock', id: 'floor' },
      {
        mesh: slab(1, height * 3, 3, edge + sweep * 1.6 + 0.5, height * 1.5),
        kind: 'rock',
        id: 'boulder',
      },
    ]);
    expect(attach(request, clear, new OccupancyIndex())).toBeDefined();
  });

  it('reduced motion stills the sway without moving anchored roots', () => {
    const g = coralMotion(
      coralGeometry({ family: 'soft', seed: 9 }),
      COLONY_SOFT_MOTION.sway,
      COLONY_SOFT_MOTION.frequency,
    );
    const motion = g.getAttribute('plantMotion'),
      position = g.getAttribute('position');
    g.computeBoundingBox();
    const base = Math.min(0, g.boundingBox!.min.y);
    for (let i = 0; i < motion.count; i++)
      if (position.getY(i) - base < 0.06) expect(motion.getX(i)).toBe(0);
  });
});
