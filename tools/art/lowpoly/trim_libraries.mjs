/* Model and performance pass: ship only what the game draws from the scenery libraries.
 *
 * The textured V0.2-V0.8 libraries still carried every coral, plant and animal that the low-poly
 * remake now builds in code, with their maps: megabytes downloaded and decoded on a first visit
 * and never drawn. This writes the shipped libraries from the originals kept in tools/art/legacy:
 *
 *   node tools/art/lowpoly/trim_libraries.mjs [--check]
 *
 * - Shapes the game draws, collides with or measures point by point are copied byte for byte
 *   (their Draco data is not re-encoded), so nothing moves.
 * - A replaced shape the game only measures keeps its measurements in the node's extras:
 *   `bounds` (six numbers) for a plant or animal part fitted to them, `colonies` (six per colony)
 *   for a coral field redrawn colony by colony.
 * - A part rebuilt in code where it stands keeps its (empty) node: its place, pivot and parent.
 * - Everything else goes: idle meshes, their detail levels, materials and all image maps.
 *
 * It also brings the libraries' rows of public/assets/manifest.json up to date. `--check` compares
 * the shipped files with a fresh trim instead of writing anything.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createServer } from 'vite';

const FROM = 'tools/art/legacy',
  TO = 'public/assets/models',
  MANIFEST = 'public/assets/manifest.json';
/** What becomes of a node with a mesh: the first matching rule wins; no rule keeps it. */
const LIBRARIES = [
  {
    file: 'reef/reef-environment.glb',
    rules: [
      // Read point by point at run time: the seahorse's branch and the leaf sheep's frond.
      [/^(Sea_Fan_2|Caulerpa_1)$/, 'keep'],
      [/^(Turtle_Grass|Caulerpa|Halimeda|Red_Algae|Meadow_Blade)_/, 'bounds'],
      [/^(Coral|Soft_Coral|Sea_Fan)_|^Sand_Material$/, 'remove'],
    ],
  },
  {
    file: 'reef/reef-benchmark.glb',
    rules: [
      [/^Reef_(Branching|Massive|Soft)$/, 'colonies'],
      [/^Reef_(Branching|Massive|Soft)_LOD/, 'remove'],
      [/^Reef_Plant_/, 'bounds'],
    ],
  },
  {
    file: 'reef/reef-habitat.glb',
    rules: [
      [/^Habitat_(Branching|Massive|Soft)_[A-Za-z]+$/, 'colonies'],
      [/^Habitat_(Branching|Massive|Soft)_/, 'remove'],
      [/^Habitat_Plant_/, 'bounds'],
    ],
  },
  {
    file: 'reef/reef-outer.glb',
    rules: [
      [/^OuterCoral_/, 'remove'],
      [/^OuterPlant_/, 'bounds'],
    ],
  },
  {
    file: 'creatures/anchored-life.glb',
    rules: [
      [/^(AnemoneTissue|MorayHead|MorayJaw)$/, 'bounds'],
      [
        /^(Horse(Body|Tail|Dorsal|LeftFin|RightFin)|Frog(Body|Jaw|Lure|Foot)|Moray(Body|Dorsal))$/,
        'empty',
      ],
    ],
  },
];

