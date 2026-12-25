import { expect, it } from 'vitest';
import * as THREE from 'three';
import { FishView } from '../src/fish/FishView';
import { MovingInstances } from '../src/rendering/MovingInstances';
import { Scenery } from '../src/rendering/Scenery';
import {
  facingTriangles,
  SceneryTiles,
  tileGeometry,
} from '../src/rendering/SceneryTiles';

/** Model and performance pass: only what can be seen is drawn, and all of that is. */
const material = new THREE.MeshStandardMaterial();
const at = (x: number, y: number, z: number, s = 1) =>
  new THREE.Matrix4()
    .makeTranslation(x, y, z)
    .scale(new THREE.Vector3(s, s, s));
const props = (name: string, places: THREE.Matrix4[]) => {
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.2, 2),
    material,
    places.length,
  );
  mesh.name = name;
  places.forEach((m, i) => {
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, new THREE.Color().setHSL(i / places.length, 1, 0.5));
  });
  return mesh;
};
/** Triangles as sorted corner lists, to compare sets of them. */
const corners = (list: readonly THREE.BufferGeometry[]) =>
  list
    .flatMap((g) => {
      const p = g.getAttribute('position'),
        n = (g.index ? g.index.count : p.count) / 3;
      return Array.from({ length: n }, (_, t) =>
        [0, 1, 2]
          .map((k) => {
            const i = g.index ? g.index.getX(t * 3 + k) : t * 3 + k;
            return [p.getX(i), p.getY(i), p.getZ(i)].join();
          })
          .join(' '),
      );
    })
    .sort();

it('cuts a model into tiles without losing, moving or repeating a triangle', () => {
  for (const g of [
    new THREE.PlaneGeometry(40, 30, 23, 17).rotateX(-Math.PI / 2),
    new THREE.TorusKnotGeometry(9, 2, 90, 9).toNonIndexed(),
  ]) {
    const tiles = tileGeometry(g, 7);
    expect(tiles.length).toBeGreaterThan(4);
    expect(corners(tiles)).toEqual(corners([g]));
    for (const tile of tiles)
      expect(Object.keys(tile.attributes)).toEqual(Object.keys(g.attributes));
  }
});

it('leaves out only faces no eye in the swimming space can see the front of', () => {
  const g = new THREE.TorusKnotGeometry(9, 2, 120, 12),
    turned = new THREE.Matrix4().makeRotationY(0.7).setPosition(1, 2, 3),
    eye = new THREE.Box3(
      new THREE.Vector3(-14, 8, -14),
      new THREE.Vector3(14, 20, 14),
    ),
    keep = facingTriangles(g, eye, turned),
    p = g.getAttribute('position'),
    [a, b, c, e] = Array.from({ length: 4 }, () => new THREE.Vector3());
  expect(keep.some((k) => !k)).toBe(true);
  for (let t = 0; t < keep.length; t++) {
    const [i, j, k] = [0, 1, 2].map((n) => g.index!.getX(t * 3 + n));
    a.fromBufferAttribute(p, i).applyMatrix4(turned);
    b.fromBufferAttribute(p, j).applyMatrix4(turned).sub(a);
    c.fromBufferAttribute(p, k).applyMatrix4(turned).sub(a);
    b.cross(c);
    let seen = false;
    for (let n = 0; n < 125 && !seen; n++) {
      e.set(n % 5, Math.floor(n / 5) % 5, Math.floor(n / 25)).divideScalar(4);
      e.multiply(eye.getSize(new THREE.Vector3())).add(eye.min).sub(a);
      seen = e.dot(b) > 1e-9;
    }
    if (seen) expect(keep[t]).toBe(1);
  }
});

it('keeps every face of a double-sided, mirrored or outside-viewed model', () => {
  const build = (side: THREE.Side, mirror: number, eye?: THREE.Box3) => {
      const root = new THREE.Group(),
        m = new THREE.MeshStandardMaterial({ side }),
        mesh = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 8), m);
      mesh.scale.x = mirror;
      root.add(mesh);
      const tiles = new SceneryTiles([mesh], { cell: 4, eye });
      expect(root.children).toEqual(tiles.meshes);
      return tiles.meshes.reduce((n, t) => n + t.geometry.index!.count / 3, 0);
    },
    eye = new THREE.Box3(
      new THREE.Vector3(10, 0, 0),
      new THREE.Vector3(12, 1, 1),
    ),
    all = new THREE.SphereGeometry(5, 12, 8).index!.count / 3;
  expect(build(THREE.FrontSide, 1, eye)).toBeLessThan(all);
  expect(build(THREE.DoubleSide, 1, eye)).toBe(all);
  expect(build(THREE.FrontSide, -1, eye)).toBe(all);
  expect(build(THREE.FrontSide, 1)).toBe(all);
});

