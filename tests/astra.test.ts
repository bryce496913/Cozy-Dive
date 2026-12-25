import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { LevelInstances } from '../src/environment/outer/LevelInstances';
import { StaticInstances } from '../src/rendering/StaticInstances';
import { sceneTextures, warmUpScene } from '../src/rendering/warmUp';
import { KelpStalks } from '../src/environment/kelp/KelpStalks';

const at = (x: number) => new THREE.Matrix4().makeTranslation(x, 0, 0);
const xAt = (mesh: THREE.InstancedMesh, i = 0) => {
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  return m.elements[12];
};

it('keeps stationary bands resident and restores exact membership after priming and equal-count swaps', () => {
  const geometry = new THREE.BoxGeometry(),
    material = new THREE.MeshBasicMaterial();
  const set = new LevelInstances(
    'reef',
    [
      { geometry, until: 5 },
      { geometry, until: 15 },
      { geometry: null, until: Infinity },
    ],
    material,
    [at(0), at(10), at(40)],
  );
  const [near, far] = set.drawn;
  set.update(0, 0, 0);
  const versions = () => set.drawn.map((m) => m.instanceMatrix.version);
  const initial = versions();
  set.update(1, 0, 0);
  expect(versions()).toEqual(initial);
  set.update(10, 0, 0);
  expect([xAt(near), xAt(far)]).toEqual([10, 0]);
  set.primeAll();
  set.update(10, 0, 0);
  expect([xAt(near), xAt(far)]).toEqual([10, 0]);
  set.update(5, 0, 0);
  expect(set.counts()).toEqual([0, 2, 0]);
  expect(near.visible).toBe(false);
  expect([xAt(far), xAt(far, 1)]).toEqual([0, 10]);
  set.dispose();
  geometry.dispose();
  material.dispose();
});

it('culls outside expanded bounds, skips stable uploads and recovers from an empty view', () => {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    4,
  );
  [-10, 0, 2, 10].forEach((x, i) => mesh.setMatrixAt(i, at(x)));
  const batch = new StaticInstances(mesh, new THREE.Vector3(0.3, 0, 0), 0.3);
  const view = (x: number) =>
    batch.update(new THREE.Frustum().setFromProjectionMatrix(at(-x)));
  view(0);
  expect(mesh.count).toBe(2);
  expect([xAt(mesh), xAt(mesh, 1)]).toEqual([0, 2]);
  const version = mesh.instanceMatrix.version;
  view(0);
  expect(mesh.instanceMatrix.version).toBe(version);
  view(30);
  expect(mesh.visible).toBe(false);
  view(-10);
  expect(mesh.visible).toBe(true);
  expect(mesh.count).toBe(1);
  expect(xAt(mesh)).toBe(-10);
  view(10);
  expect(xAt(mesh)).toBe(10);
  mesh.dispose();
  mesh.geometry.dispose();
  mesh.material.dispose();
});

it('releases every stalk instance buffer once on world retirement', () => {
  const forest = new KelpStalks();
  forest.prepareVisibility();
  const released = vi.fn();
  const meshes = forest.root.children.filter(
    (o) => o instanceof THREE.InstancedMesh,
  );
  expect(meshes.length).toBeGreaterThan(0);
  for (const mesh of meshes) mesh.addEventListener('dispose', released);
  forest.dispose();
  forest.dispose();
  expect(released).toHaveBeenCalledTimes(meshes.length);
});

it('scans a shared shader once per pass and skips compilation for already retired worlds', async () => {
  const material = new THREE.ShaderMaterial(),
    geometry = new THREE.BoxGeometry(),
    root = new THREE.Scene();
  const texture = new THREE.Texture(),
    read = vi.fn(() => texture);
  Object.defineProperty(material, 'testMap', { enumerable: true, get: read });
  root.add(
    new THREE.Mesh(geometry, material),
    new THREE.Mesh(geometry, material),
  );
  expect(sceneTextures(root)).toEqual(new Set([texture]));
  expect(read).toHaveBeenCalledTimes(1);
  await warmUpScene(
    {} as THREE.WebGLRenderer,
    root,
    new THREE.PerspectiveCamera(),
    () => false,
  );
  expect(read).toHaveBeenCalledTimes(1);
  texture.dispose();
  material.dispose();
  geometry.dispose();
});
