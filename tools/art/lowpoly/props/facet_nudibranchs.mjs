/* Pass 028: the tank's five nudibranchs (creatures/nudibranchs.glb) were the last visible Pass 015
 * photographic-texture creatures. Re-authored here as faceted low-poly slugs from their own colour
 * regions: welded and simplified to a designed facet budget (meshoptimizer), un-welded so every
 * facet is flat, each facet coloured by its corners' mean vertex colour stepped to clean blocks,
 * and the skin's image maps removed. Node names, the crawl poses (driven at runtime) and bounds
 * are kept.
 *
 *   node tools/art/lowpoly/props/facet_nudibranchs.mjs
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  draco,
  prune,
  simplifyPrimitive,
  unweldPrimitive,
  weld,
} from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier } from 'meshoptimizer';

const FILE = 'public/assets/models/creatures/nudibranchs.glb';
const TARGET_TRIANGLES = 900;
const STEPS = 10;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });
await MeshoptSimplifier.ready;
const doc = await io.read(FILE);
await doc.transform(weld());
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || !/^Nudibranch_\d$/.test(node.getName())) continue;
  for (const prim of mesh.listPrimitives()) {
    const before = prim.getIndices().getCount() / 3;
    simplifyPrimitive(prim, {
      simplifier: MeshoptSimplifier,
      ratio: TARGET_TRIANGLES / before,
      error: 0.01,
    });
    unweldPrimitive(prim);
    const pos = prim.getAttribute('POSITION'),
      col = prim.getAttribute('COLOR_0'),
      n = pos.getCount(),
      normal = new Float32Array(n * 3),
      colour = new Float32Array(n * 3),
      a = [],
      b = [],
      c = [],
      ca = [],
      cb = [],
      cc = [];
    for (let t = 0; t < n; t += 3) {
      pos.getElement(t, a);
      pos.getElement(t + 1, b);
      pos.getElement(t + 2, c);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        x = [
          u[1] * w[2] - u[2] * w[1],
          u[2] * w[0] - u[0] * w[2],
          u[0] * w[1] - u[1] * w[0],
        ],
        l = Math.hypot(...x) || 1;
      col.getElement(t, ca);
      col.getElement(t + 1, cb);
      col.getElement(t + 2, cc);
      const mean = [0, 1, 2].map(
        (k) => Math.round(((ca[k] + cb[k] + cc[k]) / 3) * STEPS) / STEPS,
      );
      for (let j = 0; j < 3; j++) {
        normal.set(
          x.map((v) => v / l),
          (t + j) * 3,
        );
        colour.set(mean, (t + j) * 3);
      }
    }
    const buffer = doc.getRoot().listBuffers()[0];
    prim
      .setAttribute(
        'NORMAL',
        doc.createAccessor().setType('VEC3').setArray(normal).setBuffer(buffer),
      )
      .setAttribute(
        'COLOR_0',
        doc.createAccessor().setType('VEC3').setArray(colour).setBuffer(buffer),
      );
    const m = prim.getMaterial();
    if (m)
      m.setBaseColorTexture(null)
        .setNormalTexture(null)
        .setMetallicRoughnessTexture(null)
        .setOcclusionTexture(null)
        .setBaseColorFactor([1, 1, 1, 1])
        .setMetallicFactor(0)
        .setRoughnessFactor(0.7);
    console.log(`${node.getName()}: ${before} -> ${n / 3} faceted triangles`);
  }
}
await doc.transform(
  prune({
    propertyTypes: ['Accessor', 'Texture'],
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
await io.write(FILE, doc);
