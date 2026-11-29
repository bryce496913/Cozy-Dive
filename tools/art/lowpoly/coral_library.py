"""Pass 022c: the stylised coral library (pastel tubes, spikes and gradients).

    python3 tools/art/lowpoly/coral_library.py

Writes `src/environment/shared/coralMeshes.ts` and the Blender source
`tools/art/lowpoly/sources/coral-library.blend`.

The look follows the user's references (stylised low-poly coral packs): smooth rounded forms with
few sides, soft pastel colour gradients from base to tip, contrasting tips, and hollow open mouths
on tube corals. Each family keeps its name and envelope (base at y = 0, centred footprint, the
family's height), so placements, colliders and habitat anchors are unchanged:

- branching -> staghorn spikes: tapering forked branches with contrasting tips;
- massive   -> finger-tube cluster: a tight bunch of fat tubes with open mouths;
- brain     -> brain dome: smooth meandering ridges in two contrasting tones;
- plate     -> layered plates fading to a pale rim, on a broad core;
- fan       -> fine gorgonian: thin forking branches, golden by default;
- soft      -> tube sponge: long tubes radiating from a foot, open mouths.

Meshes carry one colour per vertex (`vc`, palette indices) and are drawn with smooth normals, so
the gradients and the rounded shading survive at runtime.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
VARIANTS = 4
HEIGHT = {'branching': 1.08, 'massive': 0.83, 'brain': 0.83, 'plate': 0.8, 'fan': 0.94, 'soft': 0.93}
MAX_HALF_WIDTH = 0.85

# Per variant: (base, body, tip, mouth). Pastel, as in the references.
PALETTES = {
    'branching': [
        ('#5b6fae', '#8fa6dc', '#f08aa8', '#f08aa8'),  # periwinkle, pink tips
        ('#8a8f5a', '#d8d6a0', '#f2789a', '#f2789a'),  # sage-cream, pink tips
        ('#6a5a9a', '#b29ad8', '#ffc4dc', '#ffc4dc'),  # lilac, blush tips
        ('#3f7f8a', '#7cc4c8', '#ffe08a', '#ffe08a'),  # aqua, butter tips
    ],
    'massive': [
        ('#c96a3a', '#f4a66e', '#ffd4b0', '#e2582e'),  # peach tubes, orange mouths
        ('#7a5aa8', '#b08ad8', '#e8c8f4', '#5a3a88'),  # lilac tubes
        ('#5a9a6a', '#9ed89a', '#e8f8c8', '#3f7a4a'),  # mint tubes
        ('#c95a6a', '#f08a9a', '#ffd0d8', '#a83a4a'),  # coral pink tubes
    ],
    'brain': [
        ('#4f7a4a', '#7fae66', '#f0a35a', '#4f7a4a'),  # green with orange ridges
        ('#6a5a3a', '#a8946a', '#ead8a0', '#6a5a3a'),  # tan with cream ridges
        ('#a85a3a', '#e08a5a', '#ffd89a', '#a85a3a'),  # rust with cream ridges
        ('#4a6a4a', '#7a9a6e', '#d8e8a0', '#4a6a4a'),  # sage with lime ridges
    ],
    'plate': [
        ('#b0603a', '#e8946a', '#ffd8bc', '#b0603a'),  # apricot table
        ('#5a6aa8', '#8a9ad8', '#e0e8ff', '#5a6aa8'),  # blue table
        ('#8a5a9a', '#c08ad0', '#f4d8f8', '#8a5a9a'),  # orchid table
        ('#6a8a4a', '#a8c878', '#ecf8c8', '#6a8a4a'),  # lime table
    ],
    'fan': [
        ('#b08a1a', '#e8c040', '#fff0a0', '#e8c040'),  # gold
        ('#c0601a', '#f09040', '#ffd8a0', '#f09040'),  # amber
        ('#a83a6a', '#e0709a', '#ffc8dc', '#e0709a'),  # rose
        ('#3a8a9a', '#6ac8d0', '#d0f8f8', '#6ac8d0'),  # teal
    ],
    'soft': [
        ('#8a6ab8', '#b79ae0', '#ffb8d8', '#ff8ab8'),  # lilac tubes, pink mouths
        ('#e07a4a', '#f8a878', '#fff0e0', '#ff6a3a'),  # peach-white tubes, orange mouths
        ('#5ab08a', '#a8e0a0', '#e0f8d8', '#5ac8d8'),  # green tubes, aqua mouths
        ('#d86a8a', '#f4a0b8', '#fff0f4', '#e04a6a'),  # pink tubes
    ],
}


def hexc(c: str) -> np.ndarray:
    c = c.lstrip('#')
    return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def linear(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Mesh:
    """Triangles with one colour per vertex (sRGB 0..1), in game space (y up)."""

    def __init__(self) -> None:
        self.v: list[np.ndarray] = []
        self.c: list[np.ndarray] = []
        self.f: list[tuple[int, int, int]] = []

    def vert(self, p, colour) -> int:
        self.v.append(np.asarray(p, float))
        self.c.append(np.asarray(colour, float))
        return len(self.v) - 1

    def tri(self, a, b, c) -> None:
        self.f.append((a, b, c))

    def quad(self, a, b, c, d) -> None:
        self.f.append((a, b, c))
        self.f.append((a, c, d))


def gradient(pal, t: float) -> np.ndarray:
    """Base -> body over the lower half, body through the middle, body -> tip over the top."""
    base, body, tip = hexc(pal[0]), hexc(pal[1]), hexc(pal[2])
    if t < 0.5:
        return base + (body - base) * (t / 0.5)
    if t < 0.72:
        return body
    return body + (tip - body) * min(1.0, (t - 0.72) / 0.28)


def frame(d: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    d = d / np.linalg.norm(d)
    up = np.array([0.0, 1.0, 0.0]) if abs(d[1]) < 0.95 else np.array([1.0, 0.0, 0.0])
    n = np.cross(d, up)
    n /= np.linalg.norm(n)
    return n, np.cross(n, d)


def limb(m: Mesh, pts, radii, sides: int, pal, t0: float, t1: float, end: str) -> None:
    """A smooth tube along `pts`, coloured along its length from t0 to t1. `end` is 'open' (a
    hollow mouth with a rolled lip), 'round' (a rounded cap) or 'point' (a tapered spike)."""
    pts = [np.asarray(p, float) for p in pts]
    angles = np.linspace(0, math.tau, sides, endpoint=False)
    rings = []
    for i, p in enumerate(pts):
        n, bn = frame(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
        col = gradient(pal, t0 + (t1 - t0) * i / (len(pts) - 1))
        rings.append([m.vert(p + (n * math.cos(a) + bn * math.sin(a)) * radii[i], col) for a in angles])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            m.quad(r0[j], r0[k], r1[k], r1[j])
    foot_v = m.vert(pts[0], gradient(pal, t0))
    for j in range(sides):
        m.tri(foot_v, rings[0][(j + 1) % sides], rings[0][j])
    tip, d = pts[-1], pts[-1] - pts[-2]
    d = d / np.linalg.norm(d)
    n, bn = frame(d)
    r = radii[-1]
    if end == 'point':
        apex = m.vert(tip + d * r * 2.2, gradient(pal, 1.0))
        for j in range(sides):
            m.tri(rings[-1][j], rings[-1][(j + 1) % sides], apex)
    elif end == 'round':
        cap = gradient(pal, t1)
        mid = [m.vert(tip + d * r * 0.55 + (n * math.cos(a) + bn * math.sin(a)) * r * 0.8, cap) for a in angles]
        for j in range(sides):
            k = (j + 1) % sides
            m.quad(rings[-1][j], rings[-1][k], mid[k], mid[j])
        apex = m.vert(tip + d * r * 0.85, cap)
        for j in range(sides):
            m.tri(mid[j], mid[(j + 1) % sides], apex)
    else:
        # Bright, saturated mouths (as in the references), only a little deeper inside.
        lip_c, mouth_c = gradient(pal, 1.0), hexc(pal[3])
        lip = [m.vert(tip + d * r * 0.3 + (n * math.cos(a) + bn * math.sin(a)) * r * 1.3, lip_c) for a in angles]
        inner = [m.vert(tip + d * r * 0.2 + (n * math.cos(a) + bn * math.sin(a)) * r * 0.85, mouth_c) for a in angles]
        # A shallow cup whose floor faces up the tube, so the light reaches the bright mouth.
        deep = [m.vert(tip - d * r * 0.22 + (n * math.cos(a) + bn * math.sin(a)) * r * 0.6, mouth_c) for a in angles]
        bottom = m.vert(tip - d * r * 0.28, mouth_c)
        for j in range(sides):
            k = (j + 1) % sides
            m.quad(rings[-1][j], rings[-1][k], lip[k], lip[j])
            m.quad(lip[j], lip[k], inner[k], inner[j])
            m.quad(inner[j], inner[k], deep[k], deep[j])
            m.tri(deep[j], deep[k], bottom)


def foot(m: Mesh, radius: float, height: float, sides: int, pal, rnd) -> None:
    """A low rounded encrusting foot."""
    rings = []
    for rr, y in [(1.0, 0.0), (0.92, 0.5), (0.6, 0.9)]:
        rings.append([m.vert((math.cos(a) * radius * rr * (1 + rnd.uniform(-0.06, 0.06)), height * y,
                              math.sin(a) * radius * rr * (1 + rnd.uniform(-0.06, 0.06))),
                             gradient(pal, 0.05 + 0.1 * y))
                      for a in np.linspace(0, math.tau, sides, endpoint=False)])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            m.quad(r0[j], r0[k], r1[k], r1[j])
    top = m.vert((0, height, 0), gradient(pal, 0.15))
    for j in range(sides):
        m.tri(rings[-1][j], rings[-1][(j + 1) % sides], top)
    base = m.vert((0, 0, 0), gradient(pal, 0.0))
    for j in range(sides):
        m.tri(base, rings[0][(j + 1) % sides], rings[0][j])


def curve(start, direction, length, rnd, segments, lift=0.1):
    """A gently bending path, rising a little as it goes."""
    d = np.asarray(direction, float)
    d /= np.linalg.norm(d)
    n, _ = frame(d)
    sway = rnd.uniform(-1, 1) * 0.12
    return [np.asarray(start, float) + d * length * (s / segments)
            + n * math.sin(s / segments * math.pi) * sway * length
            + np.array([0, lift * length * (s / segments) ** 2, 0]) for s in range(segments + 1)]


def rng(family: str, variant: int):
    return np.random.default_rng(sum(map(ord, family)) * 7919 + variant * 104729 + 22)


# ====================================================================== families


def branching(variant, detail, pal):
    """Staghorn spikes: tapering branches that fork once, ending in contrasting pointed tips."""
    rnd, m = rng('branching', variant), Mesh()
    sides = 5 if detail else 4
    # Pass 026b: a small rounded foot that seats into the rock (a wide one read as a flat pad).
    foot(m, 0.2, 0.12, 9 if detail else 6, pal, rnd)
    primaries = (7 if detail else 5) + variant % 2
    for i in range(primaries):
        a = i / primaries * math.tau + rnd.uniform(-0.3, 0.3)
        out = rnd.uniform(0.2, 0.5)
        d = (math.cos(a) * out, 1.0, math.sin(a) * out)
        pts = curve((math.cos(a) * 0.1, 0.06, math.sin(a) * 0.1), d, rnd.uniform(0.5, 0.72), rnd, 3)
        limb(m, pts, [0.06, 0.052, 0.044, 0.038], sides, pal, 0.1, 0.62, 'round')
        for k in range(2):
            ta = a + (k - 0.5) * rnd.uniform(0.5, 0.9)
            td = (math.cos(ta) * out * 0.8, 1.2, math.sin(ta) * out * 0.8)
            tp = curve(pts[-1] - np.array([0, 0.02, 0]), td, rnd.uniform(0.22, 0.34), rnd, 2)
            limb(m, tp, [0.036, 0.032, 0.028], sides, pal, 0.62, 1.0, 'round')
    return m


def massive(variant, detail, pal):
    """Finger-tube cluster: a tight bunch of fat tubes of varied height with open mouths."""
    rnd, m = rng('massive', variant), Mesh()
    sides = 8 if detail else 6
    foot(m, 0.36, 0.2, 10 if detail else 7, pal, rnd)
    for _ in range(9 if detail else 6):
        a = rnd.uniform(0, math.tau)
        r = math.sqrt(rnd.random()) * 0.38
        x, z = math.cos(a) * r, math.sin(a) * r
        w = rnd.uniform(0.085, 0.13)
        pts = curve((x, 0.05, z), (x * 0.5, 1.0, z * 0.5), rnd.uniform(0.35, 0.8) * (1 - r * 0.6), rnd, 2, lift=0.0)
        limb(m, pts, [w * 0.85, w, w * 1.05], sides, pal, 0.15, 1.0, 'open')
    return m


def brain(variant, detail, pal):
    """Brain dome: smooth meandering ridges in two contrasting tones."""
    rnd, m = rng('brain', variant), Mesh()
    rings_n, sides = (14, 28) if detail else (9, 18)
    k1, k2, ph = 4 + variant % 3, 3 + (variant + 1) % 3, rnd.uniform(0, math.tau)
    body, ridge, base_c = hexc(pal[1]), hexc(pal[2]), hexc(pal[0])

    def meander(a, t):
        return math.sin(t * (9 + variant) + 0.9 * math.sin(a * k1 + ph) + 0.5 * math.sin(a * k2))

    rows = []
    for i in range(rings_n + 1):
        t = i / rings_n
        rr = 0.74 * math.sin((1 - t) * math.pi * 0.5 + 1e-4) ** 0.75
        y = 0.78 * math.sin(t * math.pi * 0.5) ** 0.9
        row = []
        for j in range(sides):
            a = j / sides * math.tau + (math.pi / sides if i % 2 else 0)
            w = meander(a, t)
            lift = 0.03 * max(0.0, w)
            band = 1 / (1 + math.exp(-w * 5))  # a soft-edged two-tone band
            col = body + (ridge - body) * band if i else base_c
            row.append(m.vert((math.cos(a) * rr * (1 + lift), y * (1 + lift * 0.5), math.sin(a) * rr * (1 + lift)), col))
        rows.append(row)
    for i in range(rings_n):
        lo, hi = rows[i], rows[i + 1]
        for j in range(sides):
            k = (j + 1) % sides
            if i % 2 == 0:
                m.tri(lo[j], lo[k], hi[j])
                m.tri(lo[k], hi[k], hi[j])
            else:
                m.tri(lo[j], lo[k], hi[k])
                m.tri(lo[j], hi[k], hi[j])
    crown = m.vert((0, 0.79, 0), body)
    for j in range(sides):
        m.tri(rows[-1][j], rows[-1][(j + 1) % sides], crown)
    base = m.vert((0, 0, 0), base_c)
    for j in range(sides):
        m.tri(base, rows[0][(j + 1) % sides], rows[0][j])
    return m


def plate(variant, detail, pal):
    """Layered table plates on a stout stem, each fading from the body colour to a pale rim."""
    rnd, m = rng('plate', variant), Mesh()
    sides = 16 if detail else 10
    # A broad, tapering encrusting core that rises to the top tier (the plates whorl out of it,
    # never from a thin stalk).
    limb(m, curve((0, 0, 0), (0.05, 1, 0.02), 0.62, rnd, 3, lift=0), [0.36, 0.27, 0.19, 0.12],
         10 if detail else 7, pal, 0.0, 0.45, 'round')
    for tier in range(3):
        reach = 0.78 - tier * 0.18
        lift = 0.22 + tier * 0.2
        ph = rnd.uniform(0, math.tau)
        off = np.array([math.cos(ph) * 0.08, 0, math.sin(ph) * 0.08])
        ct = m.vert(off + [0, lift + 0.04, 0], gradient(pal, 0.5))
        cb = m.vert(off + [0, lift - 0.03, 0], hexc(pal[0]))
        top, mid, rim, under = [], [], [], []
        for j in range(sides):
            a = j / sides * math.tau
            r = reach * (0.85 + 0.12 * math.sin(a * 3 + ph) + 0.06 * math.sin(a * 5 + ph))
            ca, sa = math.cos(a), math.sin(a)
            up = 0.06 + 0.03 * math.sin(a * 2 + ph)
            mid.append(m.vert(off + [ca * r * 0.55, lift + 0.03 + up * 0.4, sa * r * 0.55], gradient(pal, 0.7)))
            top.append(m.vert(off + [ca * r, lift + up, sa * r], gradient(pal, 1.0)))
            rim.append(m.vert(off + [ca * r * 1.02, lift + up - 0.025, sa * r * 1.02], gradient(pal, 0.9)))
            under.append(m.vert(off + [ca * r * 0.55, lift - 0.02 + up * 0.3, sa * r * 0.55], hexc(pal[0])))
        for j in range(sides):
            k = (j + 1) % sides
            m.tri(ct, mid[k], mid[j])
            m.quad(mid[j], mid[k], top[k], top[j])
            m.quad(top[j], top[k], rim[k], rim[j])
            m.quad(rim[j], rim[k], under[k], under[j])
            m.tri(cb, under[j], under[k])
    return m


def fan(variant, detail, pal):
    """Fine gorgonian: thin forking branches in a loose fan."""
    rnd, m = rng('fan', variant), Mesh()
    sides = 4 if detail else 3
    depth_max = 3 if detail else 2

    def grow(start, angle, length, r, depth, t0):
        d = (math.sin(angle), math.cos(angle), rnd.uniform(-0.05, 0.05))
        pts = curve(start, d, length, rnd, 2, lift=0.05)
        t1 = min(1.0, t0 + 0.3)
        limb(m, pts, [r, r * 0.85, r * 0.7], sides, pal, t0, t1, 'round')
        if depth >= depth_max:
            return
        for k in range(2):
            grow(pts[-1], angle + (k - 0.5) * rnd.uniform(0.5, 0.85), length * rnd.uniform(0.7, 0.85),
                 r * 0.72, depth + 1, t1)

    foot(m, 0.12, 0.05, 6, pal, rnd)
    trunk = curve((0, 0.02, 0), (0, 1, 0), 0.18, rnd, 1, lift=0)
    limb(m, trunk, [0.045, 0.038], sides + 1, pal, 0.0, 0.15, 'round')
    mains = 4
    for i in range(mains):
        ang = -1.1 + 2.2 * i / (mains - 1) + rnd.uniform(-0.1, 0.1)
        grow(trunk[-1], ang, 0.26, 0.03, 1, 0.15)
    return m


def soft(variant, detail, pal):
    """Tube sponge: long tubes radiating up and out from a central foot, with open mouths."""
    rnd, m = rng('soft', variant), Mesh()
    sides = 8 if detail else 6
    foot(m, 0.16, 0.12, 9 if detail else 6, pal, rnd)
    count = 9 if detail else 6
    for i in range(count):
        a = i / count * math.tau + rnd.uniform(-0.3, 0.3)
        out = rnd.uniform(0.12, 0.5)
        w = rnd.uniform(0.05, 0.075)
        pts = curve((math.cos(a) * 0.06, 0.05, math.sin(a) * 0.06), (math.cos(a) * out, 1.0, math.sin(a) * out),
                    rnd.uniform(0.5, 0.95) * (1.1 - out * 0.35), rnd, 3, lift=0.15)
        limb(m, pts, [w * 0.8, w, w * 1.05, w * 1.12], sides, pal, 0.1, 1.0, 'open')
    return m


FAMILIES = {'branching': branching, 'massive': massive, 'brain': brain, 'plate': plate, 'fan': fan, 'soft': soft}


def normalise(m: Mesh, family: str) -> None:
    """Base at y = 0, centred footprint, the family's height; footprint capped."""
    p = np.array(m.v)
    lo, hi = p.min(0), p.max(0)
    p[:, 0] -= (lo[0] + hi[0]) / 2
    p[:, 2] -= (lo[2] + hi[2]) / 2
    p[:, 1] -= lo[1]
    k = HEIGHT[family] / (hi[1] - lo[1])
    half = max(np.abs(p[:, 0]).max(), np.abs(p[:, 2]).max()) * k
    if half > MAX_HALF_WIDTH:
        k *= MAX_HALF_WIDTH / half
    m.v = list(p * k)


