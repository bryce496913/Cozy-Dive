"""Pass B8: the last code-built creatures and scenery, authored in Blender in the faceted low-poly
style: the cave's encrusting sponge, tube sponges and sea squirts, the reef's Christmas tree worm,
the lionfish's fin spines, the Antarctic glass sponge, feather star, colossal squid, jellyfish
(bell and arms) and the giant sea spider's body and leg segment.

    python3 tools/art/lowpoly/small_b8.py

Writes `src/creatures/lowPoly/blender/smallMeshesB8.ts` (unindexed flat-shaded triangles with a
linear colour per corner, the generated-geometry contract) and the source
`tools/art/lowpoly/sources/small-b8.blend`.

Each keeps the bounding box of the code-built shape it replaces (FIT: its largest dimension, the
centre of its footprint and its lowest point), so placement, instancing scales, pivots, tank sizes
and every animation (all of them whole-object transforms, or morphs derived from positions) stay
as they were. Shapes tinted per instance carry grey light multipliers, as the code shapes did.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lowpoly as lp  # noqa: E402
from anatomy import _facing  # noqa: E402
from lowpoly import Section as S  # noqa: E402

ROOT = HERE.parents[2]

# The code shapes' bounds (min, max), measured from the functions they replace.
FIT = {
    'encrustingSponge': ((-0.146, -0.004, -0.121), (0.139, 0.069, 0.115)),
    'tubeSponges': ((-0.109, -0.010, -0.088), (0.102, 0.252, 0.090)),
    'seaSquirts': ((-0.053, 0.0, -0.049), (0.057, 0.077, 0.055)),
    'christmasTreeWorm': ((-0.032, -0.007, -0.022), (0.033, 0.038, 0.022)),
    'lionRay': ((-0.004, 0.0, -0.004), (0.004, 1.0, 0.004)),
    'glassSponge': ((-0.365, -0.04, -0.364), (0.402, 1.088, 0.377)),
    'featherStar': ((-0.31, -0.01, -0.296), (0.31, 0.418, 0.296)),
    'colossalSquid': ((-1.489, -0.978, -3.2), (1.489, 0.946, 3.202)),
    'jellyBell': ((-0.336, -0.038, -0.336), (0.336, 0.24, 0.336)),
    'jellyArms': ((-0.345, -2.589, -0.306), (0.338, 0.05, 0.344)),
    'spiderBody': ((-0.035, -0.025, -0.067), (0.035, 0.025, 0.067)),
    'spiderLeg': ((-0.01, 0.0, -0.012), (0.01, 1.0, 0.012)),
    'antarcticSoftCoral': ((-0.2295, 0.0, -0.1913), (0.2295, 0.8904, 0.1913)),
}


def fit(b: lp.Builder, name: str) -> None:
    """Scale uniformly to the code shape's largest dimension; centre its footprint; same lowest point."""
    lo_t, hi_t = (np.array(v, float) for v in FIT[name])
    p = np.array(b.verts)
    lo, hi = p.min(0), p.max(0)
    k = float(np.max(hi_t - lo_t) / np.max(hi - lo))
    p = (p - (lo + hi) / 2) * k
    centre = (lo_t + hi_t) / 2
    p[:, 0] += centre[0]
    p[:, 2] += centre[2]
    p[:, 1] += lo_t[1] - p[:, 1].min()
    b.verts = [row for row in p]


def lin(r: float, g: float | None = None, bl: float | None = None) -> str:
    """The sRGB hex whose linear value is (r, g, b): the code shapes' colours were linear."""
    g = r if g is None else g
    bl = r if bl is None else bl

    def enc(v: float) -> int:
        v = max(0.0, min(1.0, v))
        s = 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055
        return round(s * 255)

    return '#%02x%02x%02x' % (enc(r), enc(g), enc(bl))


def step(c, n, a=0.9, b=1.0):
    """A facet step: faces turned up a little lighter than those turned aside."""
    return a + (b - a) * max(0.0, float(n[1]))


