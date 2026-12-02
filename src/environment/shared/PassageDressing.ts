import * as THREE from 'three';
import {
  buildCoralGardens,
  formationGardens,
  samplePoint,
  surfaceTriangles,
  type CoralGardens,
} from './CoralGardens';
import { OccupancyIndex, SurfaceQuery } from './SurfaceAttachment';
import type { RockPalette } from './RockLibrary';

/**
 * Playtest: life on the rock formations over the passages' mouths, so each reads as part of its
 * world. A reef mouth is grown over with coral (through the shared attachment system, in its own
 * small context: the reef's gardens keep clear of the mouths); a kelp mouth is dressed with kelp,
 * sea stars and anemones on its tops.
 */
export function coralOverRocks(
  rocks: readonly THREE.Mesh[],
  palette: RockPalette,
  prefix: string,
): CoralGardens {
  const query = new SurfaceQuery(
    rocks.map((mesh, i) => ({
      mesh,
      kind: 'rock' as const,
      id: `${prefix}-${i}`,
    })),
  );
  const gardens = buildCoralGardens(
    formationGardens([rocks], {
      prefix,
      seed: 28100,
      density: 6,
      reach: 0.5,
      foundations: 0,
      maxColonies: 180,
      mixes: [{ branching: 3, cauliflower: 2, brain: 2, plate: 2, sponge: 1 }],
      tones: ['warm'],
    }),
    {
      query,
      index: new OccupancyIndex(),
      supports: rocks,
      palette,
      span: 0.42,
      lodDistance: 20,
    },
  );
  query.dispose();
  return gardens;
}

export interface TopDressing {
  readonly root: THREE.Group;
  dispose(): void;
}

/**
 * Scatter `items` over the up-facing tops of `rocks` (area-weighted, deterministic), each stood
 * upright on the surface, a little seated into it, at a random turn and size.
 */
export function dressRockTops(
  rocks: readonly THREE.Mesh[],
  items: readonly {
    geometry: THREE.BufferGeometry;
    material: THREE.Material;
    count: number;
    size: readonly [number, number];
    seat: number;
  }[],
  seed: number,
): TopDressing {
  const root = new THREE.Group(),
    box = new THREE.Box3().makeEmpty();
  for (const r of rocks) box.expandByObject(r);
  const c = box.getCenter(new THREE.Vector3()),
    radius = box.getSize(new THREE.Vector3()).length() / 2,
    tops = surfaceTriangles(rocks, c.x, c.z, radius, 0.35, Infinity);
  let s = seed >>> 0 || 1;
  const random = () =>
    (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    m = new THREE.Matrix4(),
    skyRay = new THREE.Raycaster(),
    skyFrom = new THREE.Vector3();
  for (const item of items) {
    const mesh = new THREE.InstancedMesh(
      item.geometry,
      item.material,
      item.count,
    );
    item.geometry.computeBoundingBox();
    const minY = item.geometry.boundingBox!.min.y;
    let n = 0;
    for (
      let i = 0, tries = 0;
      i < item.count && tries < item.count * 8;
      tries++
    ) {
      if (!samplePoint(tops, random(), random(), random(), p)) break;
      // Playtest: only the outside of a formation (open water straight above), never inside
      // a tunnel through it.
      skyRay.set(skyFrom.copy(p).addScaledVector(up, 0.05), up);
      if (skyRay.intersectObjects(rocks as THREE.Mesh[], false).length)
        continue;
      i++;
      const k = item.size[0] + random() * (item.size[1] - item.size[0]);
      q.setFromAxisAngle(up, random() * Math.PI * 2);
      p.y -= minY * k + item.seat * k;
      m.compose(p, q, new THREE.Vector3(k, k, k));
      mesh.setMatrixAt(n++, m);
    }
    mesh.count = n;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  return {
    root,
    dispose: () => {
      for (const item of items) {
        item.geometry.dispose();
        item.material.dispose();
      }
      root.removeFromParent();
    },
  };
}
