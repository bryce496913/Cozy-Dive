/** Record the Draco-compressed wreck extras library in the asset manifest (run after draco_glb). */
import fs from 'node:fs';
import crypto from 'node:crypto';
const file = 'public/assets/models/creatures/wreck-extras.glb';
const bytes = fs.readFileSync(file),
  json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
const manifest = 'public/assets/manifest.json',
  rows = JSON.parse(fs.readFileSync(manifest, 'utf8')),
  base = rows.find((r) => r.id === 'wreck-minis'),
  row = rows.find((r) => r.id === 'wreck-extras') ?? {
    ...base,
    id: 'wreck-extras',
    file: 'assets/models/creatures/wreck-extras.glb',
    usage:
      'Ten more shipwreck creatures (the remora also rides big animals); shared album and aquarium art',
  };
if (!rows.includes(row)) rows.splice(rows.indexOf(base) + 1, 0, row);
row.visualPrimitives = json.meshes.reduce((n, m) => n + m.primitives.length, 0);
row.visualTriangles = json.meshes.reduce(
  (n, m) =>
    n +
    m.primitives.reduce((n, p) => n + json.accessors[p.indices].count / 3, 0),
  0,
);
row.materials = (json.materials ?? []).length;
row.sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
row.bytes = bytes.length;
row.geometryAccessorBytes = json.bufferViews.reduce(
  (n, v) => n + v.byteLength,
  0,
);
fs.writeFileSync(manifest, JSON.stringify(rows, null, 2) + '\n');
console.log(
  JSON.stringify({ file, bytes: bytes.length, tris: row.visualTriangles }),
);
