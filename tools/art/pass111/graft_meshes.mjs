/* Astra A11: put named nodes' meshes from one GLB into another, leaving the rest byte for byte.
 *
 *   node tools/art/pass111/graft_meshes.mjs <kept.glb> <changed.glb> <out.glb> <Node> [<Node>...]
 *
 * Draco is lossy: a file that is decoded and written again has every mesh in it reordered and
 * requantized, its colliders too. `swap_rocks.mjs` does that. This keeps `kept.glb`'s own
 * compressed data and takes only the named meshes' compressed data from `changed.glb`.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [keptPath, changedPath, outPath, ...nodes] = process.argv.slice(2);
const DRACO = 'KHR_draco_mesh_compression';

function open(file) {
  const b = readFileSync(file),
    length = b.readUInt32LE(12);
  return {
    json: JSON.parse(b.subarray(20, 20 + length).toString()),
    bin: b.subarray(28 + length),
  };
}
const kept = open(keptPath),
  changed = open(changedPath);
const view = ({ json, bin }, i) => {
  const v = json.bufferViews[i],
    at = v.byteOffset ?? 0;
  return bin.subarray(at, at + v.byteLength);
};
const primitive = ({ json }, name) => {
  const list = json.nodes.filter((n) => n.name === name);
  if (list.length !== 1) throw Error(`${name}: ${list.length} nodes`);
  const { primitives } = json.meshes[list[0].mesh];
  if (primitives.length !== 1) throw Error(`${name}: not one primitive`);
  return primitives[0];
};
const views = kept.json.bufferViews.map((_, i) => view(kept, i));
for (const name of nodes) {
  const to = primitive(kept, name),
    from = primitive(changed, name),
    a = to.extensions[DRACO],
    b = from.extensions[DRACO];
  if (
    Object.keys(to.attributes).sort().join() !==
    Object.keys(from.attributes).sort().join()
  )
    throw Error(`${name}: different attributes`);
  views[a.bufferView] = view(changed, b.bufferView);
  a.attributes = b.attributes;
  // Accessors carry the counts and bounds; each belongs to this one primitive.
  const put = (i, j) => (kept.json.accessors[i] = changed.json.accessors[j]);
  put(to.indices, from.indices);
  for (const key of Object.keys(to.attributes))
    put(to.attributes[key], from.attributes[key]);
}
let offset = 0;
const chunks = views.flatMap((v, i) => {
  const pad = Buffer.alloc((4 - (v.length % 4)) % 4);
  Object.assign(kept.json.bufferViews[i], {
    byteOffset: offset,
    byteLength: v.length,
  });
  offset += v.length + pad.length;
  return [v, pad];
});
kept.json.buffers[0].byteLength = offset;
let text = Buffer.from(JSON.stringify(kept.json));
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(20),
  mid = Buffer.alloc(8);
header.write('glTF', 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + text.length + offset, 8);
header.writeUInt32LE(text.length, 12);
header.write('JSON', 16);
mid.writeUInt32LE(offset, 0);
mid.write('BIN\0', 4);
writeFileSync(outPath, Buffer.concat([header, text, mid, ...chunks]));
console.log(outPath, 28 + text.length + offset);
