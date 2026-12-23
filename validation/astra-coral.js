// Fixed coral views per world: triangles, draws, synchronous draw times, stills, and where every
// colony is rooted. A08 compares these before and after.
// Each view is the eye and the point it looks at (m).
const VIEWS = {
  Underwater: {
    west: [-7, 3.2, -1, -12, 1.8, -5],
    east: [5, 3.2, 0.5, 9.5, 1.8, -5],
    near: [-10.2, 2.9, -3.4, -12.2, 1.7, -5.6],
  },
  OuterWaters: {
    wide: [0, 6, -30, 0, 0, -50],
    east: [8, 3.4, -36, 12, 1, -42],
    west: [-8, 3.4, -36, -13, 1.6, -41],
  },
  Shipwreck: {
    deck: [2, 8.4, -25, 2, 7.4, -26.73],
    bow: [0, 12.6, -10.5, 0.4, 10, -16],
  },
  SeaCave: {
    ledge: [-9.5, 8.4, -21.5, -14.7, 6.6, -24],
    corner: [11, 5.5, -29, 16, 3.6, -32.6],
  },
  UnderIce: { stones: [3.4, 2.6, -28.4, 7, 1.1, -31.9] },
};
const CORAL = /coral|sea fan|Coral garden/i;
const triangles = (g) =>
  Math.min(g.index?.count ?? g.attributes.position.count, g.drawRange.count) /
  3;

export default async function coral(world, renderer, name) {
  await (world.reef?.grown ?? world.grown);
  if ('reveal' in world) world.reveal = 1;
  const { camera, scene } = world,
    gl = renderer.getContext(),
    pixel = new Uint8Array(4),
    images = {},
    views = {},
    roots = {};
  const draw = () => {
    renderer.info.reset();
    const t = performance.now();
    world.render(1, true, 0, false, {
      active: false,
      position: camera.position,
      velocity: { x: 0, y: 0, z: 0 },
    });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return Math.round(performance.now() - t);
  };
  // Where the gardens' colonies are rooted (each world keeps its own handle on them).
  const seen = new Set(),
    find = (o, depth) => {
      if (!o || typeof o !== 'object' || seen.has(o) || depth > 4) return;
      seen.add(o);
      if (Array.isArray(o.gardens) && o.gardens[0]?.roots)
        for (const g of o.gardens)
          roots[g.id] = {
            colonies: g.colonies,
            byFamily: g.byFamily,
            roots: g.roots.map((r) => r.toArray().map((v) => +v.toFixed(3))),
          };
      if (o.isObject3D || o.isMaterial || o.isBufferGeometry || o === renderer)
        return;
      for (const v of Object.values(o)) find(v, depth + 1);
    };
  find(world, 0);
  const meshes = {};
  scene.updateMatrixWorld(true);
  scene.traverse((m) => {
    if (m.isInstancedMesh && CORAL.test(m.name))
      meshes[m.name] = Array.from(
        m.instanceMatrix.array.slice(0, 16 * m.count),
        (v) => +v.toFixed(3),
      );
  });
  const list = [];
  scene.traverse((m) => {
    if (!m.isMesh || !(CORAL.test(m.name) || CORAL.test(m.parent?.name ?? '')))
      return;
    m.geometry.computeBoundingSphere();
    const c = m.geometry.boundingSphere.center
      .clone()
      .applyMatrix4(m.matrixWorld);
    list.push([
      m.name || m.parent.name,
      c.toArray().map((v) => +v.toFixed(1)),
      +m.geometry.boundingSphere.radius.toFixed(1),
      triangles(m.geometry),
      m.count ?? 1,
    ]);
  });
  for (const [view, pose] of Object.entries(VIEWS[name] ?? {})) {
    camera.position.fromArray(pose);
    camera.lookAt(pose[3], pose[4], pose[5]);
    // Reach the right detail level for this spot, however often a world re-sorts.
    world.reef?.resort?.(camera.position);
    const samples = [];
    for (let i = 0; i < 5; i++) {
      const ms = draw();
      if (i) samples.push(ms);
    }
    let coralTriangles = 0;
    scene.traverseVisible((m) => {
      if (
        m.isMesh &&
        (CORAL.test(m.name) || CORAL.test(m.parent?.name ?? '')) &&
        !(m.parent?.isLOD && !m.visible)
      )
        coralTriangles += triangles(m.geometry) * (m.count ?? 1);
    });
    views[view] = {
      samples,
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
      coralTriangles,
    };
    images[view] = renderer.domElement
      .toDataURL('image/jpeg', 0.93)
      .split(',')[1];
  }
  return {
    views,
    images,
    roots,
    meshes,
    list,
    memory: { ...renderer.info.memory },
  };
}
