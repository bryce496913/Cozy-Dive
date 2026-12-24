/* Miniatures touch-up: the three dorids' gill plumes stood about 2 cm clear of their backs. Each
 * plume is moved down to root just under the skin. Run once after facet_nudibranchs.mjs.
 *
 *   node tools/art/lowpoly/props/seat_nudibranch_gills.mjs
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

const FILE = 'public/assets/models/creatures/nudibranchs.glb';
/** How far a plume's root sinks into the skin, in metres. */
const SINK = 0.004;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });
const doc = await io.read(FILE);
for (const node of doc.getRoot().listNodes()) {
  if (!/^Nudibranch_[235]$/.test(node.getName())) continue;
  const prim = node.getMesh().listPrimitives()[0],
    pos = prim.getAttribute('POSITION').clone(),
    index = prim.getIndices(),
    at = (k) => pos.getElement(index ? index.getScalar(k) : k, []),
    count = index ? index.getCount() : pos.getCount();
  // The plume is everything behind the feelers that stands above the body's own height there.
  const gill = (p) => p[1] > 0.056 && p[2] < -0.07 && Math.abs(p[0]) < 0.04;
  let root = Infinity,
    centre = [0, 0],
    n = 0;
  for (let k = 0; k < count; k++) {
    const p = at(k);
    if (gill(p)) root = Math.min(root, p[1]);
  }
  for (let k = 0; k < count; k++) {
    const p = at(k);
    if (gill(p) && p[1] < root + 0.004) {
      centre = [centre[0] + p[0], centre[1] + p[2]];
      n++;
    }
  }
  centre = centre.map((v) => v / n);
  // The skin beneath the plume's root: the highest body facet over that point.
  let skin = -Infinity;
  for (let k = 0; k < count; k += 3) {
    const [a, b, c] = [at(k), at(k + 1), at(k + 2)];
    if ([a, b, c].some(gill)) continue;
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-12) continue;
    const u =
        ((b[2] - c[2]) * (centre[0] - c[0]) +
          (c[0] - b[0]) * (centre[1] - c[2])) /
        d,
      v =
        ((c[2] - a[2]) * (centre[0] - c[0]) +
          (a[0] - c[0]) * (centre[1] - c[2])) /
        d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    skin = Math.max(skin, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
  }
  const drop = root - (skin - SINK);
  if (!(drop > 0.005 && drop < 0.06)) {
    console.log(`${node.getName()}: already seated (${drop.toFixed(4)})`);
    continue;
  }
  for (let i = 0; i < pos.getCount(); i++) {
    const p = pos.getElement(i, []);
    if (gill(p)) pos.setElement(i, [p[0], p[1] - drop, p[2]]);
  }
  prim.getAttribute('POSITION').dispose();
  prim.setAttribute('POSITION', pos);
  console.log(
    `${node.getName()}: plume lowered ${(drop * 1000).toFixed(1)} mm`,
  );
}
await doc.transform(
  draco({
    method: 'edgebreaker',
    quantizePosition: 16,
    quantizeNormal: 10,
    quantizeTexcoord: 14,
    quantizeColor: 8,
    quantizeGeneric: 12,
  }),
);
await io.write(FILE, doc);
