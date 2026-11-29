/* Creature remake: Draco-compress Blender exports with the repository settings (tools/art/pass017).
 *   node tools/art/lowpoly/draco_glb.mjs <file.glb> [...] */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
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
  await io.write(f, doc);
  console.log('draco', f);
}
