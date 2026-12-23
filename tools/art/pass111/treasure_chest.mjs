/* Astra A11: rebuild the treasure chest's lid and finish its ends (ornaments/reef-props.glb).
 *
 *   node tools/art/pass111/treasure_chest.mjs <out-dir>
 *   cp public/assets/models/ornaments/reef-props.glb <original.glb>
 *   node tools/art/lowpoly/rocks/swap_rocks.mjs <out-dir> ornaments/reef-props.glb --untexture
 *   cp public/assets/models/ornaments/reef-props.glb <swapped.glb>
 *   node tools/art/pass111/graft_meshes.mjs <original.glb> <swapped.glb> \
 *     public/assets/models/ornaments/reef-props.glb Lid_Wood Lid_Metal Case_Wood Case_Metal
 *
 * The lid was one bent sheet, open at both ends, with rods for straps. It is now eight staves
 * between two end boards, bound with flat nailed iron, on the same curve (so the moving collider,
 * which is a separate node and is not touched, still fits it). The case keeps its geometry and
 * gains boarded ends and carrying handles. Run once, on the Pass 025 file: it adds to the case.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
  });
const doc = await io.read('public/assets/models/ornaments/reef-props.glb');

// The props' palettes (facet_props.py): lit top, side, shadowed underside.
const linear = (h) =>
  [16, 8, 0].map((s) => {
    const v = ((h >> s) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
const WOOD = [0x8c6c4b, 0x7b5c3f, 0x4c3827].map(linear),
  IRON = [0xa68c58, 0x866f43, 0x5f4f30].map(linear);

/** A list of coloured triangles, and the few solids the chest is made of. */
class Work {
  triangles = [];
  quad(a, b, c, d, palette, tone = 1) {
    for (const t of [
      [a, b, c],
      [a, c, d],
    ]) {
      const u = t[1].map((v, i) => v - t[0][i]),
        w = t[2].map((v, i) => v - t[0][i]),
        n = [
          u[1] * w[2] - u[2] * w[1],
          u[2] * w[0] - u[0] * w[2],
          u[0] * w[1] - u[1] * w[0],
        ],
        up = n[1] / (Math.hypot(...n) || 1);
      this.triangles.push({
        p: t,
        c: palette[up > 0.6 ? 0 : up < -0.3 ? 2 : 1].map((v) => v * tone),
      });
    }
  }
  /** A solid from two matching four-sided faces; `a` faces -x (or the first end), `b` the other. */
  prism(a, b, palette, tone) {
    this.quad(a[0], a[1], a[2], a[3], palette, tone);
    this.quad(b[3], b[2], b[1], b[0], palette, tone);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(a[j], a[i], b[i], b[j], palette, tone);
    }
  }
  box([x0, y0, z0], [x1, y1, z1], palette, tone) {
    const face = (x) => [
      [x, y0, z0],
      [x, y0, z1],
      [x, y1, z1],
      [x, y1, z0],
    ];
    this.prism(face(x0), face(x1), palette, tone);
  }
  /** A nail head: a low four-sided point standing on `at` along unit `n`. */
  nail(at, n, r) {
    const side = Math.abs(n[0]) > 0.5 ? [0, 0, 1] : [1, 0, 0],
      rise = [
        n[1] * side[2] - n[2] * side[1],
        n[2] * side[0] - n[0] * side[2],
        n[0] * side[1] - n[1] * side[0],
      ],
      tip = at.map((v, i) => v + n[i] * r * 0.7),
      rim = [0, 1, 2, 3].map((k) =>
        at.map(
          (v, i) =>
            v +
            r *
              (Math.cos((k * Math.PI) / 2) * side[i] +
                Math.sin((k * Math.PI) / 2) * rise[i]),
        ),
      );
    for (let k = 0; k < 4; k++)
      this.triangles.push({
        p: [rim[k], rim[(k + 1) % 4], tip],
        c: IRON[k % 2],
      });
  }
  /** What a node already holds, colours included. */
  keep(name) {
    const prim = doc
        .getRoot()
        .listNodes()
        .find((n) => n.getName() === name)
        .getMesh()
        .listPrimitives()[0],
      p = prim.getAttribute('POSITION'),
      c = prim.getAttribute('COLOR_0'),
      index = prim.getIndices().getArray();
    for (let i = 0; i < index.length; i += 3)
      this.triangles.push({
        p: [0, 1, 2].map((k) => p.getElement(index[i + k], [])),
        c: c.getElement(index[i], []).slice(0, 3),
      });
    return this;
  }
  write(name) {
    const v = [],
      f = [],
      c = [],
      p = [],
      seen = new Map();
    for (const t of this.triangles) {
      for (const q of t.p) {
        f.push(v.length / 3);
        v.push(...q.map((x) => Math.round(x * 1000)));
      }
      const rgb = t.c.map((x) => +x.toFixed(3)),
        key = rgb.join();
      if (!seen.has(key)) {
        seen.set(key, p.length / 3);
        p.push(...rgb);
      }
      c.push(seen.get(key));
    }
    writeFileSync(
      path.join(out, `${name}.json`),
      JSON.stringify({ v, f, c, p }),
    );
    console.log(name, this.triangles.length);
  }
}

