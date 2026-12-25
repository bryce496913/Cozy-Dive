/* Distant shapes: a light stand-in for each prop that is drawn hundreds of times, for the copies
 * that are only a few dozen pixels tall. Every candidate (edge collapse, vertex clustering, and
 * fewer but broader blades, spines or tentacles) is drawn next to the full model from ten sides at
 * that size, and the one closest in outline and colour within the triangle budget is kept.
 *
 *   node tools/art/lowpoly/distant_shapes.mjs [--check] [--only=<key,...>] [--sheet=<file.json>]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { createServer } from 'vite';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import * as THREE from 'three';
import { DISTANT_SOURCES } from './distant_sources.mjs';
import { compare, componentsOf, read, weld } from './shape_compare.mjs';

const OUT = 'src/environment/shared/distantShapes.ts',
  arg = (name) =>
    process.argv
      .find((a) => a.startsWith(`--${name}=`))
      ?.slice(name.length + 3),
  only = arg('only')?.split(','),
  check = process.argv.includes('--check');

/** One node's shape out of a game library (drawn through `debrisGeometry`, as the game does). */
async function fromLibrary(file, name, load) {
  const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({
        'draco3d.decoder': await draco3d.createDecoderModule(),
      }),
    doc = await io.read(file),
    node = doc
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === name && n.getMesh()),
    part = node.getMesh().listPrimitives()[0],
    g = new THREE.BufferGeometry();
  for (const [semantic, as] of [
    ['POSITION', 'position'],
    ['COLOR_0', 'color'],
  ]) {
    const a = part.getAttribute(semantic);
    if (a)
      g.setAttribute(
        as,
        new THREE.Float32BufferAttribute(
          Array.from({ length: a.getCount() }, (_, i) =>
            a.getElement(i, []).slice(0, 3),
          ).flat(),
          3,
        ),
      );
  }
  g.setIndex([...part.getIndices().getArray()]);
  const { debrisGeometry } = await load('/src/environment/shared/Debris.ts');
  return debrisGeometry(name, g) ?? g;
}

