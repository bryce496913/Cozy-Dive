import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COLLECTION } from '../src/collection/registry';
import { babyDefinition } from '../src/config/babies';
import {
  addShapeMotion,
  driveShapeMotion,
  shapeMotionKind,
} from '../src/environment/ShapeMotion';
import { collectionShape } from '../src/environment/TankCollectionShapes';

describe('shape motion for code-assembled collection animals', () => {
  it('chooses a motion for every code-assembled album animal', () => {
    const shapes = COLLECTION.filter((e) => e.model.type === 'procedural');
    expect(shapes.length).toBeGreaterThan(20);
    for (const e of shapes) {
      const key = e.tank?.slot === 'animal' ? e.tank.key : undefined;
      expect(key, e.id).toBeDefined();
      const d = babyDefinition(key!),
        g = collectionShape(d.id),
        own = !!g.morphAttributes.position?.length,
        kind = shapeMotionKind(d.motion ?? 'still', g);
      // Either its own morphs (the squid's strokes) or a shape motion: never rigid.
      expect(own || kind !== 'none', e.id).toBe(true);
      g.dispose();
    }
  });

  it('ripples round shapes round and shuffles long ones along', () => {
    const round = new THREE.CylinderGeometry(1, 1, 0.2, 12),
      long = new THREE.BoxGeometry(3, 0.3, 0.6);
    expect(shapeMotionKind('crawl', round)).toBe('radial');
    expect(shapeMotionKind('crawl', long)).toBe('crawl');
    expect(shapeMotionKind('swim', long)).toBe('swim');
    expect(shapeMotionKind('still', round)).toBe('sway');
  });

  it('adds two bounded relative morphs and drives them a quarter-cycle apart', () => {
    const g = new THREE.BoxGeometry(2, 0.4, 0.5, 8, 2, 2);
    addShapeMotion(g, 'swim');
    expect(g.morphTargetsRelative).toBe(true);
    expect(g.morphAttributes.position).toHaveLength(2);
    for (const m of g.morphAttributes.position!)
      for (let i = 0; i < m.count; i++)
        expect(Math.abs(m.getZ(i))).toBeLessThanOrEqual(0.07 * 2 + 1e-6);
    const mesh = new THREE.Mesh(g);
    driveShapeMotion(mesh, 'swim', 0.25 / 0.9);
    expect(mesh.morphTargetInfluences![0]).toBeCloseTo(1, 5);
    expect(mesh.morphTargetInfluences![1]).toBeCloseTo(0, 5);
    // Reduced motion: at rest.
    driveShapeMotion(mesh, 'swim', 3, true);
    expect(mesh.morphTargetInfluences).toEqual([0, 0]);
  });

  it('keeps fixed life rooted: its base does not move, its top leans', () => {
    const g = new THREE.CylinderGeometry(0.1, 0.1, 1, 6, 4);
    g.translate(0, 0.5, 0);
    addShapeMotion(g, 'sway');
    const p = g.getAttribute('position'),
      a = g.morphAttributes.position![0];
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) < 1e-6) expect(a.getX(i)).toBe(0);
      else if (p.getY(i) > 0.999) expect(a.getX(i)).toBeGreaterThan(0.03);
  });
});
