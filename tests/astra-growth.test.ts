import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { GrowthVisibility } from '../src/rendering/StaticInstances';
import { growthTier, WRECK_GROWTH } from '../src/environment/wreck/WreckGrowth';

it('keeps all three growth families seated inside the original attachment envelopes', () => {
  const kinds = WRECK_GROWTH.filter((k) => k.draw);
  expect(kinds).toHaveLength(3);
  for (const kind of kinds) {
    const proxy = kind.build();
    proxy.computeBoundingBox();
    const box = proxy.boundingBox!;
    const near = growthTier(kind, box, 1),
      far = growthTier(kind, box, 0);
    const vertices = (g: THREE.BufferGeometry) => g.attributes.position.count;
    expect(vertices(near)).toBeLessThan(vertices(proxy) * 0.7);
    expect(vertices(far)).toBeLessThan(vertices(near) * 0.5);
    for (const g of [near, far]) {
      g.computeBoundingBox();
      expect(g.boundingBox!.min.distanceTo(box.min)).toBeLessThan(1e-5);
      expect(g.boundingBox!.max.distanceTo(box.max)).toBeLessThan(1e-5);
      for (const a of Object.values(g.attributes))
        expect(a.array.every(Number.isFinite)).toBe(true);
      g.dispose();
    }
    proxy.dispose();
  }
});

it('moves one tinted colony at a time between levels and retains the tier across small reversals', () => {
  const root = new THREE.Group(),
    material = new THREE.MeshStandardMaterial(),
    geometry = new THREE.BoxGeometry(),
    low = new THREE.OctahedronGeometry();
  const mesh = new THREE.InstancedMesh(geometry, material, 3);
  root.add(mesh);
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -5));
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -40));
  mesh.setMatrixAt(2, new THREE.Matrix4().makeScale(0, 0, 0));
  mesh.setColorAt(0, new THREE.Color(0xff0000));
  mesh.setColorAt(1, new THREE.Color(0x00ff00));
  const visibility = new GrowthVisibility([mesh], new Map([[mesh, low]]));
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
  const far = root.children[1] as THREE.InstancedMesh;
  const check = (z: number, n: number, f: number) => {
    camera.position.z = z;
    visibility.update(camera);
    expect([mesh.count, far.count]).toEqual([n, f]);
  };
  check(0, 1, 1);
  const color = new THREE.Color();
  far.getColorAt(0, color);
  expect(color.getHex()).toBe(0x00ff00);
  check(17, 0, 2);
  check(13, 0, 2);
  check(7, 1, 1);
  check(13, 1, 1);
  check(-10, 0, 1);
  far.getColorAt(0, color);
  expect(color.getHex()).toBe(0x00ff00);
  const disposed = vi.fn();
  far.addEventListener('dispose', disposed);
  visibility.dispose();
  expect(disposed).toHaveBeenCalledOnce();
  expect(root.children).toEqual([mesh]);
  mesh.dispose();
  geometry.dispose();
  low.dispose();
  material.dispose();
});

it('never splits or reorders transparent sponge instances', () => {
  const g = new THREE.BoxGeometry(),
    mat = new THREE.MeshBasicMaterial({ transparent: true });
  const mesh = new THREE.InstancedMesh(g, mat, 2),
    root = new THREE.Group();
  root.add(mesh);
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -60));
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -5));
  const v = new GrowthVisibility([mesh], new Map([[mesh, g]]));
  v.update(new THREE.PerspectiveCamera());
  expect(root.children).toEqual([mesh]);
  expect(mesh.count).toBe(2);
  expect(mesh.instanceMatrix.array[14]).toBe(-60);
  expect(mesh.instanceMatrix.array[30]).toBe(-5);
  v.dispose();
  mesh.dispose();
  g.dispose();
  mat.dispose();
});