/** Collapse edges of `mesh` (welded) down to `target` triangles, or as near as it goes. */
function collapse(mesh, target, prune) {
  if (mesh.f.length / 3 <= target) return mesh.f;
  const [index] = MeshoptSimplifier.simplify(
    new Uint32Array(mesh.f),
    new Float32Array(mesh.v),
    3,
    Math.max(1, Math.round(target)) * 3,
    1,
    prune ? ['Prune'] : [],
  );
  return [...index];
}
function cluster(mesh, target) {
  const [index] = MeshoptSimplifier.simplifySloppy(
    new Uint32Array(mesh.f),
    new Float32Array(mesh.v),
    3,
    null,
    Math.max(1, Math.round(target)) * 3,
    1,
  );
  return [...index];
}
/** The long axis of a set of points, and their centre (power iteration on the covariance). */
function axisOf(points) {
  const n = points.length / 3,
    c = [0, 0, 0];
  for (let i = 0; i < points.length; i++) c[i % 3] += points[i] / n;
  const m = Array(9).fill(0);
  for (let i = 0; i < n; i++)
    for (let a = 0; a < 3; a++)
      for (let b = 0; b < 3; b++)
        m[a * 3 + b] += (points[i * 3 + a] - c[a]) * (points[i * 3 + b] - c[b]);
  let d = [0.3, 0.9, 0.31];
  for (let k = 0; k < 40; k++) {
    const e = [0, 1, 2].map((a) =>
        [0, 1, 2].reduce((s, b) => s + m[a * 3 + b] * d[b], 0),
      ),
      l = Math.hypot(...e) || 1;
    d = e.map((x) => x / l);
  }
  return { c, d };
}
/** Keep one part in `every` of the small repeated parts, each broader to make up for the rest. */
function thin(mesh, every, target, boost) {
  const parts = componentsOf(mesh),
    sizes = parts.map((p) => p.length / 3),
    median = [...sizes].sort((a, b) => a - b)[sizes.length >> 1],
    // The body the parts grow from keeps its place; only the crowd is thinned.
    crowd = parts.filter((p, i) => sizes[i] <= median * 2.2),
    body = parts.filter((p, i) => sizes[i] > median * 2.2);
  if (crowd.length < every * 3) return undefined;
  const v = [...mesh.v],
    f = [],
    kept = crowd.filter((_, i) => i % every === 0),
    each = Math.max(2, (target * (body.length ? 0.65 : 1)) / kept.length);
  for (const part of kept) {
    const used = [...new Set(part)],
      { c, d } = axisOf(used.flatMap((i) => v.slice(i * 3, i * 3 + 3))),
      wide = boost * every ** 0.8;
    for (const i of used) {
      const o = [0, 1, 2].map((k) => v[i * 3 + k] - c[k]),
        along = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
      for (let k = 0; k < 3; k++)
        v[i * 3 + k] = c[k] + d[k] * along + (o[k] - d[k] * along) * wide;
    }
    f.push(...collapse({ v, f: part }, each, false));
  }
  if (body.length)
    f.push(...collapse({ v, f: body.flat() }, target - f.length / 3, true));
  return { v, f };
}
/** The middle, and mean reach from it, of `points` between two shares of the way along `d`. */
function slice(points, c, d, lo, hi, from, to) {
  const inside = [];
  for (let i = 0; i < points.length; i += 3) {
    const t =
      (points[i] - c[0]) * d[0] +
      (points[i + 1] - c[1]) * d[1] +
      (points[i + 2] - c[2]) * d[2];
    if (t >= lo + (hi - lo) * from - 1e-9 && t <= lo + (hi - lo) * to + 1e-9)
      inside.push(points.slice(i, i + 3));
  }
  if (!inside.length) return undefined;
  const mid = [0, 1, 2].map(
      (k) => inside.reduce((s, q) => s + q[k], 0) / inside.length,
    ),
    reach =
      inside.reduce((s, q) => {
        const o = q.map((x, k) => x - mid[k]),
          along = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
        return s + Math.hypot(...o.map((x, k) => x - d[k] * along));
      }, 0) / inside.length;
  return { mid, reach };
}
/**
 * Limbs as spikes: every long thin part (a tentacle, an arm, a spine) becomes one three-sided
 * spike along the same line, bent once if `bent`; its fringe is left out and made up for in
 * breadth (`wide`). Keeps one limb in `every`; the bodies between them are collapsed. A plant's
 * limbs (`grounded`) grow from their lower end.
 */
