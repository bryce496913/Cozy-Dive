/* Miniatures touch-up: thin out the four heaviest miniatures. Whole vertices are dropped, never
 * moved, so every pose (morph target) and colour that remains is the original's; colour, shading
 * and pose differences all count as error, so markings, eyes and moving joints keep their detail.
 *
 *   node tools/art/lowpoly/simplify_minis.mjs
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, draco, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier } from 'meshoptimizer';

const TARGETS = {
  'ice-minis': { Glyptonotus_Antarcticus: 6200 },
  'kelp-minis': { Red_Octopus: 4400, Weedy_Seadragon: 3600 },
  'cave-minis': { Wonderpus: 4400 },
};
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });
await MeshoptSimplifier.ready;
for (const [file, nodes] of Object.entries(TARGETS)) {
  const path = `public/assets/models/creatures/${file}.glb`,
    doc = await io.read(path);
  let changed = false;
  for (const [name, target] of Object.entries(nodes)) {
    const prim = doc
        .getRoot()
        .listNodes()
        .find((n) => n.getName() === name)
        .getMesh()
        .listPrimitives()[0],
      count = prim.getAttribute('POSITION').getCount(),
      positions = new Float32Array(count * 3),
      e = [];
    if (prim.getIndices().getCount() / 3 <= target * 1.1) continue;
    for (let i = 0; i < count; i++)
      positions.set(prim.getAttribute('POSITION').getElement(i, e), i * 3);
    let extent = 0;
    for (let k = 0; k < 3; k++) {
      let lo = Infinity,
        hi = -Infinity;
      for (let i = k; i < positions.length; i += 3) {
        lo = Math.min(lo, positions[i]);
        hi = Math.max(hi, positions[i]);
      }
      extent = Math.max(extent, hi - lo);
    }
    // [accessor, scale]: what else must be kept, besides the shape at rest.
    const kept = [
        [prim.getAttribute('NORMAL'), 0.25],
        [prim.getAttribute('COLOR_0'), 0.6],
        ...prim
          .listTargets()
          .map((t) => [t.getAttribute('POSITION'), 1 / extent]),
      ].filter(([a]) => a),
      stride = kept.length * 3,
      attributes = new Float32Array(count * stride);
    kept.forEach(([accessor, scale], j) => {
      for (let i = 0; i < count; i++) {
        accessor.getElement(i, e);
        for (let k = 0; k < 3; k++)
          attributes[i * stride + j * 3 + k] = e[k] * scale;
      }
    });
    const before = prim.getIndices().getCount() / 3,
      [index, error] = MeshoptSimplifier.simplifyWithAttributes(
        new Uint32Array(prim.getIndices().getArray()),
        positions,
        3,
        attributes,
        stride,
        new Array(stride).fill(1),
        null,
        target * 3,
        0.05,
      );
    prim.setIndices(prim.getIndices().clone().setArray(index));
    compactPrimitive(prim);
    changed = true;
    console.log(
      `${name}: ${before} -> ${index.length / 3} triangles, error ${error.toFixed(4)}`,
    );
  }
  if (!changed) continue;
  await doc.transform(
    prune({
      propertyTypes: ['Accessor'],
      keepAttributes: true,
      keepLeaves: true,
    }),
    draco({
      method: 'edgebreaker',
      quantizePosition: 16,
      quantizeNormal: 10,
      quantizeTexcoord: 14,
      quantizeColor: 8,
      quantizeGeneric: 12,
    }),
  );
  await io.write(path, doc);
}
