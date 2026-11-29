import * as THREE from 'three';
import {
  ROCK_LIBRARY_FAMILIES,
  ROCK_LIBRARY_VARIANTS,
  ROCK_PALETTES,
  rockLibraryGeometry,
  type RockLibraryFamily,
  type RockPalette,
} from '../../environment/shared/RockLibrary';
import {
  coralGeometry,
  coralMaterial,
  type CoralFamily,
} from '../../environment/shared/CoralLibrary';
import { plantGeometry } from '../../environment/shared/VegetationLibrary';
import { createRockGeometry } from '../../environment/RockGeometry';
import { createLightRig } from '../../rendering/atmosphere/lightRig';
import { WATER_PROFILES } from '../../config/waterProfiles';

/**
 * Pass 027B: development-only rock and geology showroom (not part of the game build), built like
 * the Pass 027A coral showroom.
 *
 *   /rock-showroom.html?view=library|far|palettes|benchmark|reef|runtime
 *     &light=studio|aquarium&angle=three|front|side|top|close&mono=1&palette=tank
 *
 * library: every family (rows) by every variant (columns), near tier. far: the same, far tier.
 * palettes: one stone per family in every world palette. benchmark: the pass's five quality-gate
 * assets. reef: an integrated reef foundation with the approved coral, supporting stones,
 * vegetation and open sand. runtime: the game's code-built rocks (createRockGeometry, families
 * 0-6) as the worlds draw them. Neutral background, no fog, no caustics, no post-processing.
 */
const q = new URLSearchParams(location.search),
  view = q.get('view') ?? 'library',
  light = q.get('light') ?? 'studio',
  angle = q.get('angle') ?? 'three',
  mono = q.get('mono') === '1',
  palette = (q.get('palette') ?? 'tank') as RockPalette;

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(light === 'studio' ? 0xd2d4d6 : 0x5d8f9c);
if (light === 'studio') {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f94, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-4, 8, 6);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55);
  fill.position.set(6, 3, -4);
  scene.add(key, fill);
} else {
  const rig = createLightRig(WATER_PROFILES.tank);
  scene.add(...rig.lights);
}
const stone = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
  }),
  monoMaterial = new THREE.MeshStandardMaterial({
    color: 0xc9c6bf,
    roughness: 0.9,
  }),
  coral = coralMaterial(),
  plants = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({
    color: light === 'studio' ? 0xdcdedf : 0xd1c8b5,
    roughness: 1,
  }),
);
scene.add(floor);

const add = (
  g: THREE.BufferGeometry,
  m: THREE.Material,
  x: number,
  z: number,
  scale = 1,
  yaw = 0,
  y = 0,
) => {
  const mesh = new THREE.Mesh(g, mono && m !== plants ? monoMaterial : m);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(scale);
  mesh.rotation.y = yaw;
  scene.add(mesh);
  return mesh;
};
const rock = (
  family: RockLibraryFamily,
  variant: number,
  x: number,
  z: number,
  opts: {
    detail?: 0 | 1;
    palette?: RockPalette;
    scale?: number;
    yaw?: number;
  } = {},
) =>
  add(
    rockLibraryGeometry({
      family,
      variant,
      detail: opts.detail ?? 1,
      palette: opts.palette ?? palette,
    }),
    stone,
    x,
    z,
    opts.scale ?? 1,
    opts.yaw ?? 0,
  );
const colony = (
  family: CoralFamily,
  x: number,
  y: number,
  z: number,
  scale: number,
  seed: number,
) =>
  add(
    coralGeometry({ family, seed, variant: seed % 4 }),
    coral,
    x,
    z,
    scale,
    seed,
    y,
  );

/** A code-built rock (centred on its envelope) lifted to rest on the floor. */
const seated = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.translate(0, -g.boundingBox!.min.y, 0);
};

/** Height of the meshes under (x, z): rays straight down onto the scene's rocks. */
const ray = new THREE.Raycaster();
const surface = (targets: THREE.Object3D[], x: number, z: number): number => {
  ray.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));
  const hit = ray.intersectObjects(targets, false)[0];
  return hit ? hit.point.y : 0;
};

const gap = 3.2;
let cols: number = ROCK_LIBRARY_VARIANTS,
  rows: number = ROCK_LIBRARY_FAMILIES.length,
  spacing = gap;
if (view === 'family') {
  // One family close up: near (front row), far (middle) and no colour (back).
  const f = (q.get('f') ?? 'rounded') as RockLibraryFamily;
  rows = 3;
  spacing = f === 'wall' || f === 'arch' ? 5 : gap;
  for (let v = 0; v < ROCK_LIBRARY_VARIANTS; v++) {
    rock(f, v, v * spacing, 2 * spacing);
    rock(f, v, v * spacing, spacing, { detail: 0 });
    rock(f, v, v * spacing, 0).material = monoMaterial;
  }
} else if (view === 'library' || view === 'far')
  ROCK_LIBRARY_FAMILIES.forEach((f, r) => {
    for (let v = 0; v < ROCK_LIBRARY_VARIANTS; v++)
      rock(f, v, v * gap, r * gap, { detail: view === 'far' ? 0 : 1 });
  });