function spikes(mesh, every, bent, wide, target, grounded) {
  const centre = [0, 1, 2].map((k) => {
      let lo = Infinity,
        hi = -Infinity;
      for (let i = k; i < mesh.v.length; i += 3) {
        lo = Math.min(lo, mesh.v[i]);
        hi = Math.max(hi, mesh.v[i]);
      }
      return (lo + hi) / 2;
    }),
    limbs = [],
    rest = [];
  for (const part of componentsOf(mesh)) {
    const points = [...new Set(part)].flatMap((i) =>
        mesh.v.slice(i * 3, i * 3 + 3),
      ),
      { c, d } = axisOf(points);
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < points.length; i += 3) {
      const t =
        (points[i] - c[0]) * d[0] +
        (points[i + 1] - c[1]) * d[1] +
        (points[i + 2] - c[2]) * d[2];
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
    const a = slice(points, c, d, lo, hi, 0, 0.2),
      b = slice(points, c, d, lo, hi, 0.8, 1),
      m = slice(points, c, d, lo, hi, 0.35, 0.65);
    if (hi - lo > 3.2 * Math.max(a.reach, b.reach, m?.reach ?? 0) && hi > lo)
      limbs.push({ a, b, m, long: hi - lo });
    // Fringes and beads far smaller than a limb are under a pixel.
    else rest.push({ part, long: hi - lo });
  }
  if (limbs.length < 5) return undefined;
  const longest = Math.max(...limbs.map((l) => l.long)),
    bodies = rest.filter((r) => r.long > longest * 0.18).flatMap((r) => r.part),
    real = limbs.filter((l) => l.long > longest * (grounded ? 0.12 : 0.45)),
    kept = real.filter((_, i) => i % every === 0);
  if (kept.length < 4) return undefined;
  const v = [],
    f = [],
    far = (q) => Math.hypot(...q.mid.map((x, k) => x - centre[k]));
  for (const { a, b, m } of kept) {
    // From the end by the body out to the tip; where both are as near, from the thicker.
    const ratio = far(a) / (far(b) || 1e-9),
      out = grounded
        ? a.mid[1] <= b.mid[1]
        : ratio < 0.8 || (ratio < 1.25 && a.reach >= b.reach),
      [from, to] = out ? [a, b] : [b, a],
      d = to.mid.map((x, k) => x - from.mid[k]),
      l = Math.hypot(...d) || 1,
      n = d.map((x) => x / l),
      seed = Math.abs(n[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0],
      u = [
        n[1] * seed[2] - n[2] * seed[1],
        n[2] * seed[0] - n[0] * seed[2],
        n[0] * seed[1] - n[1] * seed[0],
      ],
      ul = Math.hypot(...u),
      ux = u.map((x) => x / ul),
      w = [
        n[1] * ux[2] - n[2] * ux[1],
        n[2] * ux[0] - n[0] * ux[2],
        n[0] * ux[1] - n[1] * ux[0],
      ],
      ring = (q, r) => {
        const at = v.length / 3;
        for (let i = 0; i < 3; i++) {
          const t = (i / 3) * Math.PI * 2;
          v.push(
            ...q.map(
              (x, k) => x + r * (Math.cos(t) * ux[k] + Math.sin(t) * w[k]),
            ),
          );
        }
        return at;
      },
      // A ring's mean reach is less than a three-sided one needs to cover as much.
      grow = 1.35 * wide,
      thick = Math.max(from.reach, (m?.reach ?? 0) * 0.8),
      base = ring(
        from.mid.map((x, k) => x - n[k] * l * 0.1),
        thick * grow,
      );
    let last = base;
    if (bent && m) {
      last = ring(m.mid, m.reach * grow);
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        f.push(base + i, base + j, last + i, base + j, last + j, last + i);
      }
    }
    const tip = v.length / 3;
    v.push(...to.mid.map((x, k) => x + n[k] * l * 0.1));
    for (let i = 0; i < 3; i++) f.push(last + i, last + ((i + 1) % 3), tip);
  }
  const room = target - f.length / 3;
  if (bodies.length && room >= 6) {
    const at = v.length / 3,
      body = collapse({ v: mesh.v, f: bodies }, room, true);
    if (body.length / 3 > room * 1.3) return undefined;
    v.push(...mesh.v);
    f.push(...body.map((i) => i + at));
  }
  return { v, f };
}
/**
 * Leaves as flat blades, for plants (drawn from both sides): every part becomes one diamond in the
 * plane it lies in, or a tapering strip where it is a stem, as broad (`wide`) as covers the same.
 */
