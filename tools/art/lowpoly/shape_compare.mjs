/* Reading, welding and comparing prop shapes as they look when small: shared by the distant-shape
 * tool and its test. */

/** Triangles of a geometry as plain numbers: corners, flat normals, middles and mean colours. */
export function read(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry,
    p = Array.from(g.getAttribute('position').array),
    c = g.getAttribute('color'),
    count = p.length / 9,
    n = [],
    mid = [],
    tone = [],
    lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < count; t++) {
    const q = p.slice(t * 9, t * 9 + 9),
      u = [q[3] - q[0], q[4] - q[1], q[5] - q[2]],
      w = [q[6] - q[0], q[7] - q[1], q[8] - q[2]],
      x = [
        u[1] * w[2] - u[2] * w[1],
        u[2] * w[0] - u[0] * w[2],
        u[0] * w[1] - u[1] * w[0],
      ],
      l = Math.hypot(...x) || 1;
    n.push(...x.map((a) => a / l));
    for (let k = 0; k < 3; k++) {
      mid.push((q[k] + q[k + 3] + q[k + 6]) / 3);
      const get = (i) => (c ? [c.getX(i), c.getY(i), c.getZ(i)][k] : 1);
      tone.push((get(t * 3) + get(t * 3 + 1) + get(t * 3 + 2)) / 3);
      lo[k] = Math.min(lo[k], q[k], q[k + 3], q[k + 6]);
      hi[k] = Math.max(hi[k], q[k], q[k + 3], q[k + 6]);
    }
  }
  return { count, p, n, mid, tone, lo, hi, size: hi.map((x, k) => x - lo[k]) };
}

/** The same triangles sharing every corner that lies in the same place. */
export function weld(near) {
  const step = Math.max(...near.size) * 2e-4,
    slots = new Map(),
    v = [],
    f = [];
  for (let t = 0; t < near.count; t++) {
    const corners = [0, 1, 2].map((k) => {
      const q = near.p.slice(t * 9 + k * 3, t * 9 + k * 3 + 3),
        key = q.map((x) => Math.round(x / step)).join();
      if (!slots.has(key)) {
        slots.set(key, v.length / 3);
        v.push(...q);
      }
      return slots.get(key);
    });
    if (new Set(corners).size === 3) f.push(...corners);
  }
  return { v, f };
}

/** The connected parts of a welded mesh, as lists of corner indices. */
export function componentsOf({ v, f }) {
  const parent = Array.from({ length: v.length / 3 }, (_, i) => i),
    root = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
  for (let t = 0; t < f.length; t += 3) {
    parent[root(f[t])] = root(f[t + 1]);
    parent[root(f[t + 1])] = root(f[t + 2]);
  }
  const parts = new Map();
  for (let t = 0; t < f.length; t += 3) {
    const r = root(f[t]);
    if (!parts.has(r)) parts.set(r, []);
    parts.get(r).push(f[t], f[t + 1], f[t + 2]);
  }
  return [...parts.values()];
}

