import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  RAY_SPOTS,
  RayRest,
  WRECK_EXTRA_TUNING,
  TigerPass,
  wreckExtraSeats,
} from '../src/environment/wreck/WreckExtras';
import { animateWreckExtra } from '../src/environment/wreck/WreckExtraAnimation';
import { RemoraRiders } from '../src/environment/shared/RemoraRiders';
import { WRECK } from '../src/config/wreck';
import { babyDefinition, isLargeMiniature } from '../src/config/babies';
import { WRECK_SIGHTS } from '../src/discovery/sights';
import { DESCRIPTIONS } from '../src/collection/descriptions';

describe('wreck extras', () => {
  it('seats every animal inside the cavern', () => {
    const b = WRECK.bounds;
    for (const s of wreckExtraSeats().filter(
      (s) => s.kind !== 'tiger' && s.kind !== 'ray',
    )) {
      expect(s.position.x).toBeGreaterThan(b.min.x);
      expect(s.position.x).toBeLessThan(b.max.x);
      expect(s.position.z).toBeGreaterThan(b.min.z);
      expect(s.position.z).toBeLessThan(b.max.z);
    }
  });
  it('the tiger shark laps at a steady pace inside the walls, well off the wreck, facing its way', () => {
    const tiger = new TigerPass(),
      eye = { x: 0, y: 8, z: -10 },
      was = { x: 0, z: 0 };
    tiger.begin(eye);
    let steps = 0;
    while (steps++ < 4000) {
      Object.assign(was, { x: tiger.position.x, z: tiger.position.z });
      const { yaw } = tiger;
      tiger.update(0.1, eye);
      if (!tiger.passing) break;
      const p = tiger.position,
        dx = p.x - was.x,
        dz = p.z - was.z,
        d = Math.hypot(dx, dz);
      expect(d / 0.1).toBeCloseTo(WRECK_EXTRA_TUNING.patrol.speed, 1);
      expect((dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d).toBeGreaterThan(
        0.99,
      );
      expect(p.z).toBeGreaterThan(WRECK.bounds.min.z + 2);
      expect(p.z).toBeLessThan(WRECK.bounds.max.z - 2);
      // Off the ship's sides (half-beam 4.8 m) by a wide margin whenever it is level with it.
      if (p.z > -54 && p.z < -11.5) expect(Math.abs(p.x)).toBeGreaterThan(12);
    }
    expect(steps).toBeGreaterThan(300);
    expect(steps).toBeLessThan(4000);
  });
  it('the ray rests until approached, swims away, then settles again', () => {
    const ray = new RayRest(),
      start = { ...ray.position };
    ray.update(0.1, { x: start.x + 10, y: start.y, z: start.z });
    expect(ray.swimming).toBe(false);
    ray.update(0.1, { x: start.x + 1, y: start.y + 0.5, z: start.z });
    expect(ray.swimming).toBe(true);
    for (let i = 0; i < 600 && ray.swimming; i++) ray.update(0.05);
    expect(ray.swimming).toBe(false);
    const [x, z] = RAY_SPOTS[ray.spot];
    expect(ray.spot).not.toBe(0);
    expect(Math.hypot(ray.position.x - x, ray.position.z - z)).toBeLessThan(
      0.01,
    );
    for (let i = 0; i < 40; i++) ray.update(0.1);
    expect(ray.settle).toBe(1);
  });
  it('drives the authored shape keys', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    const mesh = new THREE.Mesh(g);
    mesh.name = 'Conger_Eel';
    mesh.morphTargetDictionary = {
      Stroke_Left: 0,
      Stroke_Right: 1,
      Retreat: 2,
    };
    mesh.morphTargetInfluences = [0, 0, 0];
    animateWreckExtra(mesh, 1, { retreat: 0.7, effort: 1 });
    expect(mesh.morphTargetInfluences[2]).toBeCloseTo(0.7);
    expect(
      mesh.morphTargetInfluences[0] + mesh.morphTargetInfluences[1],
    ).toBeGreaterThan(0);
  });
  it('a remora rides on its host once the host appears', () => {
    const world = new THREE.Group(),
      sightings: { id: string }[] = [];
    const riders = new RemoraRiders(world, ['Whale shark'], sightings as never);
    const template = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.46));
    const host = new THREE.Group();
    host.name = 'Whale shark';
    host.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 8)));
    world.add(host);
    (riders as unknown as { template: THREE.Mesh }).template = template;
    riders.update(1, true, false);
    expect(riders.riding).toBe(1);
    expect(sightings.map((s) => s.id)).toEqual(['species:remora']);
    const seat = host.children[1].position;
    expect(seat.y).toBeCloseTo(0.75, 2);
    riders.update(1, true, false);
    expect(sightings).toHaveLength(1);
  });
  it('every new species can live in the tank and has a field guide entry', () => {
    for (const s of Object.values(WRECK_SIGHTS).slice(-10)) {
      const id = s.id.replace('species:', '') as Parameters<
        typeof babyDefinition
      >[0];
      expect(babyDefinition(id).asset).toBe('wreckExtras');
      expect(DESCRIPTIONS[s.id]).toBeTruthy();
    }
    expect(isLargeMiniature(babyDefinition('tiger-shark'))).toBe(true);
    expect(isLargeMiniature(babyDefinition('remora'))).toBe(false);
  });
});