function leaves(mesh, every, wide) {
  const v = [],
    f = [],
    parts = componentsOf(mesh),
    stems = [],
    kept = [];
  for (const part of parts) {
    const points = [...new Set(part)].flatMap((i) =>
        mesh.v.slice(i * 3, i * 3 + 3),
      ),
      { c, d } = axisOf(points),
      flat = [];
    // The second axis: what is left of each point once the first is taken away.
    for (let i = 0; i < points.length; i += 3) {
      const o = [0, 1, 2].map((k) => points[i + k] - c[k]),
        t = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
      flat.push(...o.map((x, k) => x - d[k] * t));
    }
    const { d: e } = axisOf(flat),
      reach = (q, axis, from) => {
        let r = 0;
        for (let i = 0; i < q.length; i += 3)
          r = Math.max(
            r,
            Math.abs(
              (q[i] - from[0]) * axis[0] +
                (q[i + 1] - from[1]) * axis[1] +
                (q[i + 2] - from[2]) * axis[2],
            ),
          );
        return r;
      },
      long = reach(points, d, c),
      broad = reach(points, e, c);
    (long > broad * 5 ? stems : kept).push({ c, d, e, long, broad });
  }
  const at = (c, d, e, x, y) => {
    v.push(...c.map((p, k) => p + d[k] * x + e[k] * y));
    return v.length / 3 - 1;
  };
  for (const { c, d, e, long, broad } of stems) {
    const up = d[1] < 0 ? -1 : 1,
      a = at(c, d, e, -long * up, -broad * wide),
      b = at(c, d, e, -long * up, broad * wide),
      t = at(c, d, e, long * up, broad * wide * 0.5),
      u = at(c, d, e, long * up, -broad * wide * 0.5);
    f.push(a, b, t, a, t, u);
  }
  kept
    .filter((_, i) => i % every === 0)
    .forEach(({ c, d, e, long, broad }) => {
      const k = Math.sqrt(every),
        a = at(c, d, e, -long * k, 0),
        b = at(c, d, e, 0, broad * wide * k),
        t = at(c, d, e, long * k, 0),
        u = at(c, d, e, 0, -broad * wide * k);
      f.push(a, b, t, a, t, u);
    });
  return { v, f };
}
/** The full model's colour nearest each new triangle, averaged over its corners and centre. */
function recolour(mesh, near) {
  const { v, f } = mesh,
    out = [],
    sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  for (let t = 0; t < f.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) =>
        v.slice(f[t + k] * 3, f[t + k] * 3 + 3),
      ),
      n = cross(sub(b, a), sub(c, a)),
      l = Math.hypot(...n) || 1,
      mean = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3),
      sum = [0, 0, 0];
    let weight = 0;
    for (const at of [
      mean,
      ...[a, b, c].map((q) => q.map((x, k) => x * 0.6 + mean[k] * 0.4)),
    ]) {
      let best = Infinity,
        found = 0;
      for (let s = 0; s < near.count; s++) {
        const d =
            (near.mid[s * 3] - at[0]) ** 2 +
            (near.mid[s * 3 + 1] - at[1]) ** 2 +
            (near.mid[s * 3 + 2] - at[2]) ** 2,
          facing =
            (near.n[s * 3] * n[0] +
              near.n[s * 3 + 1] * n[1] +
              near.n[s * 3 + 2] * n[2]) /
            l,
          score = d * (1.15 - facing);
        if (score < best) {
          best = score;
          found = s;
        }
      }
      for (let k = 0; k < 3; k++) sum[k] += near.tone[found * 3 + k];
      weight++;
    }
    out.push(...sum.map((x) => x / weight));
  }
  return out;
}
/** As the compact encoding: millimetre-quantised (after `unit`), a small shared palette. */
function encode({ v, f, colour }, unit) {
  const slots = new Map(),
    points = [],
    faces = [],
    c = [],
    palette = [],
    shades = new Map();
  for (let t = 0; t < f.length; t += 3) {
    const corners = [0, 1, 2].map((k) => {
      const q = [0, 1, 2].map((a) =>
          Math.round(v[f[t + k] * 3 + a] * unit * 1000),
        ),
        key = q.join();
      if (!slots.has(key)) {
        slots.set(key, points.length / 3);
        points.push(...q);
      }
      return slots.get(key);
    });
    if (new Set(corners).size < 3) continue;
    const shade = colour
        .slice(t, t + 3)
        // Steps even to the eye: finer in the darks.
        .map((x) => +((Math.round(Math.sqrt(x) * 40) / 40) ** 2).toFixed(4)),
      key = shade.join();
    if (!shades.has(key)) {
      shades.set(key, palette.length / 3);
      palette.push(...shade);
    }
    faces.push(...corners);
    c.push(shades.get(key));
  }
  return { v: points, f: faces, c, p: palette };
}
/** What the game rebuilds from an encoding, for judging it as it will be drawn. */
const decode = (m, unit) => ({
  v: m.v.map((x) => x / 1000 / unit),
  f: m.f,
  colour: m.c.flatMap((k) => m.p.slice(k * 3, k * 3 + 3)),
});

await MeshoptSimplifier.ready;
const server = await createServer({
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
  }),
  result = {},
  sheet = {};
