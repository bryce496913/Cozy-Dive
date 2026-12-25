/* Pass 024: write the faceted rocks re-authored by facet_rocks.py back into the shipped GLBs.
 *
 *   node tools/art/lowpoly/rocks/swap_rocks.mjs <facet-dir> [file.glb ...] [--untexture]
 *
 * Files are given by path. Pass 025 reuses it for the tank decorations
 * (public/assets/models/ornaments/reef-props.glb): `--untexture` also
 * drops the photographic textures of every material a swapped mesh uses (the facet colours carry
 * the look), sets their base colour to white, and prunes the unused images.
 *
 * Only the visible rock meshes (and their distance levels) change: each becomes flat-shaded
 * triangles with a colour per facet and zero UVs. Every other node, the separate COLLIDER_ hulls,
 * materials, textures and extras are kept. Geometry is Draco-compressed on write as before.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { draco, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

// The first four are the scenery libraries' originals: run tools/art/lowpoly/trim_libraries.mjs
// afterwards to make the game's copies from them.
const ROCK_FILES = [
  'tools/art/legacy/reef-environment.glb',
  'tools/art/legacy/reef-benchmark.glb',
  'tools/art/legacy/reef-habitat.glb',
  'tools/art/legacy/reef-outer.glb',
  'public/assets/models/reef/geology.glb',
];
const dir = process.argv[2],
  untexture = process.argv.includes('--untexture'),
  named = process.argv.slice(3).filter((a) => !a.startsWith('--')),
  FILES = named.length ? named : ROCK_FILES;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });
for (const file of FILES) {
  const doc = await io.read(file),
    buffer = doc.getRoot().listBuffers()[0];
  let swapped = 0;
  for (const node of doc.getRoot().listNodes()) {
    const json = path.join(dir, `${node.getName()}.json`);
    if (!node.getMesh() || !existsSync(json)) continue;
    const m = JSON.parse(readFileSync(json, 'utf8'));
    if (m.n) {
      // Pass 027B (soften_rocks.py): indexed soft stone with authored smooth normals and
      // per-vertex colours, kept exactly (no flat per-facet normals).
      const count = m.v.length / 3,
        position = Float32Array.from(m.v, (x) => x / 1000),
        normal = Float32Array.from(m.n, (x) => x / 1000),
        color = new Float32Array(count * 4),
        uv = new Float32Array(count * 2),
        index = Uint32Array.from(m.f);
      for (let i = 0; i < count; i++) {
        const l =
          Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]) || 1;
        for (let k = 0; k < 3; k++) {
          normal[i * 3 + k] /= l;
          color[i * 4 + k] = m.col[i * 3 + k] / 255;
        }
        color[i * 4 + 3] = 1;
      }
      replace(node, { position, normal, color, uv, index });
      continue;
    }
    const n = m.f.length,
      position = new Float32Array(n * 3),
      normal = new Float32Array(n * 3),
      color = new Float32Array(n * 4),
      uv = new Float32Array(n * 2),
      index = new Uint32Array(n);
    for (let t = 0; t < n; t += 3) {
      const p = [0, 1, 2]
        .map((k) => m.f[t + k] * 3)
        .map((i) => [m.v[i] / 1000, m.v[i + 1] / 1000, m.v[i + 2] / 1000]);
      const u = p[1].map((v, k) => v - p[0][k]),
        w = p[2].map((v, k) => v - p[0][k]),
        c = [
          u[1] * w[2] - u[2] * w[1],
          u[2] * w[0] - u[0] * w[2],
          u[0] * w[1] - u[1] * w[0],
        ],
        len = Math.hypot(...c) || 1,
        k = m.c[t / 3] * 3;
      for (let j = 0; j < 3; j++) {
        position.set(p[j], (t + j) * 3);
        normal.set(
          c.map((x) => x / len),
          (t + j) * 3,
        );
        color.set([m.p[k], m.p[k + 1], m.p[k + 2], 1], (t + j) * 4);
        index[t + j] = t + j;
      }
    }
    replace(node, { position, normal, color, uv, index });
  }
  function replace(node, { position, normal, color, uv, index }) {
    const prim = node.getMesh().listPrimitives()[0];
    for (const semantic of prim.listSemantics())
      prim.setAttribute(semantic, null);
    for (const target of prim.listTargets()) prim.removeTarget(target);
    const accessor = (array, type) =>
      doc.createAccessor().setArray(array).setType(type).setBuffer(buffer);
    prim
      .setAttribute('POSITION', accessor(position, 'VEC3'))
      .setAttribute('NORMAL', accessor(normal, 'VEC3'))
      .setAttribute('COLOR_0', accessor(color, 'VEC4'))
      .setAttribute('TEXCOORD_0', accessor(uv, 'VEC2'))
      .setIndices(accessor(index, 'SCALAR'));
    const material = prim.getMaterial();
    if (untexture && material)
      material
        .setBaseColorTexture(null)
        .setNormalTexture(null)
        .setMetallicRoughnessTexture(null)
        .setOcclusionTexture(null)
        .setBaseColorFactor([1, 1, 1, 1])
        // Thin decimated planks and shells: show both faces, no see-through gaps.
        .setDoubleSided(true);
    swapped++;
  }
  // Drop the replaced rock data (unused accessors), then compress.
  // Only accessors: keep every vertex attribute (plant phase channels, collider UVs) and every
  // empty node (spots, pivots), which prune would otherwise remove.
  await doc.transform(
    prune({
      propertyTypes: untexture ? ['Accessor', 'Texture'] : ['Accessor'],
      keepAttributes: true,
      keepLeaves: true,
    }),
    // The repository's Draco settings (tools/art/pass017/compress.mjs): already-quantized data
    // re-encodes onto its own 16-bit grid, so collider support points do not move.
    draco({
      method: 'edgebreaker',
      quantizePosition: 16,
      quantizeNormal: 10,
      quantizeTexcoord: 14,
      quantizeColor: 8,
      quantizeGeneric: 12,
    }),
  );
  await io.write(file, doc);
  console.log(`${file}: ${swapped} meshes`);
}
