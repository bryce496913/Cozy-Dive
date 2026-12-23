import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { GrowthVisibility } from '../src/rendering/StaticInstances';
import {
  miniatureGeometry,
  MiniatureDetail,
} from '../src/rendering/MiniatureDetail';

it('keeps tints and transforms paired through camera reversals and transformed parents', () => {
  const root = new THREE.Group(),
    mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial(),
      4,
    );
  root.position.set(7, 0, 3);
  root.rotation.y = Math.PI / 2;
  root.add(mesh);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 3; i++) {
    mesh.setMatrixAt(i, m.makeTranslation(0, 0, [-4, 4, -7][i]));
    mesh.setColorAt(i, new THREE.Color([0xff0000, 0xff00, 0xff][i]));
  }
  mesh.setMatrixAt(3, m.makeScale(0, 0, 0));
  const visibility = new GrowthVisibility([mesh]);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 100);
  camera.position.copy(root.position);
  const check = (angle: number, expected: number[]) => {
    camera.rotation.y = angle;
    visibility.update(camera);
    expect(mesh.count).toBe(expected.length);
    const color = new THREE.Color();
    expected.forEach((z, i) => {
      mesh.getMatrixAt(i, m);
      expect(m.elements[14]).toBe(z);
      mesh.getColorAt(i, color);
      expect(color.getHex()).toBe(
        z === 4 ? 0xff00 : z === -4 ? 0xff0000 : 0xff,
      );
    });
  };
  check(Math.PI / 2, [-4, -7]);
  const version = mesh.instanceMatrix.version;
  check(Math.PI / 2, [-4, -7]);
  expect(mesh.instanceMatrix.version).toBe(version);
  check(-Math.PI / 2, [4]);
  check(0, []);
  check(Math.PI / 2, [-4, -7]);
  visibility.dispose();
  mesh.dispose();
  mesh.geometry.dispose();
  mesh.material.dispose();
});

it('keeps partially visible growth as its centre passes a frustum edge', () => {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    1,
  );
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1.3, 0, -3));
  const visibility = new GrowthVisibility([mesh]);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  visibility.update(camera);
  expect(mesh.count).toBe(1);
  camera.position.x = -0.8;
  visibility.update(camera);
  expect(mesh.count).toBe(0);
  visibility.dispose();
  mesh.dispose();
  mesh.material.dispose();
  mesh.geometry.dispose();
});

it('keeps motion attributes and source bounds, restores full detail, and ignores custom placements', () => {
  const source = new THREE.PlaneGeometry(1, 1, 48, 48);
  const p = source.getAttribute('position');
  source.setAttribute(
    'color',
    new THREE.Float16BufferAttribute(
      new Uint16Array(p.count * 3).fill(THREE.DataUtils.toHalfFloat(1.25)),
      3,
    ),
  );
  source.setAttribute(
    'plantMotion',
    new THREE.Float32BufferAttribute(
      new Float32Array(p.count * 4).fill(0.25),
      4,
    ),
  );
  const scene = new THREE.Scene(),
    material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.InstancedMesh(source, material, 2),
    custom = new THREE.InstancedMesh(source, material, 2);
  mesh.name = 'Reef habitat Grass';
  custom.name = 'Personal tank colonies';
  scene.add(mesh, custom);
  const detail = new MiniatureDetail();
  detail.prepare(scene);
  detail.apply(true);
  const proxy = mesh.geometry;
  expect(proxy).not.toBe(source);
  expect(proxy.index!.count).toBeLessThan(source.index!.count / 2);
  expect(proxy.boundingBox).toEqual(source.boundingBox);
  expect(proxy.getAttribute('plantMotion').getW(0)).toBe(0.25);
  expect(proxy.getAttribute('color').getX(0)).toBe(1.25);
  expect(custom.geometry).toBe(source);
  const freed = vi.fn();
  proxy.addEventListener('dispose', freed);
  detail.apply(false);
  expect(mesh.geometry).toBe(source);
  detail.dispose();
  detail.dispose();
  expect(freed).toHaveBeenCalledTimes(1);
  expect(miniatureGeometry(source, 100)).toBeUndefined();
  source.dispose();
  mesh.dispose();
  custom.dispose();
  material.dispose();
});