let failed = false;
try {
  for (const {
    key,
    from,
    node,
    build,
    target,
    limbs = true,
    plant = false,
  } of DISTANT_SOURCES) {
    if (only && !only.includes(key)) continue;
    const load = (path) => server.ssrLoadModule(path),
      geometry = from.endsWith('.glb')
        ? await fromLibrary(from, node, load)
        : await build(await load(from), load),
      near = read(geometry),
      size = Math.max(...near.size),
      // About four decimal digits over the shape, whatever its size.
      unit = 10 ** Math.max(0, Math.round(Math.log10(3 / size))),
      welded = weld(near),
      candidates = [];
    for (const share of [1, 0.8]) {
      const t = target * share;
      candidates.push([
        'collapse',
        { v: welded.v, f: collapse(welded, t, false) },
      ]);
      candidates.push(['prune', { v: welded.v, f: collapse(welded, t, true) }]);
      candidates.push(['cluster', { v: welded.v, f: cluster(welded, t) }]);
      for (const every of [1, 2, 3, 4, 5, 6])
        // As broad as it takes to cover what they all cover.
        for (let k = 0, wide = 1; k < 3; k++) {
          const m = thin(welded, every, t, wide);
          if (!m) break;
          candidates.push([`thin ${every} x${wide.toFixed(2)}`, m]);
          const { area } = compare(near, { ...m, colour: m.f.map(() => 1) });
          wide *= Math.min(1.6, Math.max(0.6, area ** -0.9));
        }
      if (share === 1 && plant)
        for (const every of [1, 2])
          for (let k = 0, wide = 1.2; k < 3; k++) {
            const m = leaves(welded, every, wide);
            if (m.f.length / 3 > t * 1.12) break;
            candidates.push([`leaves ${every} x${wide.toFixed(2)}`, m]);
            const { area } = compare(near, { ...m, colour: m.f.map(() => 1) });
            wide *= Math.min(1.6, Math.max(0.6, area ** -0.9));
          }
      if (share === 1 && limbs)
        for (const every of [1, 2, 3])
          for (const bent of [false, true])
            // As broad as it takes to cover what the full limbs cover.
            for (let k = 0, wide = 1; k < 4; k++) {
              const m = spikes(welded, every, bent, wide, t, plant);
              if (!m || m.f.length / 3 > t * 1.12) break;
              candidates.push([
                `spikes ${every}${bent ? ' bent' : ''} x${wide.toFixed(2)}`,
                m,
              ]);
              const { area } = compare(near, {
                ...m,
                colour: m.f.map(() => 1),
              });
              wide *= Math.min(2, Math.max(0.4, area ** -0.9));
            }
    }
    let best;
    const tried = [];
    for (const [how, m] of candidates) {
      const count = m.f.length / 3;
      if (!count || count > target * 1.12) continue;
      const colour = recolour(m, near),
        // As bright, overall, as the full model is at this size.
        { gain } = compare(near, { ...m, colour }),
        mesh = encode(
          { ...m, colour: colour.map((x, i) => Math.min(1, x * gain[i % 3])) },
          unit,
        ),
        far = decode(mesh, unit),
        c = compare(near, far),
        score = c.outline - 1.5 * Math.abs(1 - c.area) - 2 * c.colour;
      tried.push(`${how} ${mesh.f.length / 3}: ${score.toFixed(3)}`);
      if (!best || score > best.score)
        best = { how, mesh, unit, far, score, ...c };
    }
    if (!best) throw Error(`${key}: nothing fits ${target} triangles`);
    result[key] = {
      unit,
      of: [...near.lo, ...near.hi].map((x) => Number(x.toPrecision(7))),
      ...best.mesh,
    };
    sheet[key] = {
      near: { v: near.p, colour: near.tone },
      far: best.far,
    };
    if (process.argv.includes('--verbose')) console.log(tried.join('\n'));
    console.log(
      `${key}: ${near.count} -> ${best.mesh.f.length / 3} (${best.how}); outline ${best.outline.toFixed(3)}, area ${best.area.toFixed(3)}, colour ${best.colour.toFixed(3)}`,
    );
  }
} finally {
  await server.close();
}
if (arg('sheet')) writeFileSync(arg('sheet'), JSON.stringify(sheet));
if (!only) {
  const text = `// Generated by tools/art/lowpoly/distant_shapes.mjs from the full models. Do not edit by hand.
import type { DistantShape } from './distantShape';
/** The distant stand-ins, by prop, in the compact encoding (positions in 1/(1000 unit) m). */
export const DISTANT_SHAPES = {
${Object.entries(result)
  .map(([k, m]) => `  // prettier-ignore\n  ${k}: ${JSON.stringify(m)},`)
  .join('\n')}
} as const satisfies Readonly<Record<string, DistantShape>>;
`;
  if (check) {
    if (readFileSync(OUT, 'utf8') !== text) failed = true;
    console.log(failed ? 'distantShapes.ts is out of date' : 'up to date');
  } else writeFileSync(OUT, text);
}
process.exit(failed ? 1 : 0);
