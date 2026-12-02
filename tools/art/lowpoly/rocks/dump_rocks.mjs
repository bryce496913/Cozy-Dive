/* Pass 024: dump the visible rock meshes of the shipped GLBs (positions and triangles, Draco
 * decoded) for re-authoring in Blender.
 *
 *   node tools/art/lowpoly/rocks/dump_rocks.mjs <out-dir>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

export const ROCK_FILES = {
  'reef/reef-environment.glb': /^Rock_\d+$/,
  'reef/reef-benchmark.glb': /^Reef_(Ridge|Bommie)$/,
  'reef/reef-habitat.glb': /^Habitat_Rock_[A-Za-z]+$/,
  'reef/reef-outer.glb': /^OuterRock_\d+$/,
  'reef/geology.glb': /^(CavePillar|CaveRock|KelpRock)_\d+$/,
};
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
  });
const index = [];
for (const [file, pattern] of Object.entries(ROCK_FILES)) {
  const doc = await io.read(path.join('public/assets/models', file));
  for (const node of doc.getRoot().listNodes()) {
    if (!pattern.test(node.getName()) || !node.getMesh()) continue;
    const prim = node.getMesh().listPrimitives()[0],
      pos = Array.from(prim.getAttribute('POSITION').getArray()),
      idx = prim.getIndices()
        ? Array.from(prim.getIndices().getArray())
        : pos.map((_, i) => i).filter((i) => i < pos.length / 3);
    const name = node.getName(),
      lods = doc
        .getRoot()
        .listNodes()
        .filter((n) => n.getName().startsWith(`${name}_LOD`))
        .map((n) => [
          n.getName(),
          n.getMesh().listPrimitives()[0].getIndices()?.getCount() / 3,
        ]);
    writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ pos, idx }));
    index.push({ file, name, triangles: idx.length / 3, lods });
  }
}
writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
console.log(
  index
    .map((r) => `${r.name} ${r.triangles} ${JSON.stringify(r.lods)}`)
    .join('\n'),
);