else if (view === 'palettes') {
  const worlds = Object.keys(ROCK_PALETTES) as RockPalette[];
  cols = worlds.length;
  rows = 4;
  (['rounded', 'layered', 'mound', 'pillar'] as const).forEach((f, r) =>
    worlds.forEach((w, c) => rock(f, r, c * gap, r * gap, { palette: w })),
  );
} else if (view === 'benchmark') {
  // The pass's quality gate: boulder, coral-bearing foundation, layered shelf, cluster, cave wall.
  cols = 5;
  rows = 1;
  spacing = 4;
  rock('rounded', 0, 0, 0, { scale: 1.1 });
  const mound = rock('mound', 1, 4, 0);
  scene.updateMatrixWorld(true);
  (
    [
      ['branching', -0.45, -0.15, 1.1, 3],
      ['massive', 0.55, 0.3, 0.8, 5],
      ['soft', 0.05, 0.6, 0.8, 7],
    ] as const
  ).forEach(([f, dx, dz, s, seed]) =>
    colony(f, 4 + dx, surface([mound], 4 + dx, dz) - 0.04, dz, s, seed),
  );
  rock('shelf', 2, 8, 0, { scale: 1.1 });
  // A natural cluster: one primary mass, smaller supporting stones against its foot.
  rock('chiselled', 1, 12, 0, { scale: 0.95 });
  rock('boulder', 2, 12.95, 0.55, { scale: 0.45, yaw: 1.3 });
  rock('pebble', 0, 11.2, 0.75, { scale: 0.42, yaw: 0.4 });
  rock('rounded', 3, 11.05, -0.55, { scale: 0.5, yaw: 2.2 });
  rock('wall', 0, 16.2, -0.4, { scale: 0.75 });
} else if (view === 'reef') {
  // Integrated preview: a rounded reef foundation with approved coral, supporting stones,
  // vegetation and open sand, and some bare stone left visible.
  cols = 3;
  rows = 2;
  spacing = 2.4;
  const main = rock('mound', 0, 0, 0, { scale: 1.6 }),
    side = rock('boulder', 1, 2.7, 0.9, { scale: 0.9, yaw: 0.8 }),
    shelf = rock('shelf', 3, -2.2, 1.4, { scale: 0.85, yaw: -0.6 });
  rock('pebble', 1, 1.3, 2.3, { scale: 0.35 });
  rock('pebble', 2, -0.9, 2.6, { scale: 0.3, yaw: 1 });
  rock('rounded', 2, 3.6, -1.2, { scale: 0.55 });
  scene.updateMatrixWorld(true);
  const on = [main, side, shelf];
  (
    [
      ['branching', -0.6, -0.3, 0.8, 1],
      ['cauliflower', 0.6, 0.4, 0.55, 2],
      ['brain', -0.1, 0.9, 0.45, 3],
      ['sponge', 0.9, -0.6, 0.6, 4],
      ['soft', -1.0, 0.6, 0.5, 5],
      ['plate', -2.2, 1.4, 0.65, 6],
      ['fan', 2.7, 0.7, 0.55, 7],
      ['massive', 2.9, 1.2, 0.35, 8],
    ] as const
  ).forEach(([f, x, z, s, seed]) =>
    colony(f, x, surface(on, x, z) - 0.04, z, s, seed),
  );
  (
    [
      ['seagrass', 1.6, 2.9],
      ['seagrassShort', 2.1, 2.6],
      ['caulerpa', -1.6, 2.6],
      ['redAlga', 3.6, 0.2],
      ['halimeda', -2.9, 0.2],
    ] as const
  ).forEach(([k, x, z], i) =>
    add(plantGeometry(k, 40 + i), plants, x, z, 0.8, i),
  );
} else if (view === 'runtime') {
  // The game's code-built rocks after this pass (families 0-6, four seeds each).
  rows = 7;
  for (let f = 0; f < 7; f++)
    for (let s = 0; s < 4; s++)
      add(
        seated(createRockGeometry(5100 + s * 97 + f * 13, f, 2)),
        new THREE.MeshStandardMaterial({
          color: 0xc6bfae,
          vertexColors: true,
          roughness: 0.9,
        }),
        s * gap,
        f * gap,
      );
}

const w = (cols - 1) * spacing,
  d = (rows - 1) * spacing,
  centre = new THREE.Vector3(w / 2, 0.6, d / 2),
  span = Math.max(w, d) + 4;
const camera = new THREE.PerspectiveCamera(
  32,
  innerWidth / innerHeight,
  0.1,
  200,
);
const dir =
  {
    three:
      view === 'benchmark'
        ? new THREE.Vector3(0.15, 0.5, 1)
        : new THREE.Vector3(0.75, 0.62, 1),
    front: new THREE.Vector3(0, 0.16, 1),
    side: new THREE.Vector3(1, 0.16, 0),
    top: new THREE.Vector3(0.001, 1, 0.02),
    close: new THREE.Vector3(0.6, 0.35, 1),
  }[angle as 'three'] ?? new THREE.Vector3(0.75, 0.62, 1);
const distance =
  (angle === 'close'
    ? 0.5
    : view === 'family'
      ? 0.62
      : view === 'benchmark'
        ? 1.15
        : 1.0) * span;
camera.position.copy(centre).addScaledVector(dir.normalize(), distance);
camera.lookAt(centre);
renderer.render(scene, camera);

const nav = document.getElementById('nav')!;
for (const [label, params] of [
  ['library', 'view=library'],
  ...ROCK_LIBRARY_FAMILIES.map((f) => [f, `view=family&f=${f}`]),
  ['far', 'view=far'],
  ['palettes', 'view=palettes'],
  ['benchmark', 'view=benchmark'],
  ['reef', 'view=reef'],
  ['runtime', 'view=runtime'],
  ['underwater light', `view=${view}&light=aquarium`],
  ['no colour', `view=${view}&mono=1`],
  ['front', `view=${view}&angle=front`],
  ['side', `view=${view}&angle=side`],
  ['top', `view=${view}&angle=top`],
  ['close', `view=${view}&angle=close`],
]) {
  const a = document.createElement('a');
  a.href = `?${params}`;
  a.textContent = label;
  nav.append(a);
}
(window as unknown as { __showroomReady: boolean }).__showroomReady = true;
