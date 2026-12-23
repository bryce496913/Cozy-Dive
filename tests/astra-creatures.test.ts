import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { AQUARIUM } from '../src/config/world';
import { spawnFish } from '../src/fish/FishSpawner';
import { fishPopulation } from '../src/fish/FishSpecies';
import { FishSchooling } from '../src/fish/FishSchooling';
import {
  SmallCreatureDetail,
  distantCreature,
} from '../src/rendering/CreatureDetail';
import { addPose } from '../src/geometry/lowPoly/geometry';
import { packAttributes } from '../src/environment/shared/packAttributes';
import { largeCreatureAsset } from '../src/creatures/lowPoly/model';
import { finishLargeCreature } from '../src/creatures/lowPoly/CreatureArt';
import { disposeAsset } from '../src/assets/AssetValidation';

it('matches exhaustive separation and school forces across words, companions and hash wrap', () => {
  const all = spawnFish(
    { bounds: AQUARIUM, rocks: [] },
    fishPopulation('dense'),
  );
  const active = all.slice(0, 50),
    companions = all.slice(50);
  const grid = new FishSchooling(active, companions);
  for (const shift of [-38.5, 0, 14]) {
    all.forEach((f, i) => {
      f.position.x = (i % 8) * 2.3 + shift;
      f.position.z = (i % 3) * 1.5;
    });
    grid.calculate();
    for (const f of active) {
      // Include only candidates which can have any effect, in the original order.
      const cfg = f.species.schooling;
      const candidates = all.filter(
        (o) =>
          o !== f &&
          Math.hypot(o.position.x - f.position.x, o.position.z - f.position.z) <
            Math.max(
              f.radius + o.radius + cfg.spacing + cfg.separationRange,
              o.species.id === f.species.id && cfg.enabled
                ? cfg.reconnectRadius
                : 0,
            ),
      );
      const reference = new FishSchooling([f], candidates);
      reference.calculate();
      expect(grid.forFish(f)).toEqual(reference.forFish(f));
    }
  }
});

it('retains half-float accents, animated identities and attachment bases across distance changes', () => {
  const g = new THREE.PlaneGeometry(1, 1, 70, 70);
  const count = g.attributes.position.count;
  g.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(new Float32Array(count * 3).fill(1.5), 3),
  );
  addPose(g, 'Pulse', (p, v) => {
    v.z += p.y * 0.12;
  });
  packAttributes(g);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const levels = new SmallCreatureDetail();
  levels.add(mesh);
  mesh.morphTargetInfluences![0] = 0.65;
  camera.position.z = 30;
  levels.update(camera);
  const far = mesh.geometry;
  expect(far.index!.count).toBeLessThan(g.index!.count);
  expect(far.attributes.color.getX(0)).toBeCloseTo(1.5);
  expect(far.morphAttributes.position![0].name).toBe('Pulse');
  expect(far.boundingBox!.min.y).toBe(g.boundingBox!.min.y);
  const dispose = vi.spyOn(far, 'dispose');
  camera.position.z = 1;
  levels.update(camera);
  expect(mesh.geometry).toBe(g);
  expect(mesh.morphTargetInfluences![0]).toBe(0.65);
  levels.dispose();
  levels.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
  g.dispose();
  mesh.material.dispose();
});
it.each([
  'greatWhite',
  'minkeWhale',
  'mantaRay',
  'seaTurtle',
  'leopardSeal',
] as const)('keeps %s strokes within the original envelope', (id) => {
  const asset = largeCreatureAsset(id, 'root', []);
  const body = asset.scene.getObjectByName('Body') as THREE.Mesh;
  const before = body.geometry.boundingBox!.clone().expandByScalar(0.00001);
  finishLargeCreature(asset.scene, id);
  const far = distantCreature(body.geometry);
  for (const g of [body.geometry, far].filter((g) => g !== undefined)) {
    const p = g.attributes.position;
    for (const a of g.morphAttributes.position!)
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3()
          .fromBufferAttribute(p, i)
          .add(new THREE.Vector3().fromBufferAttribute(a, i));
        expect(before.containsPoint(v)).toBe(true);
        expect(g.boundingSphere!.distanceToPoint(v)).toBeLessThan(1e-5);
      }
  }
  far?.dispose();
  disposeAsset(asset);
});