it('gathers moving copies in view, each with its own place and colour, near or distant', () => {
  const root = new THREE.Group(),
    source = props('Crowd', [
      at(0, 0, -4),
      at(0, 0, 30),
      at(1, 0, -45),
      at(0, 0, -6, 0),
    ]),
    light = new THREE.OctahedronGeometry(0.2),
    crowd = (root.add(source), new MovingInstances(source, light)),
    camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100),
    view = new THREE.Frustum(),
    look = () => {
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
      crowd.update(view, camera.position, camera.projectionMatrix.elements[5]);
    },
    [near, far] = root.children.slice(1) as THREE.InstancedMesh[],
    m = new THREE.Matrix4(),
    colour = new THREE.Color(),
    first = new THREE.Color();
  expect(source.visible).toBe(false);
  look();
  expect([near.count, far.count]).toEqual([1, 1]);
  far.getMatrixAt(0, m);
  expect(m.elements[14]).toBe(-45);
  far.getColorAt(0, colour);
  source.getColorAt(2, first);
  expect(colour.getHex()).toBe(first.getHex());
  // Its owner moves the copy that was behind into view.
  source.setMatrixAt(1, at(0.5, 0, -5));
  source.instanceMatrix.needsUpdate = true;
  look();
  expect([near.count, near.visible, far.count]).toEqual([2, true, 1]);
  near.getMatrixAt(1, m);
  expect(m.elements[12]).toBe(0.5);
  camera.rotation.y = Math.PI;
  look();
  expect([near.visible, far.visible]).toEqual([false, false]);
  crowd.dispose();
  expect(source.visible).toBe(true);
  expect(root.children).toEqual([source]);
});

it('draws every copy in view for any look, and gives the place back as it was', () => {
  const root = new THREE.Group(),
    places = Array.from({ length: 200 }, (_, i) =>
      at(((i * 37) % 41) - 20, (i * 13) % 7, ((i * 53) % 43) - 21),
    ),
    mesh = props('Stones', places),
    ground = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 50, 20, 20).rotateX(-Math.PI / 2),
      material,
    );
  ground.name = 'Ground';
  root.add(mesh, ground);
  const before = mesh.instanceMatrix.array.slice(0),
    scenery = new Scenery([root], {
      props: { Stones: {} },
      tiles: ['Ground'],
      cell: 12,
      swim: {
        min: { x: -20, y: 1, z: -20 },
        max: { x: 20, y: 9, z: 20 },
        clearance: 0,
      },
    }),
    camera = new THREE.PerspectiveCamera(64, 1.6, 0.1, 120),
    sphere = new THREE.Sphere(),
    view = new THREE.Frustum();
  camera.rotation.order = 'YXZ';
  for (let k = 0; k < 24; k++) {
    camera.position.set((k % 5) * 4 - 8, 1 + (k % 3) * 3, (k % 7) * 4 - 12);
    camera.rotation.set(((k % 4) - 2) * 0.3, k * 0.9, 0);
    scenery.update(camera);
    view.setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    const drawn = new Set<string>(),
      m = new THREE.Matrix4();
    for (let i = 0; i < (mesh.visible ? mesh.count : 0); i++) {
      mesh.getMatrixAt(i, m);
      drawn.add(m.elements.slice(12, 15).join());
    }
    for (const place of places) {
      sphere.set(new THREE.Vector3().setFromMatrixPosition(place), 0.2);
      if (view.intersectsSphere(sphere))
        expect(drawn.has(place.elements.slice(12, 15).join())).toBe(true);
    }
    expect(drawn.size).toBeLessThan(places.length);
  }
  scenery.update(camera, true);
  expect(mesh.count).toBe(places.length);
  scenery.update(camera);
  scenery.dispose();
  expect(mesh.count).toBe(places.length);
  expect(mesh.instanceMatrix.array).toEqual(before);
});

it('refuses props whose copies carry data of their own', () => {
  const mesh = props('Crabs', [at(0, 0, 0)]);
  mesh.geometry.setAttribute(
    'legGait',
    new THREE.InstancedBufferAttribute(new Float32Array(1), 1),
  );
  expect(() => new Scenery([mesh], { props: { Crabs: {} } })).toThrow(
    /data of its own/,
  );
});

it('sees a fish until all of it has left the view, on the frame the camera turns', () => {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100),
    view = new FishView(),
    fish = new THREE.Vector3(0, 0, -5);
  view.look(camera);
  expect(view.sees(fish, 0.3)).toBe(true);
  // Just past the edge (30 degrees): its middle is out, its tail still in.
  camera.rotation.y = THREE.MathUtils.degToRad(33);
  view.look(camera);
  expect(view.sees(fish, 0.3)).toBe(true);
  camera.rotation.y = THREE.MathUtils.degToRad(50);
  view.look(camera);
  expect(view.sees(fish, 0.3)).toBe(false);
});