function parse(path) {
  const file = readFileSync(path),
    length = file.readUInt32LE(12),
    json = JSON.parse(file.toString('utf8', 20, 20 + length)),
    start = 20 + length + 8;
  return {
    json,
    bin: file.subarray(start, start + file.readUInt32LE(start - 8)),
  };
}
function write(json, bin) {
  const text = Buffer.from(JSON.stringify(json)),
    head = Buffer.concat([text, Buffer.alloc(-text.length & 3, 0x20)]),
    body = Buffer.concat([bin, Buffer.alloc(-bin.length & 3)]),
    out = Buffer.alloc(12 + 8 + head.length + 8 + body.length);
  out.write('glTF', 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(head.length, 12);
  out.write('JSON', 16);
  head.copy(out, 20);
  out.writeUInt32LE(body.length, 20 + head.length);
  out.write('BIN\0', 24 + head.length, 'latin1');
  body.copy(out, 28 + head.length);
  return out;
}
/** Keep only what the nodes still use, in the original order, with every reference renumbered. */
function collect({ json, bin }) {
  const used = {
    meshes: new Set(),
    accessors: new Set(),
    bufferViews: new Set(),
    materials: new Set(),
  };
  for (const n of json.nodes) if (n.mesh !== undefined) used.meshes.add(n.mesh);
  for (const i of used.meshes)
    for (const p of json.meshes[i].primitives) {
      Object.values(p.attributes).forEach((a) => used.accessors.add(a));
      if (p.indices !== undefined) used.accessors.add(p.indices);
      for (const t of p.targets ?? [])
        Object.values(t).forEach((a) => used.accessors.add(a));
      if (p.material !== undefined) used.materials.add(p.material);
      const draco = p.extensions?.KHR_draco_mesh_compression;
      if (draco) used.bufferViews.add(draco.bufferView);
    }
  for (const i of used.accessors) {
    const a = json.accessors[i];
    if (a.bufferView !== undefined) used.bufferViews.add(a.bufferView);
    if (a.sparse) {
      used.bufferViews.add(a.sparse.indices.bufferView);
      used.bufferViews.add(a.sparse.values.bufferView);
    }
  }
  const renumber = Object.fromEntries(
    Object.entries(used).map(([k, set]) => [
      k,
      new Map([...set].sort((a, b) => a - b).map((old, i) => [old, i])),
    ]),
  );
  const pick = (k) => json[k].filter((_, i) => used[k].has(i));
  json.meshes = pick('meshes');
  json.accessors = pick('accessors');
  json.materials = pick('materials');
  const parts = [];
  let offset = 0;
  json.bufferViews = pick('bufferViews').map((view) => {
    const start = view.byteOffset ?? 0,
      bytes = bin.subarray(start, start + view.byteLength),
      pad = Buffer.alloc(-bytes.length & 3);
    parts.push(bytes, pad);
    const moved = { ...view, byteOffset: offset };
    offset += bytes.length + pad.length;
    return moved;
  });
  json.buffers = [{ byteLength: offset }];
  for (const n of json.nodes)
    if (n.mesh !== undefined) n.mesh = renumber.meshes.get(n.mesh);
  for (const m of json.meshes)
    for (const p of m.primitives) {
      const move = (o) => {
        for (const k of Object.keys(o)) o[k] = renumber.accessors.get(o[k]);
      };
      move(p.attributes);
      (p.targets ?? []).forEach(move);
      if (p.indices !== undefined)
        p.indices = renumber.accessors.get(p.indices);
      if (p.material !== undefined)
        p.material = renumber.materials.get(p.material);
      const draco = p.extensions?.KHR_draco_mesh_compression;
      if (draco) draco.bufferView = renumber.bufferViews.get(draco.bufferView);
    }
  for (const a of json.accessors) {
    if (a.bufferView !== undefined)
      a.bufferView = renumber.bufferViews.get(a.bufferView);
    if (a.sparse) {
      a.sparse.indices.bufferView = renumber.bufferViews.get(
        a.sparse.indices.bufferView,
      );
      a.sparse.values.bufferView = renumber.bufferViews.get(
        a.sparse.values.bufferView,
      );
    }
  }
  return Buffer.concat(parts);
}
/** Take nodes out of the hierarchy and renumber the rest, in their order. */
function removeNodes(json, removed) {
  const kept = json.nodes.map((_, i) => i).filter((i) => !removed.has(i)),
    at = new Map(kept.map((old, i) => [old, i])),
    move = (list) => list.filter((i) => at.has(i)).map((i) => at.get(i));
  json.nodes = kept.map((i) => json.nodes[i]);
  for (const n of json.nodes) if (n.children) n.children = move(n.children);
  for (const s of json.scenes) s.nodes = move(s.nodes);
  if (json.animations || json.skins) throw Error('Animated library');
}
/** The shortest decimal that is exactly this 32-bit value again once rounded back to it. */
function short(value) {
  for (let digits = 6; digits < 10; digits++) {
    const n = Number(value.toPrecision(digits));
    if (Math.fround(n) === value) return n;
  }
  return value;
}

/** What a library's manifest row says of the file itself. */
function describe(json, out) {
  const visual = { primitives: 0, triangles: 0 },
    collision = { primitives: 0, triangles: 0 };
  for (const n of json.nodes)
    for (const p of json.meshes[n.mesh]?.primitives ?? []) {
      const group = n.name.startsWith('COLLIDER_') ? collision : visual;
      group.primitives++;
      group.triangles += json.accessors[p.indices].count / 3;
    }
  return {
    sha256: createHash('sha256').update(out).digest('hex'),
    bytes: out.length,
    visualPrimitives: visual.primitives,
    visualTriangles: visual.triangles,
    collisionTriangles: collision.triangles,
    materials: json.materials.length,
    images: [],
    source: 'tools/art/legacy, by tools/art/lowpoly/trim_libraries.mjs',
  };
}

const check = process.argv.includes('--check'),
  server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  }),
  { ReefAsset } = await server.ssrLoadModule('/validation/ReefAsset.ts'),
  { fieldColonies } = await server.ssrLoadModule(
    '/src/environment/shared/CoralColonies.ts',
  ),
  { boundsOf } = await server.ssrLoadModule(
    '/src/environment/shared/VegetationLibrary.ts',
  ),
  THREE = await server.ssrLoadModule('three');
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
let stale = 0;
for (const { file, rules } of LIBRARIES) {
  const source = join(FROM, basename(file)),
    asset = new ReefAsset(source),
    glb = parse(source),
    { json } = glb,
    geometries = (name) =>
      asset.primitives(name).map((p) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.positions, 3));
        return g;
      });
  const removed = new Set(),
    counts = { keep: 0, bounds: 0, colonies: 0, empty: 0, remove: 0 };
  for (const [index, node] of json.nodes.entries()) {
    if (node.mesh === undefined) continue;
    const does = rules.find(([name]) => name.test(node.name))?.[1] ?? 'keep';
    counts[does]++;
    if (does === 'keep') continue;
    if (does === 'remove') {
      if (node.children?.length) throw Error(`${node.name} has children`);
      removed.add(index);
    }
    const extras = { ...node.extras };
    if (does === 'bounds') {
      const box = new THREE.Box3();
      for (const g of geometries(node.name)) {
        boundsOf(g);
        box.union(g.boundingBox);
      }
      extras.bounds = [...box.min.toArray(), ...box.max.toArray()].map(short);
    }
    if (does === 'colonies') {
      const [g, ...rest] = geometries(node.name);
      if (rest.length) throw Error(`${node.name}: more than one primitive`);
      extras.colonies = fieldColonies(g).flatMap(({ box }) =>
        [...box.min.toArray(), ...box.max.toArray()].map(short),
      );
    }
    if (Object.keys(extras).length) node.extras = extras;
    delete node.mesh;
  }
  removeNodes(json, removed);
  // The remake's surfaces carry no image maps.
  for (const m of json.materials) {
    delete m.pbrMetallicRoughness?.baseColorTexture;
    delete m.pbrMetallicRoughness?.metallicRoughnessTexture;
    delete m.normalTexture;
    delete m.occlusionTexture;
    delete m.emissiveTexture;
  }
  for (const k of ['textures', 'images', 'samplers']) delete json[k];
  for (const k of ['extensionsUsed', 'extensionsRequired'])
    if (json[k])
      json[k] = json[k].filter((e) => e === 'KHR_draco_mesh_compression');
  const out = write(json, collect(glb)),
    to = join(TO, file);
  if (check) {
    const same = out.equals(readFileSync(to));
    if (!same) stale++;
    console.log(same ? 'current' : 'STALE', file);
  } else {
    writeFileSync(to, out);
    const row = manifest.find((r) => r.file === `assets/models/${file}`);
    Object.assign(row, describe(json, out));
    delete row.pass014;
    console.log(
      `${file}: ${readFileSync(source).length} -> ${out.length} bytes; ` +
        Object.entries(counts)
          .map(([k, n]) => `${k} ${n}`)
          .join(', '),
    );
  }
}
await server.close();
if (!check) writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
if (stale) process.exitCode = 1;
