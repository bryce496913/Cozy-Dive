import * as THREE from 'three';
import {
  CORAL_PALETTES,
  coralGeometry,
  coralMaterial,
  type CoralFamily,
} from '../../environment/shared/CoralLibrary';
import { CORAL_SHAPES } from '../../environment/shared/coralMeshes';
import { createLightRig } from '../../rendering/atmosphere/lightRig';
import { WATER_PROFILES } from '../../config/waterProfiles';

/**
 * Pass 027A: development-only coral inspection showroom (not part of the game build).
 *
 *   /coral-showroom.html?view=library|palettes|far|garden&light=studio|aquarium
 *     &angle=three|front|side|top|close&mono=1
 *
 * library: every family (rows) by every designed shape (columns), near detail, first palette.
 * far: the same at the far detail level. palettes: each family's first shape in every palette.
 * garden: small mixed gardens. mono=1 draws everything in one neutral colour, so silhouettes
 * must read without colour. Neutral background, no fog, no caustics, no post-processing.
 */
const FAMILIES: CoralFamily[] = [
  'branching',
  'cauliflower',
  'massive',
  'brain',
  'plate',
  'sponge',
  'soft',
  'fan',
];
const q = new URLSearchParams(location.search),
  view = q.get('view') ?? 'library',
  light = q.get('light') ?? 'studio',
  angle = q.get('angle') ?? 'three',
  mono = q.get('mono') === '1';

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(light === 'studio' ? 0xb9bdc0 : 0x5d8f9c);
if (light === 'studio') {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f94, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-4, 8, 6);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6);
  fill.position.set(6, 3, -4);
  scene.add(key, fill);
} else {
  const rig = createLightRig(WATER_PROFILES.tank);
  scene.add(...rig.lights);
}
const material = coralMaterial(),
  monoMaterial = new THREE.MeshStandardMaterial({
    color: 0xd9d4cc,
    roughness: 0.8,
  });
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({
    color: light === 'studio' ? 0xc8ccce : 0xc9bc9c,
    roughness: 1,
  }),
);
scene.add(floor);

const place = (
  family: CoralFamily,
  x: number,
  z: number,
  opts: { shape?: number; variant?: number; detail?: 0 | 1; seed?: number },
  scale = 1,
  yaw = 0,
) => {
  const g = coralGeometry({
    family,
    seed: opts.seed ?? 1,
    shape: opts.shape,
    variant: opts.variant,
    detail: opts.detail ?? 1,
  });
  const m = new THREE.Mesh(g, mono ? monoMaterial : material);
  m.position.set(x, 0, z);
  m.scale.setScalar(scale);
  m.rotation.y = yaw;
  scene.add(m);
};

const gap = 2.1;
let cols = CORAL_SHAPES,
  rows = FAMILIES.length;
if (view === 'family') {
  // One family close up: near (top row), far (middle), and no colour (bottom).
  const f = (q.get('f') ?? 'branching') as CoralFamily;
  cols = CORAL_SHAPES;
  rows = 3;
  for (let s = 0; s < CORAL_SHAPES; s++) {
    place(f, s * gap, 0, { shape: s, variant: s % 4 });
    place(f, s * gap, gap, { shape: s, variant: s % 4, detail: 0 });
    const m = scene.children.length;
    place(f, s * gap, 2 * gap, { shape: s, variant: 0 });
    (scene.children[m] as THREE.Mesh).material = monoMaterial;
  }
} else if (view === 'library' || view === 'far')
  FAMILIES.forEach((f, r) => {
    for (let s = 0; s < CORAL_SHAPES; s++)
      place(f, s * gap, r * gap, {
        shape: s,
        variant: 0,
        detail: view === 'far' ? 0 : 1,
      });
  });
else if (view === 'palettes') {
  cols = 4;
  FAMILIES.forEach((f, r) => {
    for (let v = 0; v < CORAL_PALETTES[f].length; v++)
      place(f, v * gap, r * gap, { shape: 0, variant: v });
  });
} else {
  // Small mixed gardens: one dominant family, smaller supporting colonies, gaps between.
  cols = 3;
  rows = 2;
  const gardens: [CoralFamily, CoralFamily[]][] = [
    ['branching', ['cauliflower', 'massive', 'soft']],
    ['plate', ['brain', 'sponge', 'fan']],
    ['massive', ['brain', 'soft', 'branching']],
    ['sponge', ['massive', 'fan', 'cauliflower']],
    ['fan', ['soft', 'brain', 'plate']],
    ['brain', ['cauliflower', 'sponge', 'massive']],
  ];
  gardens.forEach(([main, others], i) => {
    const cx = (i % 3) * 4.2,
      cz = Math.floor(i / 3) * 4.2,
      palette = i % 4;
    place(main, cx, cz, { shape: i % 3, variant: palette, seed: i }, 1.3, i);
    others.forEach((f, k) => {
      const a = k * 2.1 + i,
        d = 1.15 + (k % 2) * 0.35;
      place(
        f,
        cx + Math.cos(a) * d,
        cz + Math.sin(a) * d,
        { shape: (i + k) % 3, variant: (palette + k) % 4, seed: i * 7 + k },
        0.55 + 0.15 * (k % 3),
        a,
      );
    });
  });
}

const w = (cols - 1) * (view === 'garden' ? 4.2 : gap),
  d = (rows - 1) * (view === 'garden' ? 4.2 : gap),
  centre = new THREE.Vector3(w / 2, 0.45, d / 2),
  span = Math.max(w, d) + 3;
const camera = new THREE.PerspectiveCamera(
  32,
  innerWidth / innerHeight,
  0.1,
  200,
);
const dir =
  {
    three: new THREE.Vector3(0.75, 0.62, 1),
    front: new THREE.Vector3(0, 0.18, 1),
    side: new THREE.Vector3(1, 0.18, 0),
    top: new THREE.Vector3(0.001, 1, 0.02),
    close: new THREE.Vector3(0.6, 0.35, 1),
  }[angle as 'three'] ?? new THREE.Vector3(0.75, 0.62, 1);
const distance =
  (angle === 'close' ? 0.55 : view === 'family' ? 0.95 : 1.05) * span;
camera.position.copy(centre).addScaledVector(dir.normalize(), distance);
camera.lookAt(centre);
renderer.render(scene, camera);

const nav = document.getElementById('nav')!;
for (const [label, params] of [
  ['library', 'view=library'],
  ['far', 'view=far'],
  ['palettes', 'view=palettes'],
  ['garden', 'view=garden'],
  ['aquarium light', `view=${view}&light=aquarium`],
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