def mound(b, centre, rx, rz, h, part, sides=9):
    """A low faceted dome on the ground (a sponge cushion, a squirt's foot)."""
    cx, cy, cz = centre
    rings = [(1.0, 0.0), (0.92, 0.45), (0.65, 0.85), (0.0, 1.0)]
    idx = []
    for r, y in rings[:-1]:
        idx.append([b.v((cx + math.cos(a) * rx * r, cy + y * h, cz + math.sin(a) * rz * r))
                    for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)])
    top = b.v((cx, cy + h, cz))
    for r0, r1 in zip(idx, idx[1:]):
        for j in range(sides):
            jj = (j + 1) % sides
            b.f((r0[j], r1[j], r1[jj], r0[jj]), part)
    for j in range(sides):
        b.f((idx[-1][j], top, idx[-1][(j + 1) % sides]), part)
    bottom = b.v((cx, cy, cz))
    for j in range(sides):
        b.f((idx[0][(j + 1) % sides], bottom, idx[0][j]), part)


def chimney(b, base, height, r0, r1, part, mouth, sides=6, lean=(0.0, 0.0)):
    """An open-looking tube: a faceted wall rising to a rim, its top a dark sunken mouth."""
    x, y, z = base
    lx, lz = lean
    rings = []
    for t in (0.0, 0.5, 1.0):
        r = r0 + (r1 - r0) * t
        rings.append([b.v((x + lx * t * height + math.cos(a) * r, y + t * height,
                           z + lz * t * height + math.sin(a) * r))
                      for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)])
    for q0, q1 in zip(rings, rings[1:]):
        for j in range(sides):
            jj = (j + 1) % sides
            b.f((q0[j], q1[j], q1[jj], q0[jj]), part)
    # The mouth: sunk a little below the rim.
    pit = b.v((x + lx * height, y + height * 0.9, z + lz * height))
    for j in range(sides):
        b.f((rings[-1][j], pit, rings[-1][(j + 1) % sides]), mouth)
    bottom = b.v((x, y, z))
    for j in range(sides):
        b.f((rings[0][(j + 1) % sides], bottom, rings[0][j]), part)


# ====================================================================== cave scenery


def encrusting_sponge():
    b = lp.Builder()
    mound(b, (0, 0, 0), 0.15, 0.12, 0.05, 'body', sides=11)
    # A few volcano-like oscula with dark openings.
    for x, z, h in ((-0.05, 0.02, 0.03), (0.04, -0.03, 0.022), (0.06, 0.05, 0.018), (-0.01, -0.06, 0.016)):
        chimney(b, (x, 0.03, z), h, 0.022, 0.013, 'osculum', 'mouth', sides=6)

    def colour(part, c, n):
        if part == 'mouth':
            return lin(0.15)
        return lin(0.8 * step(c, n, 0.88, 1.0) if part == 'body' else 0.9)

    return b, colour


def tube_sponges():
    b = lp.Builder()
    mound(b, (0, 0, 0), 0.11, 0.09, 0.03, 'base', sides=9)
    for x, z, h, r, lx, lz in ((0.0, 0.0, 0.25, 0.028, 0.0, 0.0), (0.05, 0.03, 0.18, 0.024, 0.15, 0.1),
                               (-0.05, 0.02, 0.2, 0.025, -0.14, 0.05), (0.02, -0.05, 0.14, 0.022, 0.05, -0.15),
                               (-0.04, -0.04, 0.11, 0.02, -0.1, -0.1)):
        chimney(b, (x, 0.01, z), h, r, r * 1.15, 'tube', 'mouth', sides=7, lean=(lx, lz))

    def colour(part, c, n):
        if part == 'mouth':
            return lin(0.2)
        if part == 'base':
            return lin(0.7)
        # Darker low on each tube, lighter at the rim.
        return lin(min(1.0, 0.6 + 1.3 * max(0.0, c[1])) * step(c, n, 0.9, 1.0))

    return b, colour


