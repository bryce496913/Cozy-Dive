import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { fieldColonies } from '../src/environment/shared/CoralColonies';
import { LEGACY_LIBRARIES, ReefAsset } from '../validation/ReefAsset';

/**
 * Model and performance pass: the scenery libraries ship without the shapes the game builds in
 * code (tools/art/lowpoly/trim_libraries.mjs); their originals stay in tools/art/legacy.
 */
const LIBRARIES = [
  'reef/reef-environment.glb',
  'reef/reef-benchmark.glb',
  'reef/reef-habitat.glb',
  'reef/reef-outer.glb',
  'creatures/anchored-life.glb',
];
const pair = (file: string) => ({
  shipped: new ReefAsset(`public/assets/models/${file}`),
  source: new ReefAsset(`${LEGACY_LIBRARIES}/${file.split('/')[1]}`),
});

it('ships exactly what a fresh trim of the originals makes', async () => {
  const { stdout } = await promisify(execFile)('node', [
    'tools/art/lowpoly/trim_libraries.mjs',
    '--check',
  ]);
  expect(stdout.trim().split('\n')).toEqual(
    LIBRARIES.map((file) => `current ${file}`),
  );
}, 60000);

it('keeps the measurements of every shape left out', () => {
  let bounds = 0,
    colonies = 0;
  for (const file of LIBRARIES) {
    const { shipped, source } = pair(file);
    for (const node of shipped.doc.nodes) {
      const stored = node.extras?.colonies;
      if (node.extras?.bounds) {
        bounds++;
        const now = shipped.bounds(node.name),
          was = new THREE.Box3();
        for (const p of source.primitives(node.name))
          was.union(new THREE.Box3().setFromArray(p.positions));
        expect(now.min.distanceTo(was.min), node.name).toBeLessThan(1e-6);
        expect(now.max.distanceTo(was.max), node.name).toBeLessThan(1e-6);
      }
      if (Array.isArray(stored)) {
        colonies++;
        const g = new THREE.BufferGeometry();
        g.setAttribute(
          'position',
          new THREE.BufferAttribute(source.primitive(node.name).positions, 3),
        );
        const boxes = fieldColonies(g).flatMap(({ box }) => [
          ...box.min.toArray(),
          ...box.max.toArray(),
        ]);
        expect(stored.length, node.name).toBe(boxes.length);
        expect(
          Math.max(...boxes.map((v, i) => Math.abs(v - Number(stored[i])))),
          node.name,
        ).toBeLessThan(1e-6);
      }
    }
  }
  expect(bounds).toBe(27);
  expect(colonies).toBe(23);
});

it('moves nothing that still ships, and carries every collision part', () => {
  for (const file of LIBRARIES) {
    const { shipped, source } = pair(file);
    for (const node of source.doc.nodes) {
      if (!node.name.startsWith('COLLIDER_') && !shipped.has(node.name))
        continue;
      const now = shipped.node(node.name);
      expect(
        [now.translation, now.rotation, now.scale],
        `${file} ${node.name}`,
      ).toEqual([node.translation, node.rotation, node.scale]);
    }
    for (const node of shipped.doc.nodes)
      if (node.mesh !== undefined)
        expect(shipped.primitive(node.name).positions, node.name).toEqual(
          source.primitive(node.name).positions,
        );
  }
}, 30000);

it('downloads under 1.9 MB for all five', () => {
  const total = LIBRARIES.reduce(
    (sum, file) => sum + statSync(`public/assets/models/${file}`).size,
    0,
  );
  expect(total).toBeLessThan(1.9 * 1024 * 1024);
});