def compact(m: Mesh) -> dict:
    """Unique positions in millimetres, triangles as indices, and a palette index per vertex into
    linear RGB (quantised to 1/48 steps to keep the palette small)."""
    palette: dict[tuple, int] = {}
    vc = []
    for c in m.c:
        q = tuple(round(float(x), 3) for x in linear(np.round(np.clip(c, 0, 1) * 48) / 48))
        if q not in palette:
            palette[q] = len(palette)
        vc.append(palette[q])
    return {
        'v': [int(round(x * 1000)) for p in m.v for x in p],
        'f': [i for f in m.f for i in f],
        'vc': vc,
        'p': [x for c in palette for x in c],
    }


def blender_object(name: str, m: Mesh, at, root) -> None:
    import bpy  # noqa: PLC0415

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(p[0], -p[2], p[1]) for p in m.v], [], m.f)
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = True
    col = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(m.c):
        col.data[i].color = (*linear(c), 1.0)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = root
    obj.location = at


def sun_coral():
    """Sea-cave sun coral (Pass 022 shape): nine cups with dark mouths, and a crown of tentacle
    tips for each (the cave animates the crowns)."""
    rnd = np.random.default_rng(35061)
    cups, crowns = Mesh(), Mesh()
    orange, deep, mouth, gold = hexc('#e0661c'), hexc('#c4561a'), hexc('#3a140a'), hexc('#ffc23a')
    for _ in range(9):
        a = rnd.uniform(0, math.tau)
        r = math.sqrt(rnd.random()) * 0.13
        h = 0.04 + rnd.random() * 0.05
        w = 0.018 + rnd.random() * 0.012
        x, z = math.cos(a) * r, math.sin(a) * r
        sides = 7
        ids = []
        for y, rr in [(0.0, w * 0.8), (h * 0.6, w * 0.92), (h, w * 1.05)]:
            ids.append([cups.vert((x + math.cos(k / sides * math.tau) * rr, y, z + math.sin(k / sides * math.tau) * rr),
                                  orange if y > 0.02 else deep) for k in range(sides)])
        for i in range(2):
            for k in range(sides):
                n = (k + 1) % sides
                cups.quad(ids[i][k], ids[i][n], ids[i + 1][n], ids[i + 1][k])
        mo = cups.vert((x, h - 0.006, z), mouth)
        for k in range(sides):
            cups.tri(ids[-1][k], ids[-1][(k + 1) % sides], mo)
        base = cups.vert((x, 0.0, z), deep)
        for k in range(sides):
            cups.tri(ids[0][(k + 1) % sides], ids[0][k], base)
        for k in range(8):
            b = k / 8 * math.tau
            root = np.array([x + math.cos(b) * w * 0.85, h, z + math.sin(b) * w * 0.85])
            tip = root + np.array([math.cos(b) * 0.014, 0.024, math.sin(b) * 0.014])
            n, bn = frame(tip - root)
            ring = [crowns.vert(root + (n * math.cos(q) + bn * math.sin(q)) * 0.0045, gold)
                    for q in np.linspace(0, math.tau, 3, endpoint=False)]
            t = crowns.vert(tip, gold)
            for j in range(3):
                crowns.tri(ring[j], ring[(j + 1) % 3], t)
    return cups, crowns


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('CoralLibrary_Root', None)
    bpy.context.collection.objects.link(root)
    out = {}
    for fi, (family, builder) in enumerate(FAMILIES.items()):
        for variant in range(VARIANTS):
            for detail in (1, 0):
                m = builder(variant, detail, PALETTES[family][variant])
                normalise(m, family)
                name = f'{family}_{variant}_{detail}'
                out[name] = compact(m)
                blender_object(name, m, (variant * 2.2, fi * 2.2, -detail * 2.2), root)
                print(f'{name}: {len(m.f)} triangles')
    for name, m in zip(('sunCoralCups', 'sunCoralPolyps'), sun_coral()):
        out[name] = compact(m)
        blender_object(name, m, (-2.2, 0, 0), root)
        print(f'{name}: {len(m.f)} triangles')
    (HERE / 'sources').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'coral-library.blend'), compress=True)
    target = ROOT / 'src/environment/shared/coralMeshes.ts'
    lines = [
        '// Generated by tools/art/lowpoly/coral_library.py from its Blender source',
        '// (tools/art/lowpoly/sources/coral-library.blend). Do not edit by hand.',
        "import type { CompactMesh } from './compactMesh';",
        "export type { CompactMesh } from './compactMesh';",
        '',
        '/** Coral family variants `${family}_${variant}_${detail}` (detail 1 near, 0 far), sun coral. */',
        'export const CORAL_MESHES: Readonly<Record<string, CompactMesh>> = {',
    ]
    for name, d in out.items():
        lines.append(f'  {name}: {json.dumps(d, separators=(",", ":"))},')
    lines.append('};')
    lines.append(f'export const CORAL_VARIANTS = {VARIANTS};')
    target.write_text('\n'.join(lines) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    build()