def sea_squirts():
    b = lp.Builder()
    for k in range(6):
        a = k * 2.4
        d = 0 if k == 0 else 0.03 + (k % 2) * 0.015
        x, z = math.cos(a) * d, math.sin(a) * d
        h = 0.07 - 0.008 * (k % 3)
        lp.loft(b, [S(0.0, 0.012, 0.012, 0.012, 0), S(h * 0.35, 0.016, 0.016, 0.016, 0),
                    S(h * 0.75, 0.014, 0.014, 0.014, 0), S(h, 0.009, 0.009, 0.009, 0)], 6, f'tunic{k}')
        # The loft runs along x: stand it up at (x, z).
    # Stand every tunic up (lofted along +x, centred on the x axis).
    pts = np.array(b.verts)
    out = []
    per = len(pts) // 6
    for k in range(6):
        a = k * 2.4
        d = 0 if k == 0 else 0.03 + (k % 2) * 0.015
        x, z = math.cos(a) * d, math.sin(a) * d
        for p in pts[k * per:(k + 1) * per]:
            out.append(np.array([x + p[1], p[0], z + p[2]]))
    b.verts = out
    # Two siphons on each.
    for k in range(6):
        a = k * 2.4
        d = 0 if k == 0 else 0.03 + (k % 2) * 0.015
        x, z = math.cos(a) * d, math.sin(a) * d
        h = 0.07 - 0.008 * (k % 3)
        chimney(b, (x, h - 0.004, z), 0.01, 0.006, 0.005, 'siphon', 'mouth', sides=5, lean=(0.4, 0.0))
        chimney(b, (x + 0.006, h * 0.75, z), 0.008, 0.005, 0.004, 'siphon', 'mouth', sides=5, lean=(0.9, 0.2))

    def colour(part, c, n):
        if part == 'mouth':
            return lin(0.55)
        if part == 'siphon':
            return lin(1.0)
        return lin(0.82 * step(c, n, 0.95, 1.12))

    return b, colour


# ====================================================================== reef


def christmas_tree_worm():
    """A pair of Christmas tree worms' crowns: each a feathered ribbon winding up a stalk, wide at
    the foot and closing to a point, the two coiling opposite ways."""
    b = lp.Builder()
    steps, turns = 66, 5.5
    for side in (-1, 1):
        x = side * 0.0165
        ribbon = []
        for i in range(steps + 1):
            u = i / steps
            a, r = side * u * turns * 2 * math.pi, 0.0148 * (1 - u ** 1.3) + 0.0012
            y = 0.0005 + 0.0405 * u
            # The plume cups upwards, every other feather a little longer.
            reach = r * (1.03 if i % 2 else 0.95)
            d = np.array([math.cos(a), 0, math.sin(a)])
            ribbon.append((b.v(np.array([x, y + 0.0022, 0]) + d * 0.001), b.v(np.array([x, y + 0.2 * reach, 0]) + d * reach)))
        for i, (q, r) in enumerate(zip(ribbon, ribbon[1:])):
            _facing(b, (q[0], q[1], r[1]), f'plume{i % 2}', np.array([0, 1.0, 0]))
            _facing(b, (q[0], r[1], r[0]), 'root', np.array([0, 1.0, 0]))
        lp.tube(b, [(x, -0.007, 0), (x, 0.005, 0), (x, 0.0445, 0)], [0.0028, 0.0018, 0.0006], 4, 'stem')

    def colour(part, c, n):
        # Grey light multipliers: each pair takes its colour in the world.
        return lin({'plume0': 1.0, 'plume1': 0.74, 'root': 0.5, 'stem': 0.4}[part])

    return b, colour


def lion_ray():
    b = lp.Builder()
    # A slim, tapering spine banded maroon and cream (tip at +y).
    bands = 7
    for k in range(bands):
        t0, t1 = k / bands, (k + 1) / bands
        r0 = 0.0036 * (1 - t0) + 0.0008
        r1 = 0.0036 * (1 - t1) + 0.0008
        lp.tube(b, [(0, t0, 0), (0, t1, 0)], [r0, r1], 4, f'band{k % 2}')

    def colour(part, c, n):
        return lin(0.6, 0.1, 0.1) if part == 'band0' else lin(1.0, 0.9, 0.8)

    return b, colour


# ====================================================================== Antarctic


