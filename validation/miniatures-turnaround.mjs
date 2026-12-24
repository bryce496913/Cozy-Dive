/** Miniatures touch-up: every changed model from four sides, at rest and in each of its poses.
 *
 *   COZY_OUTPUT=/tmp/cozy-minis node validation/miniatures-turnaround.mjs
 *
 * Draws one row per model (or per pose), flat-lit and framed to the resting shape, so gaps, loose
 * parts and faults in a pose show. Needs the dev server. */
import fs from 'node:fs';
const { chromium } = await import(process.env.COZY_PLAYWRIGHT || 'playwright');
const output = process.env.COZY_OUTPUT || '/tmp/cozy-minis';
fs.mkdirSync(output, { recursive: true });
/** ONLY=Tiger_Shark,Batfish limits it to some models. */
const only = (process.env.ONLY ?? '').split(',').filter(Boolean),
  wanted = (name) => !only.length || only.includes(name);
/** [library, node, poses] */
const MODELS = [
  ['rareMinis', 'Pikachu_Nudibranch', ['', 'Stroke_Left']],
  ['reefMinis', 'Harlequin_Shrimp', ['', 'Stroke_Left']],
  ['reefMinis', 'Ghost_Pipefish', ['', 'Stroke_Left']],
  ['iceMinis', 'Glyptonotus_Antarcticus', ['', 'Stroke_Left']],
  ['kelpMinis', 'Red_Octopus', ['', 'Stroke_Left', 'Camouflage']],
  ['kelpMinis', 'Weedy_Seadragon', ['', 'Stroke_Left']],
  ['caveMinis', 'Wonderpus', ['', 'Stroke_Left', 'Burrow', 'Explore']],
  ['wreckExtras', 'Tiger_Shark', ['', 'Stroke_Left']],
  ['wreckExtras', 'Batfish', ['', 'Stroke_Left']],
].filter(([, name]) => wanted(name));
const SHAPES = [
  'salp',
  'shrimp',
  'combJelly',
  'christmasTreeWorm',
  'seaButterfly',
].filter(wanted);
const browser = await chromium.launch({
  executablePath: process.env.COZY_CHROMIUM || undefined,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
  ],
});
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const base = process.env.COZY_URL || 'http://127.0.0.1:5173';
  await page.route(base + '/', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<body></body>' }),
  );
  await page.goto(base);
  const { png, faults } = await page.evaluate(
    async ([models, shapes]) => {
      const served = await (
          await fetch('/src/creatures/lowPoly/CreatureArt.ts')
        ).text(),
        T = await import(/from "([^"]*\/three\.js[^"]*)"/.exec(served)[1]);
      const { AssetLoader } = await import('/src/assets/AssetLoader.ts');
      const renderer = new T.WebGLRenderer({ antialias: true });
      const loader = new AssetLoader(undefined, undefined, renderer),
        rows = [],
        faults = [];
      for (const [library, name, poses] of models) {
        const lease = await loader.acquire(library),
          source = lease.model.getObjectByName(name);
        for (const pose of poses) {
          const mesh = source.clone();
          mesh.position.set(0, 0, 0);
          if (pose) {
            const slot = mesh.morphTargetDictionary?.[pose];
            if (slot === undefined) faults.push(`${name}: no ${pose}`);
            else {
              mesh.morphTargetInfluences = mesh.morphTargetInfluences.map(
                (_, i) => (i === slot ? 1 : 0),
              );
            }
          }
          rows.push([mesh, `${name} ${pose}`]);
        }
      }
      const modules = await Promise.all(
        ['', 'B7', 'B8'].map(
          (n) => import(`/src/creatures/lowPoly/blender/smallMeshes${n}.ts`),
        ),
      );
      const { blenderGeometry } =
        await import('/src/creatures/lowPoly/blender/blenderGeometry.ts');
      for (const name of shapes) {
        const data = modules
          .flatMap((m) => Object.values(m))
          .map((v) => v?.[name])
          .find(Boolean);
        if (!data) {
          faults.push(`${name}: no mesh`);
          continue;
        }
        rows.push([
          new T.Mesh(
            blenderGeometry(data),
            new T.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.8,
              side: T.DoubleSide,
            }),
          ),
          name,
        ]);
      }
      const W = 300,
        H = 220,
        columns = 2,
        sheet = document.createElement('canvas');
      sheet.width = W * 4 * columns;
      sheet.height = H * Math.ceil(rows.length / columns);
      const g = sheet.getContext('2d');
      renderer.setSize(W, H);
      renderer.setClearColor('#a9c9cc');
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(30, W / H, 0.001, 50),
        sun = new T.DirectionalLight('#ffffff', 2.2);
      scene.add(new T.HemisphereLight('#ffffff', '#5a7078', 1.8), sun);
      sun.position.set(1, 2, 1.5);
      rows.forEach(([mesh, label], i) => {
        scene.add(mesh);
        const box = new T.Box3().setFromBufferAttribute(
            mesh.geometry.attributes.position,
          ),
          centre = box.getCenter(new T.Vector3()),
          reach = box.getSize(new T.Vector3()).length() * 1.75;
        [
          [1, 0.12, 0.05],
          [0.6, 0.4, 1],
          [0.02, 1, 0.01],
          [-0.7, 0.35, -1],
        ].forEach((d, k) => {
          camera.position
            .set(...d)
            .normalize()
            .multiplyScalar(reach)
            .add(centre);
          camera.lookAt(centre);
          renderer.render(scene, camera);
          const x = ((i % columns) * 4 + k) * W,
            y = Math.floor(i / columns) * H;
          g.drawImage(renderer.domElement, x, y);
        });
        g.fillStyle = '#10323c';
        g.font = '15px sans-serif';
        g.fillText(
          label,
          (i % columns) * 4 * W + 6,
          Math.floor(i / columns) * H + 16,
        );
        scene.remove(mesh);
      });
      return { png: sheet.toDataURL('image/png'), faults };
    },
    [MODELS, SHAPES],
  );
  fs.writeFileSync(
    `${output}/turnaround.png`,
    Buffer.from(png.split(',')[1], 'base64'),
  );
  console.log(JSON.stringify({ faults }));
  if (faults.length) process.exitCode = 1;
} finally {
  await browser.close();
}
