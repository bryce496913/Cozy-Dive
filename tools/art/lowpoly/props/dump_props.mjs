/* Pass 025: dump the visible tank decoration meshes of reef-props.glb (positions, triangles and
 * their material) for re-authoring in Blender. Collider and dynamic proxies are left alone.
 *
 *   node tools/art/lowpoly/props/dump_props.mjs <out-dir>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

export const PROPS_FILE = 'ornaments/reef-props.glb';
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
  });
const doc = await io.read(path.join('public/assets/models', PROPS_FILE));
const index = [];
for (const node of doc.getRoot().listNodes()) {
  const name = node.getName();
  if (!node.getMesh() || /^(COLLIDER|DYNAMIC)_/.test(name)) continue;
  const prim = node.getMesh().listPrimitives()[0],
    pos = Array.from(prim.getAttribute('POSITION').getArray()),
    idx = Array.from(prim.getIndices().getArray());
  writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ pos, idx }));
  index.push({
    name,
    material: prim.getMaterial()?.getName() ?? '',
    triangles: idx.length / 3,
    lods: [],
  });
}
writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
console.log(
  index.map((r) => `${r.name} ${r.material} ${r.triangles}`).join('\n'),
);