def glass_sponge():
    b = lp.Builder()
    sides = 10
    prof = [(0.0, 0.28), (0.12, 0.33), (0.3, 0.36), (0.45, 0.35), (0.6, 0.34), (0.82, 0.37), (1.0, 0.4)]
    rings = []
    for y, r in prof:
        wob = [1 + 0.11 * math.sin(3 * a + y * 7) + 0.05 * math.cos(5 * a) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
        rings.append([b.v((math.cos(a) * r * w + 0.03 * y, y, math.sin(a) * r * w))
                      for a, w in zip(np.linspace(0, 2 * np.pi, sides, endpoint=False), wob)])
    inner = [[b.v((math.cos(a) * 0.32 + 0.03, 0.96, math.sin(a) * 0.32))
              for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)],
             [b.v((math.cos(a) * 0.22 + 0.02, 0.35, math.sin(a) * 0.22))
              for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]]
    for i, (q0, q1) in enumerate(zip(rings, rings[1:])):
        for j in range(sides):
            jj = (j + 1) % sides
            b.f((q0[j], q1[j], q1[jj], q0[jj]), f'wall{i % 2}')
    # The rolled rim down into the dark atrium.
    for j in range(sides):
        jj = (j + 1) % sides
        b.f((rings[-1][j], inner[0][j], inner[0][jj], rings[-1][jj]), 'rim')
        b.f((inner[0][j], inner[1][j], inner[1][jj], inner[0][jj]), 'atrium')
    floor = b.v((0.02, 0.33, 0))
    for j in range(sides):
        b.f((inner[1][j], floor, inner[1][(j + 1) % sides]), 'atrium')
    # A foot spread over the mud.
    foot = [b.v((math.cos(a) * 0.36, -0.04, math.sin(a) * 0.36))
            for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
    for j in range(sides):
        jj = (j + 1) % sides
        b.f((foot[j], rings[0][j], rings[0][jj], foot[jj]), 'foot')
    base = b.v((0, -0.04, 0))
    for j in range(sides):
        b.f((foot[(j + 1) % sides], base, foot[j]), 'foot')

    def colour(part, c, n):
        if part == 'atrium':
            return lin(0.08)
        if part == 'rim':
            return lin(0.9)
        if part == 'foot':
            return lin(0.3)
        return lin((0.8 if part == 'wall0' else 0.7) * step(c, n, 0.9, 1.1))

    return b, colour


def feather_star():
    b = lp.Builder()
    lp.gem(b, (0, 0.05, 0), (0.06, 0.045, 0.06), 'cup', sides=7, rings=3)
    for k in range(10):
        a = k / 10 * 2 * math.pi
        pts, radii = [], []
        for i in range(6):
            t = i / 5
            r = 0.05 + 0.24 * t
            # Out, up, then curling back at the tip.
            y = 0.05 + 0.32 * math.sin(t * math.pi * 0.62) - 0.05 * t ** 3
            pts.append((math.cos(a) * r, y, math.sin(a) * r))
            radii.append(0.011 * (1 - 0.7 * t) + 0.002)
        lp.tube(b, pts, radii, 4, 'arm')
        # Pinnules: a fringe of small spikes along both sides.
        for i in range(1, 5):
            p0 = np.array(pts[i])
            out = np.array([-math.sin(a), 0.0, math.cos(a)])
            for s in (-1, 1):
                lp.cone(b, p0, p0 + out * s * 0.035 + np.array([0, 0.015, 0]), 0.004, 3, 'pinnule')

    def colour(part, c, n):
        return lin(0.95 * step(c, n, 0.85, 1.0))

    return b, colour


def colossal_squid():
    b = lp.Builder()
    # The mantle behind (-z), head and eyes forward, arms trailing to +z (the code shape's frame).
    body = [S(-3.2, 0.06, 0.06, 0.06, 0.2), S(-2.9, 0.35, 0.35, 0.3, 0.2), S(-2.3, 0.5, 0.5, 0.55, 0.2),
            S(-1.4, 0.52, 0.52, 0.6, 0.2), S(-0.5, 0.42, 0.42, 0.5, 0.15), S(-0.1, 0.3, 0.3, 0.36, 0.05),
            S(0.15, 0.34, 0.34, 0.4, 0.05), S(0.35, 0.26, 0.26, 0.3, 0.05)]
    lp.loft(b, body, 8, 'mantle')
    lp.rotate_x_to_z(b)
    for side in (-1, 1):
        fin = [(side * 0.3, 0.25, -2.75), (side * 1.2, 0.25, -2.4), (side * 1.45, 0.25, -2.05),
               (side * 1.2, 0.25, -1.7), (side * 0.4, 0.25, -1.4)]
        lp.fin(b, fin, 0.05, 'fin', root=1)
    for arm in range(8):
        a = arm / 8 * 2 * math.pi
        pts, radii = [], []
        length = 2.6 if arm % 2 else 3.2
        for j in range(7):
            t = j / 6
            spread = 0.28 + t * 0.65
            pts.append((math.cos(a) * spread, math.sin(a) * spread * 0.65 + 0.12 * math.sin(t * 5 + arm),
                        0.3 + t * (length - 0.3)))
            radii.append(0.085 * (1 - t) + 0.01)
        lp.tube(b, pts, radii, 5, 'arm')

    def colour(part, c, n):
        return lin(0.08, 0.12, 0.16)

    return b, colour


def jelly_bell():
    b = lp.Builder()
    sides = 12
    prof = [(0.24, 0.0), (0.22, 0.12), (0.15, 0.24), (0.04, 0.31), (-0.03, 0.335), (-0.038, 0.3)]
    rings = [[b.v((math.cos(a) * r, y, math.sin(a) * r)) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
             for y, r in prof]
    top = b.v((0, 0.24, 0))
    for j in range(sides):
        b.f((rings[0][(j + 1) % sides], top, rings[0][j]), 'crown')
    for i, (q0, q1) in enumerate(zip(rings, rings[1:])):
        for j in range(sides):
            jj = (j + 1) % sides
            b.f((q0[j], q0[jj], q1[jj], q1[j]), 'margin' if i >= 3 else 'bell')
    # The underside, and four gonads showing through.
    under = b.v((0, 0.04, 0))
    for j in range(sides):
        b.f((rings[-1][j], rings[-1][(j + 1) % sides], under), 'under')
    for k in range(4):
        a = k / 4 * 2 * math.pi + math.pi / 4
        lp.gem(b, (math.cos(a) * 0.1, 0.1, math.sin(a) * 0.1), (0.06, 0.03, 0.06), 'gonad', sides=6, rings=2)

    def colour(part, c, n):
        if part == 'gonad':
            return lin(0.6, 0.4, 0.3)
        if part == 'margin':
            return lin(1.0, 0.65, 0.42)
        return lin(0.9, 0.6, 0.4)

    return b, colour


def jelly_arms():
    b = lp.Builder()
    rng = np.random.default_rng(911)
    # Four frilled oral arms: twisted ribbons of faceted lobes.
    for k in range(4):
        a = k / 4 * 2 * math.pi + math.pi / 4
        pts, radii = [], []
        for j in range(9):
            t = j / 8
            sway = 0.08 * math.sin(t * 6 + k)
            pts.append((math.cos(a) * (0.05 + 0.08 * t) + sway, 0.04 - 2.0 * t, math.sin(a) * (0.05 + 0.08 * t)))
            radii.append(0.06 * (1 - 0.6 * t) + 0.01)
        lp.tube(b, pts, radii, 5, 'oral')
        for j in range(1, 8, 2):
            lp.gem(b, pts[j], (radii[j] * 1.6, 0.06, radii[j] * 1.6), 'frill', sides=5, rings=2)
    # Long thin tentacles from the margin.
    for k in range(12):
        a = k / 12 * 2 * math.pi
        length = 2.2 + 0.35 * rng.random()
        pts = [(math.cos(a) * 0.32 * (1 - 0.15 * t) + 0.03 * math.sin(t * 8 + k), 0.03 - length * t,
                math.sin(a) * 0.32 * (1 - 0.15 * t)) for t in np.linspace(0, 1, 6)]
        lp.tube(b, pts, [0.008 * (1 - 0.6 * t) for t in np.linspace(0, 1, 6)], 3, 'tentacle')

    def colour(part, c, n):
        if part == 'frill':
            return lin(1.0, 0.7, 0.5)
        return lin(0.9, 0.6, 0.4)

    return b, colour


def spider_body():
    b = lp.Builder()
    # A slim, segmented trunk with a proboscis forward (+z) and a little tail.
    lp.loft(b, [S(-0.067, 0.008, 0.008, 0.008), S(-0.04, 0.02, 0.02, 0.022), S(-0.01, 0.025, 0.025, 0.03),
                S(0.02, 0.024, 0.024, 0.03), S(0.045, 0.016, 0.016, 0.018), S(0.067, 0.008, 0.008, 0.008)],
            6, 'trunk')
    lp.rotate_x_to_z(b)

    def colour(part, c, n):
        return lin(0.75 * step(c, n, 0.9, 1.05), 0.6 * step(c, n, 0.9, 1.05), 0.45 * step(c, n, 0.9, 1.05))

    return b, colour


def spider_leg():
    b = lp.Builder()
    # One segment up +y: thicker at its root, a knobbly joint at the top.
    lp.tube(b, [(0, 0, 0), (0, 0.5, 0), (0, 0.97, 0)], [0.012, 0.01, 0.008], 5, 'leg')
    lp.gem(b, (0, 0.97, 0), (0.011, 0.03, 0.011), 'joint', sides=5, rings=2)

    def colour(part, c, n):
        return lin(0.82, 0.68, 0.5) if part == 'leg' else lin(0.7, 0.56, 0.4)

    return b, colour


def antarctic_soft_coral():
    """Alcyonium antarcticum: one fleshy colony, a thick trunk dividing into upright lobed fingers
    with clubbed, polyp-studded tips. Every finger grows out of the trunk: nothing floats."""
    b = lp.Builder()
    lp.tube(b, [(0, -0.02, 0), (0, 0.12, 0), (0.01, 0.26, 0)], [0.12, 0.1, 0.085], 8, 'trunk')
    fingers = [(0.0, 0.9, 0.0, 0.065), (0.6, 0.72, 0.16, 0.055), (2.0, 0.66, 0.18, 0.05), (3.3, 0.78, 0.14, 0.058),
               (4.4, 0.6, 0.2, 0.048), (5.4, 0.7, 0.15, 0.052)]
    for a, top, out, r in fingers:
        dx, dz = math.cos(a) * out, math.sin(a) * out
        pts = [(0.0, 0.2, 0.0), (dx * 0.45, 0.2 + (top - 0.2) * 0.35, dz * 0.45),
               (dx * 0.85, 0.2 + (top - 0.2) * 0.7, dz * 0.85), (dx, top - r, dz)]
        lp.tube(b, pts, [r * 1.15, r, r * 0.95, r * 0.9], 7, 'finger')
        # The clubbed tip, and polyps standing out round it.
        lp.gem(b, (dx, top - r * 0.9, dz), (r * 1.45, r * 1.3, r * 1.45), 'club', sides=8, rings=4)
        lp.gem(b, (dx * 0.85, top - r * 2.6, dz * 0.85), (r * 1.25, r * 1.1, r * 1.25), 'club', sides=7, rings=3)
        for k in range(6):
            t = k / 6 * 2 * math.pi + a
            base = np.array([dx + math.cos(t) * r * 1.1, top - r * (0.6 + 0.5 * (k % 2)), dz + math.sin(t) * r * 1.1])
            tip = base + np.array([math.cos(t), 0.6, math.sin(t)]) * r * 0.55
            lp.cone(b, base, tip, r * 0.22, 4, 'polyp')

    def colour(part, c, n):
        if part == 'polyp':
            return lin(1.0)
        if part == 'trunk':
            return lin(0.78 * step(c, n, 0.9, 1.05))
        return lin(0.92 * step(c, n, 0.88, 1.05))

    return b, colour


ANEMONE_TOP = 0.065


def antarctic_anemone_column():
    """Urticinopsis antarctica's stout column: a broad foot, a waisted body flaring to the disc,
    studded with rows of warts (verrucae). Authored in the crown's frame (y 0 at the seabed)."""
    b = lp.Builder()
    sides = 12
    prof = [(0.0, 0.092), (0.01, 0.094), (0.03, 0.084), (0.05, 0.08), (ANEMONE_TOP - 0.008, 0.086), (ANEMONE_TOP, 0.084)]
    rings = [[b.v((math.cos(a) * r, y, math.sin(a) * r)) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
             for y, r in prof]
    for q0, q1 in zip(rings, rings[1:]):
        for j in range(sides):
            jj = (j + 1) % sides
            b.f((q0[j], q1[j], q1[jj], q0[jj]), 'column')
    foot = b.v((0, 0, 0))
    for j in range(sides):
        b.f((rings[0][(j + 1) % sides], foot, rings[0][j]), 'column')
    for row, (y, r) in enumerate(((0.03, 0.086), (0.052, 0.081))):
        for k in range(9):
            a = (k + 0.5 * (row % 2)) / 10 * 2 * math.pi
            lp.gem(b, (math.cos(a) * r, y, math.sin(a) * r), (0.011, 0.01, 0.011), 'wart', sides=5, rings=2)

    def colour(part, c, n):
        return lin(0.95) if part == 'wart' else lin(0.82 * step(c, n, 0.9, 1.05))

    return b, colour


def antarctic_anemone_crown():
    """The oral disc and its crown: three whorls of thick, tapering tentacles curling out and up
    round a raised mouth. Same frame as the column (sitting on its top at y 0.09)."""
    b = lp.Builder()
    y0 = ANEMONE_TOP
    sides = 12
    rim = [b.v((math.cos(a) * 0.08, y0, math.sin(a) * 0.08)) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
    mid = [b.v((math.cos(a) * 0.04, y0 + 0.006, math.sin(a) * 0.04)) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
    top = b.v((0, y0 + 0.014, 0))
    for j in range(sides):
        jj = (j + 1) % sides
        b.f((rim[j], mid[j], mid[jj], rim[jj]), 'disc')
        b.f((mid[j], top, mid[jj]), 'disc')
    under = b.v((0, y0 - 0.006, 0))
    for j in range(sides):
        b.f((rim[(j + 1) % sides], under, rim[j]), 'disc')
    lp.gem(b, (0, y0 + 0.015, 0), (0.012, 0.006, 0.008), 'mouth', sides=6, rings=2)
    for count, r, length, lean, thick in ((16, 0.072, 0.075, 0.5, 0.017), (12, 0.052, 0.072, 0.3, 0.016),
                                          (8, 0.03, 0.06, 0.12, 0.014)):
        for k in range(count):
            a = (k + 0.5 * (count % 2)) / count * 2 * math.pi
            out = np.array([math.cos(a), 0.0, math.sin(a)])
            base = np.array([0.0, y0 + 0.004, 0.0]) + out * r
            pts = [base]
            for t in (0.35, 0.7, 1.0):
                # Up first, then curling outwards (more for the outer whorl).
                d = out * lean * t * t + np.array([0, 1.0 - 0.45 * lean * t, 0])
                pts.append(base + d / np.linalg.norm(d) * length * t)
            lp.tube(b, pts, [thick, thick * 0.85, thick * 0.6, thick * 0.3], 6, 'tentacle')

    def colour(part, c, n):
        if part == 'mouth':
            return lin(0.35)
        if part == 'disc':
            return lin(0.8)
        # Tentacles pale at their tips.
        return lin(min(1.0, 0.85 + 2.0 * max(0.0, c[1] - ANEMONE_TOP - 0.03)))

    return b, colour


FITTED = [('encrustingSponge', encrusting_sponge), ('tubeSponges', tube_sponges), ('seaSquirts', sea_squirts),
          ('christmasTreeWorm', christmas_tree_worm), ('lionRay', lion_ray), ('glassSponge', glass_sponge),
          ('featherStar', feather_star), ('colossalSquid', colossal_squid), ('jellyBell', jelly_bell),
          ('jellyArms', jelly_arms), ('spiderBody', spider_body), ('spiderLeg', spider_leg),
          ('antarcticSoftCoral', antarctic_soft_coral)]
# Authored at size in a shared frame (the anemone's column and crown are drawn with one matrix).
FRAMED = [('antarcticAnemoneColumn', antarctic_anemone_column), ('antarcticAnemoneCrown', antarctic_anemone_crown)]


def extent(b: lp.Builder) -> float:
    p = np.array(b.verts)
    return float(np.max(p.max(0) - p.min(0)))


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('SmallB8_Root', None)
    bpy.context.collection.objects.link(root)
    out = {}
    for i, (name, builder) in enumerate(FITTED + FRAMED):
        b, colour = builder()
        if name in FIT:
            fit(b, name)
        obj, _ = lp.build_object(name, b, colour, extent(b), root, lp.material(f'{name}_LowPoly'))
        pos, rgb = lp.triangles(obj)
        out[name] = {'position': pos, 'color': rgb}
        obj.location.x = i * 1.3
        print(f'{name}: {len(pos) // 9} triangles')
    (HERE / 'sources').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'small-b8.blend'), compress=True)
    target = ROOT / 'src/creatures/lowPoly/blender/smallMeshesB8.ts'
    lines = [
        '// Generated by tools/art/lowpoly/small_b8.py from its Blender source',
        '// (tools/art/lowpoly/sources/small-b8.blend). Do not edit by hand.',
        "import type { BlenderMesh } from './smallMeshes';",
        "/** Pass B8: the last code-built creatures and scenery, in the code shapes' bounds. */",
        'export const BLENDER_SMALL_MESHES_B8 = {',
    ]
    for name, d in out.items():
        lines.append(f'  {name}: {{ position: {json.dumps(d["position"])}, color: {json.dumps(d["color"])} }},')
    lines.append('} as const satisfies Record<string, BlenderMesh>;')
    target.write_text('\n'.join(lines) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    build()