// The lid's outer curve in the hinge's frame (y, z), as the Pass 025 sheet had it.
const CURVE = [
  [0.075, 0],
  [0.144, 0.147],
  [0.202, 0.295],
  [0.241, 0.443],
  [0.255, 0.59],
  [0.241, 0.737],
  [0.202, 0.885],
  [0.144, 1.033],
  [0.075, 1.18],
];
/** The curve's point `i`, moved `d` along its outward normal (radially from below the lid). */
const offset = (i, d) => {
  const [y, z] = CURVE[i],
    centre = [-0.83, 0.59],
    r = Math.hypot(y - centre[0], z - centre[1]);
  return [y + ((y - centre[0]) / r) * d, z + ((z - centre[1]) / r) * d];
};
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const wood = new Work(),
  iron = new Work();
for (let i = 0; i < 8; i++) {
  // Each stave a little narrower than its share, so a joint shows between neighbours.
  const o0 = offset(i, 0),
    o1 = offset(i + 1, 0),
    i0 = offset(i, -0.075),
    i1 = offset(i + 1, -0.075),
    e = 0.035,
    face = (x) =>
      [
        blend(i0, i1, e),
        blend(i0, i1, 1 - e),
        blend(o0, o1, 1 - e),
        blend(o0, o1, e),
      ].map(([y, z]) => [x, y, z]);
  wood.prism(face(-0.86), face(0.86), WOOD, [1, 0.9, 1.06, 0.95][i % 4]);
}
// A dark lining just under the joints, so no light shows through them.
for (let i = 0; i < 8; i++) {
  const a = offset(i, -0.02),
    b = offset(i + 1, -0.02);
  wood.quad(
    [-0.85, ...a],
    [-0.85, ...b],
    [0.85, ...b],
    [0.85, ...a],
    [WOOD[2], WOOD[2], WOOD[2]],
    0.55,
  );
}
// End boards filling the curve, down to the case's rim.
for (const s of [-1, 1]) {
  const x0 = s > 0 ? 0.79 : -0.87,
    x1 = x0 + 0.08;
  for (let i = 0; i < 8; i++) {
    const a = offset(i, -0.03),
      b = offset(i + 1, -0.03),
      face = (x) => [
        [x, -0.02, Math.max(0.012, a[1])],
        [x, -0.02, Math.min(1.168, b[1])],
        [x, b[0], b[1]],
        [x, a[0], a[1]],
      ];
    wood.prism(face(x0), face(x1), WOOD, i % 3 ? 0.92 : 1);
  }
}
// Rails along the front and back edges.
for (const z of [0.005, 1.115])
  wood.box([-0.875, -0.02, z], [0.875, 0.05, z + 0.06], WOOD, 0.96);

/** A flat strap over the lid between `x0` and `x1`, nailed at every stave. */
const strap = (x0, x1, t, nails) => {
  for (let i = 0; i < 8; i++) {
    const a = offset(i, 0),
      b = offset(i + 1, 0),
      c = offset(i + 1, t),
      d = offset(i, t),
      face = (x) => [a, b, c, d].map(([y, z]) => [x, y, z]);
    iron.prism(face(x0), face(x1), IRON);
    if (!nails) continue;
    const [y, z] = blend(d, c, 0.5),
      r = Math.hypot(y + 0.83, z - 0.59);
    iron.nail([(x0 + x1) / 2, y, z], [0, (y + 0.83) / r, (z - 0.59) / r], 0.02);
  }
  // Turned down over the front and back rails.
  iron.box([x0, -0.018, 1.172], [x1, 0.09, 1.192], IRON);
  iron.box([x0, -0.018, -0.012], [x1, 0.09, 0.008], IRON);
};
strap(-0.62, -0.51, 0.018, true);
strap(0.51, 0.62, 0.018, true);
strap(-0.882, -0.83, 0.012, false);
strap(0.83, 0.882, 0.012, false);
// The hasp above the lock.
iron.box([-0.07, -0.018, 1.17], [0.07, 0.1, 1.2], IRON, 1.05);
iron.box([-0.035, 0, 1.2], [0.035, 0.05, 1.222], IRON, 0.9);
for (const s of [-1, 1]) iron.nail([s * 0.045, 0.076, 1.2], [0, 0, 1], 0.014);
wood.write('Lid_Wood');
iron.write('Lid_Metal');

// The case: boarded ends between its corner irons, and a handle on each.
const boards = new Work().keep('Case_Wood'),
  handles = new Work().keep('Case_Metal');
for (const s of [-1, 1]) {
  for (let i = 0; i < 4; i++) {
    const z = -0.385 + i * 0.1945,
      x = [s * 0.845, s * 0.866].sort((a, b) => a - b);
    boards.box(
      [x[0], 0.17, z],
      [x[1], 0.735, z + 0.186],
      WOOD,
      [1, 0.9, 1.05, 0.94][i],
    );
  }
  const X = (a, b) => [s * a, s * b].sort((p, q) => p - q);
  for (const z of [-0.17, 0.17]) {
    const [a, b] = X(0.862, 0.882),
      [c, d] = X(0.88, 0.925);
    handles.box([a, 0.45, z - 0.05], [b, 0.58, z + 0.05], IRON);
    handles.box([c, 0.5, z - 0.022], [d, 0.55, z + 0.022], IRON, 0.9);
    for (const dy of [0.472, 0.565])
      handles.nail([s * 0.882, dy, z + 0.03], [s, 0, 0], 0.012);
  }
  // The bail hangs from its two lugs.
  const [e, g] = X(0.893, 0.92);
  for (const z of [-0.17, 0.17])
    handles.box([e, 0.37, z - 0.014], [g, 0.52, z + 0.014], IRON);
  handles.box([e, 0.345, -0.184], [g, 0.375, 0.184], IRON);
}
boards.write('Case_Wood');
handles.write('Case_Metal');
