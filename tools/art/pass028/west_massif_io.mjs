/* Pass 028 (polish): export / import the aquarium West Massif's rock mesh for its Blender remesh.
 *
 *   node tools/art/pass028/west_massif_io.mjs export <out.json>
 *   node tools/art/pass028/west_massif_io.mjs import <in.json>
 *
 * `export` writes the full-detail node's positions, normals, colours, UVs and indices (decoded).
 * `import` replaces the geometry of Habitat_Rock_WestMassif and its _LOD1/_LOD2 nodes (LOD0 and
 * LOD1 from `lod0`, LOD2 from `lod2`) and re-encodes reef-habitat.glb with the Draco settings it
 * shipped with. Every other node is left as decoded.
 */
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

// The original; the game's copy is made from it by tools/art/lowpoly/trim_libraries.mjs.
const FILE = 'tools/art/legacy/reef-habitat.glb';
const [mode, path] = process.argv.slice(2);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });
const doc = await io.read(FILE);
const node = (name) =>
  doc
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === name);
const prim = (name) => node(name).getMesh().listPrimitives()[0];
const attrs = ['POSITION', 'NORMAL', 'COLOR_0', 'TEXCOORD_0'];

if (mode === 'export') {
  const p = prim('Habitat_Rock_WestMassif'),
    out = { indices: Array.from(p.getIndices().getArray()) };
  for (const a of attrs) {
    const acc = p.getAttribute(a);
    out[a] = { size: acc.getElementSize(), data: Array.from(acc.getArray()) };
  }
  fs.writeFileSync(path, JSON.stringify(out));
  console.log('exported', out.POSITION.data.length / 3, 'vertices');
} else if (mode === 'import') {
  const src = JSON.parse(fs.readFileSync(path, 'utf8'));
  for (const [name, key] of [
    ['Habitat_Rock_WestMassif', 'lod0'],
    ['Habitat_Rock_WestMassif_LOD1', 'lod0'],
    ['Habitat_Rock_WestMassif_LOD2', 'lod2'],
  ]) {
    const p = prim(name),
      m = src[key];
    for (const a of attrs) {
      const acc = p.getAttribute(a),
        Ctor = acc.getArray().constructor;
      acc.setArray(new Ctor(m[a]));
    }
    const idx = p.getIndices(),
      count = m.POSITION.length / 3;
    idx.setArray(
      count > 65535 ? new Uint32Array(m.indices) : new Uint16Array(m.indices),
    );
    console.log(name, count, 'vertices', m.indices.length / 3, 'triangles');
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
  console.log('wrote', FILE);
}
