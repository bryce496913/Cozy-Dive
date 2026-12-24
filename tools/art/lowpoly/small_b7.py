"""Pass B7: the remaining static small creatures, the spiny lobster's antennae and its den, authored
in Blender in the faceted low-poly style.

    python3 tools/art/lowpoly/small_b7.py

Writes `src/creatures/lowPoly/blender/smallMeshesB7.ts` (unindexed flat-shaded triangles with a
linear colour per corner, the generated-geometry contract of the B2 small creatures) and the source
`tools/art/lowpoly/sources/small-b7.blend`.

Each creature keeps the bounding box of the code-built shape it replaces (FIT below: its largest
dimension, the centre of its footprint and its lowest point), so dens, routes, instancing scales,
tank sizes and resting heights stay as they were. The antennae and den are authored directly in
their pivots' frames (facing +Z).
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
from anatomy import Hull, ribbon  # noqa: E402
from lowpoly import Section as S  # noqa: E402
from mini_parts import barrel, leaf  # noqa: E402

ROOT = HERE.parents[2]

# The code shapes' bounds (min, max), measured from the functions they replace.
FIT = {
    'urchin': ((-0.075, 0.0005, -0.075), (0.075, 0.092, 0.075)),
    'brittleStar': ((-0.1098, 0.0022, -0.116), (0.1418, 0.015, 0.1169)),
    'seaCucumber': ((-0.12, 0.003, -0.0582), (0.1554, 0.1016, 0.0582)),
    'scallop': ((-0.0484, -0.0034, -0.0287), (0.0484, 0.0308, 0.028)),
    'seaPen': ((-0.1846, -0.018, -0.1371), (0.1846, 1.0072, 0.1371)),
    'salp': ((-0.06, -0.0376, -0.0382), (0.06, 0.0376, 0.0382)),
    'seaStar': ((-0.0969, 0.0, -0.1012), (0.1092, 0.0315, 0.1131)),
    'shrimp': ((-0.0302, -0.0096, -0.0437), (0.0302, 0.0403, 0.1171)),
    'combJelly': ((-0.0263, -0.0801, -0.0256), (0.0263, 0.0338, 0.0256)),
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


def star_arm(b, angle, length, root_r, part, sides=4, curl=0.0, y=0.0):
    pts, radii = [], []
    for i in range(5):
        t = i / 4
        a = angle + curl * t * t
        pts.append((math.cos(a) * length * t, y + 0.004 * math.sin(t * math.pi), math.sin(a) * length * t))
        radii.append(root_r * (1 - 0.8 * t) + 0.002)
    lp.tube(b, pts, radii, sides, part)


# ====================================================================== creatures


def urchin():
    b = lp.Builder()
    lp.gem(b, (0, 0.04, 0), (0.06, 0.04, 0.06), 'test', 8, 4)
    for i in range(30):
        # Spines over the upper test, on a golden-angle spiral.
        t = (i + 0.5) / 30
        polar = math.acos(1 - t * 1.15)
        az = i * 2.39996
        d = np.array([math.sin(polar) * math.cos(az), math.cos(polar), math.sin(polar) * math.sin(az)])
        base = np.array([0, 0.04, 0]) + d * np.array([0.055, 0.036, 0.055])
        lp.cone(b, base, base + d * 0.05, 0.006, 3, 'spine')
    return b, lambda part, c, n: '#4a2457' if part == 'spine' else ('#6b3a78' if c[1] > 0.03 else '#3c2246')


def brittle_star():
    b = lp.Builder()
    lp.gem(b, (0, 0.006, 0), (0.025, 0.006, 0.025), 'disc', 10, 2)
    for k in range(5):
        star_arm(b, k * 2 * math.pi / 5, 0.13, 0.008, 'arm', 4, curl=0.22 * (-1) ** k, y=0.004)

    def colour(part, c, n):
        if part == 'disc':
            return '#7a4e3c'
        r = math.hypot(c[0], c[2])
        return '#a8705a' if int(r * 90) % 2 else '#d8b29a'  # banded arms

    return b, colour


def sea_cucumber():
    b = lp.Builder()
    lp.loft(b, [S(0.14, 0.03, 0.02, 0.03, 0.03), S(0.09, 0.05, 0.03, 0.05, 0.04), S(0.0, 0.058, 0.035, 0.058, 0.045),
                S(-0.08, 0.05, 0.03, 0.05, 0.04), S(-0.12, 0.025, 0.02, 0.028, 0.03)], 8, 'body', nose=(0.155, 0.03),
            tail=(-0.135, 0.03))
    for i in range(10):
        x = -0.09 + i * 0.022
        for z in (-0.03, 0.0, 0.03):
            if (i + int(z * 100)) % 2:
                continue
            top = 0.045 + 0.05 * (1 - abs(x) * 5) ** 0.5 if abs(x) < 0.2 else 0.05
            lp.cone(b, (x, top - 0.006, z), (x, top + 0.016, z * 1.3), 0.008, 4, 'papilla')
    return b, lambda part, c, n: '#e8a06a' if part == 'papilla' else ('#9c4f33' if c[1] > 0.03 else '#c9805a')


def _valve(b, sign, rim_y, dome, part):
    """One fan-shaped valve: ribs radiating from the hinge (at the origin, opening towards +X) to a
    scalloped rim; closed underneath so it reads as a solid shell from every side."""
    ribs, rings = 11, 3
    angles = [math.radians(-78 + 156 * k / (2 * ribs)) for k in range(2 * ribs + 1)]

    def radius(a):
        # A rounded fan: widest straight ahead, drawn in towards the hinge at the sides.
        return 0.045 * (0.62 + 0.38 * math.cos(a) ** 0.6)

    grid = []
    for i in range(1, rings + 1):
        t = i / rings
        row = []
        for k, a in enumerate(angles):
            ridge = k % 2 == 0
            r = radius(a) * t * (1.0 if ridge or i < rings else 0.93)  # the scalloped rim
            lift = dome * (1 - t * t) + (0.0028 if ridge else 0.0) * t
            row.append(b.v((math.cos(a) * r, rim_y + sign * lift, math.sin(a) * r)))
        grid.append(row)
    apex = b.v((0.0, rim_y + sign * dome, 0.0))
    for k in range(len(angles) - 1):
        b.f([apex, grid[0][k], grid[0][k + 1]], part)
        for i in range(rings - 1):
            b.f([grid[i][k], grid[i + 1][k], grid[i + 1][k + 1], grid[i][k + 1]], part)
    # The flat inside face closing the valve along the rim.
    hinge = b.v((0.0, rim_y, 0.0))
    rim = grid[-1]
    for k in range(len(angles) - 1):
        b.f([hinge, rim[k + 1], rim[k]], part + '_inside')
    b.f([hinge, apex, grid[0][0]], part + '_inside')
    b.f([hinge, grid[0][-1], apex], part + '_inside')
    for i in range(rings - 1):
        b.f([hinge, grid[i][0], grid[i + 1][0]], part + '_inside')
        b.f([hinge, grid[i + 1][-1], grid[i][-1]], part + '_inside')


def scallop():
    b = lp.Builder()
    # Two ribbed fan valves, slightly agape: a domed, coloured upper valve over a flatter, pale
    # lower one, with the hinge "ears" either side of the umbo and a row of blue eyes in the gap.
    _valve(b, 1, 0.009, 0.014, 'valve')
    _valve(b, -1, 0.003, 0.006, 'lower')
    for side in (1, -1):
        lp.fin(b, [(0.004, 0.009, 0.0), (-0.004, 0.01, side * 0.004), (-0.006, 0.009, side * 0.018),
                   (0.006, 0.009, side * 0.016)], 0.004, 'ear', root=1)
    for k in range(9):
        a = math.radians(-60 + 120 * k / 8)
        r = 0.045 * (0.62 + 0.38 * math.cos(a) ** 0.6) * 0.9
        lp.gem(b, (math.cos(a) * r, 0.006, math.sin(a) * r), (0.0019, 0.0019, 0.0019), 'eye', 4, 2)

    def colour(part, c, n):
        if part == 'eye':
            return '#2f6fd6'
        if part in ('lower', 'lower_inside', 'valve_inside'):
            return '#efe4d0'
        if part == 'ear':
            return '#b9532f'
        # Ribs: alternating rust and coral rays from the hinge, paler towards the rim.
        ray = int((math.atan2(c[2], c[0]) + 1.4) / 0.14) % 2
        if math.hypot(c[0], c[2]) > 0.033:
            return '#e8956a' if ray else '#d97b52'
        return '#c95f3b' if ray else '#b24c2e'

    return b, colour


def sea_pen():
    b = lp.Builder()
    lp.tube(b, [(0, -0.018, 0), (0, 0.2, 0), (0, 0.6, 0.0), (0, 1.0, 0.0)], [0.03, 0.025, 0.02, 0.008], 6, 'stalk')
    # Feathery leaves in pairs up the rachis.
    for i in range(9):
        y = 0.3 + i * 0.075
        w = 0.17 * math.sin(math.pi * (i + 1) / 10)
        for side in (1, -1):
            pts = [(0, y, 0), (side * w, y + 0.05, side * w * 0.35), (side * w * 0.9, y + 0.075, side * w * 0.6),
                   (0, y + 0.04, 0)]
            lp.fin(b, pts, 0.008, 'leaf', root=1)
    return b, lambda part, c, n: '#f3b25a' if part == 'leaf' and c[1] > 0.5 else ('#e8873f' if part == 'leaf' else '#c9643f')


def salp():
    """One salp of a chain: a clear barrel with a mouth at one end and a spout at the other, hoops
    of muscle round it, and its bright gut low at the back."""
    b = lp.Builder()
    hoops = (0.034, 0.018, 0.002, -0.014, -0.030)

    def r(x):
        return 0.0372 * (1 - abs((x - 0.002) / 0.078) ** 2.6)

    profile = [(0.044, 0.0), (0.06, 0.019), (0.063, 0.022), (0.05, r(0.05) + 0.001)]
    kinds = ['mouth', 'lip', 'body']
    for x in hoops:
        profile += [(x + 0.0035, r(x + 0.0035)), (x, r(x) + 0.0016), (x - 0.0035, r(x - 0.0035))]
        kinds += ['body', 'hoop', 'hoop']
    profile += [(-0.046, r(-0.046)), (-0.057, 0.014), (-0.06, 0.0125), (-0.046, 0.0)]
    kinds += ['body', 'body', 'lip', 'mouth']
    barrel(b, profile, 10, lambda i, j: kinds[i], turn=math.pi / 10)
    # The gut, tucked under the back of the barrel, and the slanting gill bar.
    lp.gem(b, (-0.03, -0.0265, 0), (0.0125, 0.0095, 0.0105), 'gut', 7, 3)
    lp.tube(b, [(0.036, 0.018, 0), (0.0, -0.002, 0), (-0.03, -0.018, 0)], [0.0022, 0.003, 0.0022], 4, 'gill')

    def colour(part, c, n):
        return {'gut': '#8c3a1c', 'mouth': '#8fc3cc', 'lip': '#f2fbfb', 'hoop': '#7fc4d2', 'gill': '#e8c9a0'}.get(part, '#d6eef0')

    return b, colour


def sea_star():
    b = lp.Builder()
    lp.gem(b, (0, 0.012, 0), (0.035, 0.012, 0.035), 'disc', 10, 2)
    for k in range(5):
        a = k * 2 * math.pi / 5 + math.pi / 2
        tip = (math.cos(a) * 0.1, 0.004, math.sin(a) * 0.1)
        root = 0.024
        left = (math.cos(a + 0.6) * root, 0.004, math.sin(a + 0.6) * root)
        right = (math.cos(a - 0.6) * root, 0.004, math.sin(a - 0.6) * root)
        lp.fin(b, [left, tip, right, (0, 0.006, 0)], 0.02, 'arm', root=1, tip_thickness=0.35)
    return b, lambda part, c, n: '#b8452e' if part == 'disc' else ('#e47a3e' if math.hypot(c[0], c[2]) > 0.06 else '#cf5a34')


def shrimp():
    """The skunk cleaner shrimp: scarlet back with a white stripe down it, pale flanks, white whips,
    an arched, banded tail with a spotted fan, and fine legs. Authored in decimetres."""
    b = lp.Builder()
    keys = [(1.22, 0.055, 0.05, 0.055, 0.2, 92), (1.02, 0.12, 0.1, 0.105, 0.205, 92), (0.78, 0.17, 0.145, 0.145, 0.21, 92), (0.52, 0.17, 0.14, 0.14, 0.225, 92),
            (0.28, 0.17, 0.12, 0.125, 0.25, 92), (0.05, 0.15, 0.105, 0.11, 0.26, 92), (-0.16, 0.125, 0.085, 0.09, 0.24, 92), (-0.34, 0.09, 0.065, 0.07, 0.19, 92),
            (-0.46, 0.06, 0.045, 0.05, 0.14, 92)]
    h = Hull(b, keys, (1.22, 1.02, 0.78, 0.52, 0.3, 0.1, -0.09, -0.26, -0.46), (1.3, 0.2), (-0.52, 0.115), rows=6, split=3)
    ribbon(b, h, [(1.2, 0, 0, 0), (1.0, 0, 0, 0.6), (0.6, 0, 0, 0.6), (0.2, 0, 0, 0.6), (-0.15, 0, 0, 0.65), (-0.45, 0, 0, 0)], 'white', lift=0.014, sink=0.006)
    # The tail's segments overlap: a dark seam behind each.
    for x in (0.4, 0.2, 0.0, -0.18):
        for z in (1, -1):
            ribbon(b, h, [(x, z * 0.6, 0, 0), (x - 0.01, z * 1.8, 0.016, 0), (x, z * 3.0, 0.016, 0), (x + 0.02, z * 4.0, 0, 0)], 'seam', lift=0.01, sink=0.005)
    lp.cone(b, (1.14, 0.25, 0), (1.44, 0.33, 0), 0.035, 4, 'red')
    for z in (1, -1):
        lp.tube(b, [(1.08, 0.26, z * 0.06), (1.17, 0.31, z * 0.115)], [0.028, 0.024], 4, 'red')
        lp.gem(b, (1.185, 0.32, z * 0.13), (0.04, 0.04, 0.036), 'eye', 6, 3)
        # Three pairs of white whips: long ones sweeping wide, short ones reaching ahead.
        for pts, r in (([(1.2, 0.2, z * 0.05), (1.45, 0.34, z * 0.2), (1.78, 0.42, z * 0.36), (2.02, 0.38, z * 0.47)], 0.014),
                       ([(1.2, 0.23, z * 0.04), (1.42, 0.46, z * 0.1), (1.7, 0.6, z * 0.18), (1.92, 0.62, z * 0.24)], 0.012),
                       ([(1.18, 0.18, z * 0.07), (1.3, 0.2, z * 0.26), (1.3, 0.23, z * 0.44), (1.2, 0.22, z * 0.58)], 0.012)):
            lp.tube(b, pts, [r, r * 0.8, r * 0.6, r * 0.3], 3, 'white')
        # Front legs end in small claws; the walking legs step out behind them.
        lp.tube(b, [(0.95, 0.1, z * 0.07), (1.12, 0.04, z * 0.2), (1.32, 0.1, z * 0.2)], [0.022, 0.018, 0.02], 4, 'white')
        lp.cone(b, (1.3, 0.1, z * 0.2), (1.42, 0.13, z * 0.18), 0.026, 4, 'red')
        for k in range(4):
            x = 0.86 - k * 0.13
            lp.tube(b, [(x, 0.09, z * 0.08), (x + 0.06 - 0.05 * k, 0.1, z * 0.25)], [0.02, 0.016], 4, 'red')
            lp.tube(b, [(x + 0.06 - 0.05 * k, 0.1, z * 0.25), (x + 0.04 - 0.09 * k, -0.1, z * 0.37)], [0.016, 0.007], 4, 'white')
        for k in range(4):
            x = 0.28 - k * 0.16
            lp.cone(b, (x, 0.155 - 0.012 * k * k * 0.6, z * 0.06), (x - 0.06, 0.05 - 0.01 * k, z * 0.09), 0.022, 4, 'pale')
    for a in (-0.7, -0.35, 0.0, 0.35, 0.7):
        d = np.array([-math.cos(a), -0.25 * math.cos(a), math.sin(a)])
        leaf(b, 'red', np.array([-0.46, 0.13, 0]) + d * 0.13, d * 0.14, (math.sin(a) * 0.05, 0, math.cos(a) * 0.05), 0.012, 6, ((0.5, 0, 0.3),), 'white')
    lp.rotate_x_to_z(b)

    def colour(part, c, n):
        return {'eye': '#101010', 'white': '#fbf6ec', 'seam': '#8f1f1c', 'body:belly': '#f0c98c', 'pale': '#f0c98c'}.get(part, '#cf3029')

    return b, colour


def comb_jelly():
    """A comb jelly: a clear egg with eight shimmering comb rows from crown to mouth, its stomach
    showing inside, and two fringed tentacles trailing below."""
    b = lp.Builder()
    profile = [(0.0338, 0.0), (0.0315, 0.007), (0.025, 0.0165), (0.012, 0.0238), (-0.003, 0.0263), (-0.017, 0.0238), (-0.029, 0.017), (-0.037, 0.009), (-0.031, 0.0)]
    # Sixteen sides: every other one is a narrow comb row, standing on the body's ribs.
    turns = [2 * math.pi * (j // 2) / 8 + (0.13 if j % 2 else -0.13) for j in range(16)]
    rings = []
    for x, r in profile:
        rings.append([b.v((x, 0, 0))] * 16 if r == 0 else [b.v((x, math.cos(a) * r, math.sin(a) * r)) for a in turns])
    for i, (q, r) in enumerate(zip(rings, rings[1:])):
        for j in range(16):
            k = (j + 1) % 16
            corners = []
            for v in (q[j], r[j], r[k], q[k]):
                if v not in corners:
                    corners.append(v)
            comb = j % 2 == 0 and 0 < i < 7
            b.f(tuple(corners), f'comb{(i + j // 2) % 4}' if comb else 'mouth' if i == 7 else 'body')
    lp.tube(b, [(0.022, 0, 0), (0.0, 0, 0), (-0.03, 0, 0)], [0.002, 0.0075, 0.003], 5, 'gut')
    for z in (1, -1):
        pts = [(-0.004, 0, z * 0.024), (-0.03, 0.002, z * 0.029), (-0.055, -0.003, z * 0.024), (-0.0801, 0.002, z * 0.027)]
        lp.tube(b, pts, [0.0016, 0.0013, 0.001, 0.0004], 3, 'line')
        for x, y, w in ((-0.034, 0.001, 0.0285), (-0.046, -0.001, 0.0262), (-0.058, -0.002, 0.0245), (-0.069, 0.0, 0.0258)):
            lp.cone(b, (x, y, z * w), (x - 0.007, y, z * (w + 0.0065)), 0.0008, 3, 'line')
    b.verts = [np.array([p[1], p[0], p[2]]) for p in b.verts]  # the long axis upright

    def colour(part, c, n):
        return {'comb0': '#5fd0f0', 'comb1': '#8f8cf2', 'comb2': '#e88fd0', 'comb3': '#7fe6a8', 'gut': '#c0605a', 'mouth': '#a9d8e0', 'line': '#f0b9a0'}.get(part, '#e7f5f2')

    return b, colour


# ====================================================================== the lobster's antennae and den


def antennae():
    b = lp.Builder()
    for side in (-1, 1):
        lp.tube(b, [(side * 0.02, 0, 0), (side * 0.045, 0.022, 0.045), (side * 0.072, 0.04, 0.095), (side * 0.1, 0.05, 0.15)],
                [0.011, 0.01, 0.009, 0.008], 5, 'base')
        whip = [(side * 0.1, 0.05, 0.15), (side * 0.17, 0.064, 0.27), (side * 0.26, 0.067, 0.4), (side * 0.34, 0.05, 0.52),
                (side * 0.4, 0.03, 0.6)]
        lp.tube(b, whip, [0.007, 0.005, 0.0035, 0.0022, 0.0012], 4, 'whip')
        lp.tube(b, [(side * 0.01, -0.005, 0.01), (side * 0.025, -0.01, 0.07), (side * 0.03, -0.012, 0.11)],
                [0.003, 0.002, 0.0012], 3, 'feeler')

    def colour(part, c, n):
        if part == 'base':
            return '#8a3a1e'
        band = int(math.hypot(c[0], c[2]) * 22) % 3
        return '#e3b483' if band == 0 else '#b5562b'

    return b, colour


DEN = {'half': 0.32, 'high': 0.27, 'deep': 0.36}


def den():
    """Facing +Z, mouth at z 0, floor at y 0: a faceted rock hood over a dark hole, stones round it."""
    b = lp.Builder()
    half, high, deep = DEN['half'], DEN['high'], DEN['deep']
    arc = 8

    def ring(a, z, r):
        lump = 1 + 0.12 * math.sin(a * 5.3 + z * 9) + 0.08 * math.sin(a * 11.7 - z * 4)
        return (math.cos(a) * half * r * lump, math.sin(a) * high * r * lump, z)

    zs = [0.07, 0.0, -deep * 0.5, -deep - 0.04]
    # Hood: a closed shell from an outer arch to the inner one (the hole's walls), dark inside.
    outer = [[ring(i / arc * math.pi, z, 1.5 if z < 0.05 else 1.45) for i in range(arc + 1)] for z in zs]
    inner = [[ring(i / arc * math.pi, z, 1.0) for i in range(arc + 1)] for z in zs[1:]]
    def quad(p0, p1, p2, p3, part):
        idx = [b.v(p) for p in (p0, p1, p2, p3)]
        b.f(idx, part)
    for j in range(len(zs) - 1):
        for i in range(arc):
            quad(outer[j][i], outer[j + 1][i], outer[j + 1][i + 1], outer[j][i + 1], 'rock')
    # The mouth's lip joins the outer arch to the hole.
    for i in range(arc):
        quad(outer[0][i], outer[0][i + 1], inner[0][i + 1], inner[0][i], 'rock')
    for j in range(len(inner) - 1):
        for i in range(arc):
            quad(inner[j][i], inner[j][i + 1], inner[j + 1][i + 1], inner[j + 1][i], 'hole')
    # Darkness at the back of the hole and on its floor.
    back = b.v((0, 0, zs[-1]))
    for i in range(arc):
        b.f([back, b.v(inner[-1][i + 1]), b.v(inner[-1][i])], 'hole')
    quad((-half, 0.002, 0.0), (half, 0.002, 0.0), (half, 0.002, zs[-1]), (-half, 0.002, zs[-1]), 'hole')
    # Stones heaped round the mouth.
    for k in range(9):
        a = math.pi * (k + 0.5) / 9
        x, y, _ = ring(a, 0.1, 1.7)
        lp.gem(b, (x, max(0.03, y * 0.35), 0.1 + 0.03 * math.sin(k * 2.1)), (0.06, 0.045, 0.05), 'stone', 5, 2)

    def colour(part, c, n):
        if part == 'hole':
            return '#060505'
        if part == 'stone':
            return '#6d675b' if math.sin(c[0] * 41) > 0 else '#57524a'
        return '#7f786a' if c[1] > 0.25 else '#615b51'

    return b, colour


FITTED = [('urchin', urchin), ('brittleStar', brittle_star), ('seaCucumber', sea_cucumber), ('scallop', scallop),
          ('seaPen', sea_pen), ('salp', salp), ('seaStar', sea_star), ('shrimp', shrimp), ('combJelly', comb_jelly)]
FRAMED = [('lobsterAntennae', antennae), ('lobsterDen', den)]


def extent(b: lp.Builder) -> float:
    p = np.array(b.verts)
    return float(np.max(p.max(0) - p.min(0)))


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('SmallB7_Root', None)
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
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'small-b7.blend'), compress=True)
    target = ROOT / 'src/creatures/lowPoly/blender/smallMeshesB7.ts'
    lines = [
        '// Generated by tools/art/lowpoly/small_b7.py from its Blender source',
        '// (tools/art/lowpoly/sources/small-b7.blend). Do not edit by hand.',
        "import type { BlenderMesh } from './smallMeshes';",
        '/** Pass B7 small creatures (in the code shapes\' bounds) and the lobster\'s antennae and den. */',
        'export const BLENDER_SMALL_MESHES_B7 = {',
    ]
    for name, d in out.items():
        lines.append(f'  {name}: {{ position: {json.dumps(d["position"])}, color: {json.dumps(d["color"])} }},')
    lines.append('} as const satisfies Record<string, BlenderMesh>;')
    target.write_text('\n'.join(lines) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    build()
