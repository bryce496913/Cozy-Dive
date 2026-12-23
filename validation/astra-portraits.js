// Local inspection only. Stage the canonical models in the player's aquarium
// camera, keeping live environment lighting, water, renderer and HUD.
import * as THREE from 'three';
import { CORE_FISH } from '../src/fish/lowPoly/designs';
import { LARGE_CREATURE_IDS } from '../src/creatures/lowPoly/designs';
import { DENSE_WATER_FOG } from '../src/config/waterVisibility';
import { creatureStroke } from '../src/environment/creatureStroke';
import { distantCreature } from '../src/rendering/CreatureDetail';

export async function prepare() {
  const a = window.audit,
    w = a.world,
    camera = w.camera,
    loader = w.authored.loader;
  const groups = { fish: [], large: [], small: [] },
    totals = [];
  const minis = [
    'rareMinis',
    'reefMinis',
    'kelpMinis',
    'iceMinis',
    'caveMinis',
    'wreckMinis',
  ];
  const triangles = (g) => (g.index?.count ?? g.attributes.position.count) / 3;
  const morphBytes = (g) =>
    g.morphAttributes.position?.reduce((n, p) => n + p.array.byteLength, 0) ??
    0;
  const leases = [];
  for (const [kind, ids] of Object.entries({
    fish: Object.values(CORE_FISH).map((d) => d.asset),
    large: LARGE_CREATURE_IDS,
    small: minis,
  })) {
    for (const id of ids) {
      const lease = await loader.acquire(id);
      leases.push(lease);
      const model = lease.model;
      model.traverse((o) => {
        if (!o.isMesh || (kind !== 'small' && o.name !== 'Body')) return;
        const g = o.geometry;
        const proxy = kind === 'small' ? distantCreature(g, 32) : null;
        const far = proxy ?? model.getObjectByName('Body_LOD1')?.geometry ?? g;
        const name = kind === 'small' ? o.name : id;
        const entry = {
          name,
          triangles: triangles(g),
          distant: triangles(far),
          morphBytes: morphBytes(g),
          distantBytes: morphBytes(far),
        };
        totals.push({ ...entry, kind });
        groups[kind].push({ name, o, far });
      });
    }
  }
  const stage = new THREE.Group();
  w.scene.add(stage);
  camera.position.set(0, 7, 9);
  camera.rotation.set(0, 0, 0);
  const normalFog = w.scene.fog.density;
  window.portraits = (kind, page, distant) => {
    stage.clear();
    const distance = distant ? 7 : 1.6;
    w.scene.fog.density = distant ? DENSE_WATER_FOG : normalFog;
    const height =
        distance * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
      width = height * camera.aspect;
    const entries = groups[kind].slice(page * 12, page * 12 + 12);
    entries.forEach(({ o, far }, i) => {
      const mesh = o.clone();
      if (distant) mesh.geometry = far;
      mesh.position.setScalar(0);
      mesh.scale.setScalar(1);
      mesh.rotation.set(
        kind === 'small' ? 0.55 : 0.28,
        distant ? -0.4 : -0.13,
        0,
      );
      const k = mesh.morphTargetDictionary;
      if (k?.Stroke_Left !== undefined && k.Stroke_Right !== undefined)
        creatureStroke(
          mesh,
          { left: k.Stroke_Left, right: k.Stroke_Right },
          a.ui.photoMode ? -0.6 : 0.6,
          0.7,
        );
      const b = new THREE.Box3().setFromObject(mesh, true);
      const size = b.getSize(new THREE.Vector3());
      // Allow for perspective at the outer corners and near wing tips.
      const scale = Math.min(
        (width * 0.202) / (size.x + (size.z * width * 0.36) / distance),
        (height * 0.255) / (size.y + (size.z * height * 0.35) / distance),
      );
      mesh.position
        .copy(camera.position)
        .add(
          new THREE.Vector3(
            (width * ((i % 4) - 1.5)) / 4,
            (height * (1 - Math.floor(i / 4))) / 3,
            -distance,
          ),
        )
        .addScaledVector(b.getCenter(new THREE.Vector3()), -scale);
      mesh.scale.setScalar(scale);
      stage.add(mesh);
    });
    w.renderer.render(w.scene, camera);
    return entries.map((e) => e.name);
  };
  window.releasePortraits = () => {
    stage.removeFromParent();
    for (const { o, far } of groups.small)
      if (o.geometry !== far) far.dispose();
    leases.forEach((l) => l.release());
    w.scene.fog.density = normalFog;
  };
  return totals;
}