/** How small the shapes are compared: across the picture (px), at 2x2 samples a pixel. */
export const VIEW = { size: 40, samples: 2, turns: 5, tilts: [0.35, 1.0] };
/** Coverage (0..1) and summed lit colour per pixel of `mesh`, seen along one direction. */
export function picture(mesh, centre, radius, yaw, tilt) {
  const N = VIEW.size * VIEW.samples,
    depth = new Float64Array(N * N).fill(-Infinity),
    shade = new Float64Array(N * N * 3),
    cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    ct = Math.cos(tilt),
    st = Math.sin(tilt),
    at = (i) => {
      const x = mesh.v[i * 3] - centre[0],
        y = mesh.v[i * 3 + 1] - centre[1],
        z = mesh.v[i * 3 + 2] - centre[2],
        u = x * cy - z * sy,
        w = x * sy + z * cy;
      return [
        ((u / radius) * 0.5 + 0.5) * N,
        (((y * ct - w * st) / radius) * 0.5 + 0.5) * N,
        y * st + w * ct,
      ];
    };
  for (let t = 0; t < mesh.f.length; t += 3) {
    const [a, b, c] = [at(mesh.f[t]), at(mesh.f[t + 1]), at(mesh.f[t + 2])],
      area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (!area) continue;
    const e1 = [b[0] - a[0], b[1] - a[1], ((b[2] - a[2]) / radius) * 0.5 * N],
      e2 = [c[0] - a[0], c[1] - a[1], ((c[2] - a[2]) / radius) * 0.5 * N],
      n = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ],
      l = Math.hypot(...n) || 1,
      side = n[2] < 0 ? -1 : 1,
      // Lit from above and a little to one side, as the water lights everything.
      light =
        0.45 +
        0.55 *
          Math.max(0, ((n[1] * 0.85 + n[0] * 0.25 + n[2] * 0.46) / l) * side),
      x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 0.5)),
      x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0]))),
      y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 0.5)),
      y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5,
          py = y + 0.5,
          s =
            ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area,
          r =
            ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area;
        if (s < 0 || r < 0 || s + r > 1) continue;
        const z = a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * r,
          i = y * N + x;
        if (z <= depth[i]) continue;
        depth[i] = z;
        for (let k = 0; k < 3; k++)
          shade[i * 3 + k] = mesh.colour[t + k] * light;
      }
  }
  const S = VIEW.size,
    q = VIEW.samples,
    cover = new Float64Array(S * S),
    colour = new Float64Array(S * S * 3);
  for (let i = 0; i < N * N; i++) {
    if (depth[i] === -Infinity) continue;
    const o = Math.floor(Math.floor(i / N) / q) * S + Math.floor((i % N) / q);
    cover[o] += 1 / (q * q);
    for (let k = 0; k < 3; k++) colour[o * 3 + k] += shade[i * 3 + k] / (q * q);
  }
  return { cover, colour };
}
/** A slight blur: at this size a spine a pixel to one side is the same spine. */
function soften(a, stride) {
  const S = VIEW.size,
    out = new Float64Array(a.length);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      for (let k = 0; k < stride; k++) {
        let sum = 0,
          w = 0;
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) {
            if (x + i < 0 || x + i >= S || y + j < 0 || y + j >= S) continue;
            const g = (i ? 1 : 2) * (j ? 1 : 2);
            sum += a[((y + j) * S + x + i) * stride + k] * g;
            w += g;
          }
        out[(y * S + x) * stride + k] = sum / w;
      }
  return out;
}
/**
 * How alike two shapes look when small: `outline` (1: the same pixels covered), `area` (covered by
 * the second over the first) and `colour` (mean difference over what is covered, 0..1).
 */
export function compare(near, far) {
  const full = {
      v: near.p,
      f: Array.from({ length: near.count * 3 }, (_, i) => i),
      colour: near.tone,
    },
    centre = near.lo.map((x, k) => (x + near.hi[k]) / 2),
    radius = Math.hypot(...near.size) / 2;
  let common = 0,
    either = 0,
    a = 0,
    b = 0,
    drift = 0;
  const tones = [0, 0, 0, 0, 0, 0];
  for (const tilt of VIEW.tilts)
    for (let i = 0; i < VIEW.turns; i++) {
      const yaw = (i / VIEW.turns) * Math.PI * 2 + tilt,
        [p, q] = [full, far].map((m) => {
          const s = picture(m, centre, radius, yaw, tilt);
          return { cover: soften(s.cover, 1), colour: soften(s.colour, 3) };
        });
      for (let k = 0; k < p.cover.length; k++) {
        common += Math.min(p.cover[k], q.cover[k]);
        either += Math.max(p.cover[k], q.cover[k]);
        a += p.cover[k];
        b += q.cover[k];
        for (let c = 0; c < 3; c++) {
          tones[c] += p.colour[k * 3 + c];
          tones[c + 3] += q.colour[k * 3 + c];
        }
        const w = Math.min(p.cover[k], q.cover[k]);
        if (w > 0.05)
          for (let c = 0; c < 3; c++)
            drift +=
              (Math.abs(
                p.colour[k * 3 + c] / p.cover[k] -
                  q.colour[k * 3 + c] / q.cover[k],
              ) *
                w) /
              3;
      }
    }
  return {
    outline: common / either,
    area: b / a,
    colour: drift / common,
    /** What the second's colours must be multiplied by to match the first's on average. */
    gain: [0, 1, 2].map((c) => tones[c] / a / (tones[c + 3] / b || 1)),
  };
}
