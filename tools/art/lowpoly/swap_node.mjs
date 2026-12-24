/* Creature remake: replace named nodes' meshes in a shipped GLB library with the same-named nodes
 * of a freshly authored GLB (geometry, vertex colours, morph targets), keeping each node's place
 * and transform in the library. The replaced node gets a new untextured vertex-colour material
 * (`<Node>_LowPoly`); everything else in the library is kept as it is.
 *
 *   node tools/art/lowpoly/swap_node.mjs <authored.glb> <library.glb> <Node> [<Node> ...]
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

const [source, target, ...names] = process.argv.slice(2);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });
const from = await io.read(source),
  doc = await io.read(target),
  buffer = doc.getRoot().listBuffers()[0];
const copy = (accessor) =>
  doc
    .createAccessor()
    .setArray(accessor.getArray().slice())
    .setType(accessor.getType())
    .setNormalized(accessor.getNormalized())
    .setSparse(accessor.getSparse())
    .setBuffer(buffer);
const draco_ = doc
  .getRoot()
  .listExtensionsUsed()
  .some((e) => e.extensionName === 'KHR_draco_mesh_compression');
for (const name of names) {
  const src = from
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === name),
    dst = doc
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === name);
  if (!src?.getMesh() || !dst?.getMesh())
    throw Error(`${name}: missing in source or target`);
  const sp = src.getMesh().listPrimitives()[0],
    mesh = doc.createMesh(name),
    prim = doc.createPrimitive();
  for (const semantic of sp.listSemantics())
    prim.setAttribute(semantic, copy(sp.getAttribute(semantic)));
  if (sp.getIndices()) prim.setIndices(copy(sp.getIndices()));
  for (const t of sp.listTargets()) {
    const target = doc.createPrimitiveTarget(t.getName());
    for (const semantic of t.listSemantics())
      target.setAttribute(semantic, copy(t.getAttribute(semantic)));
    prim.addTarget(target);
  }
  const material = doc
    .createMaterial(`${name}_LowPoly`)
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(0.8)
    .setMetallicFactor(0);
  prim.setMaterial(material);
  mesh
    .addPrimitive(prim)
    .setExtras(src.getMesh().getExtras())
    .setWeights(
      src.getMesh().getWeights().length
        ? src.getMesh().getWeights()
        : sp.listTargets().map(() => 0),
    );
  dst.setMesh(mesh);
  console.log(
    `${name}: ${sp.getAttribute('POSITION').getCount()} vertices, ${sp.listTargets().length} morphs`,
  );
}
await doc.transform(
  prune({
    propertyTypes: ['Mesh', 'Material', 'Texture'],
    keepAttributes: true,
    keepLeaves: true,
  }),
  // Only now are the replaced meshes' own arrays unused; pruned together, they stayed in the file.
  prune({
    propertyTypes: ['Accessor'],
    keepAttributes: true,
    keepLeaves: true,
  }),
  ...(draco_
    ? [
        draco({
          method: 'edgebreaker',
          quantizePosition: 16,
          quantizeNormal: 10,
          quantizeTexcoord: 14,
          quantizeColor: 8,
          quantizeGeneric: 12,
        }),
      ]
    : []),
);
await io.write(target, doc);
