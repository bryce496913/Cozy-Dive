"""The emperor and Adélie penguins, the green turtle and the ocean sunfish, each with its own body
plan (large-creature overhaul, pass 4). Built by benchmark_creatures.py; size, reach and stroke are
those of the earlier models."""
from __future__ import annotations

import math

import numpy as np

import lowpoly as lp
from anatomy import ROUNDED, Hull, blade, foil, patch, paw, ribbon
from seals import scatter, spots
from sharks_rays import painter
from whales import trace


def eye(b, h, x, row, r, dr, *, rim=1.45, lift=0.004):
    """A dark eye with a rim and a glint, on both sides."""
    for s in (1, -1):
        patch(b, h, x, s * row, r * rim, dr * rim, 'socket', 8, lift * 0.5, sink=-0.0014)
        patch(b, h, x + 0.0004, s * row, r, dr, 'eye', 8, lift * 1.2, sink=-0.0026)
        patch(b, h, x + r * 0.4, s * (row - dr * 0.4), r * 0.28, dr * 0.28, 'glint', 4, lift * 1.35, sink=-lift * 0.95)


def mirrored(rows, s):
    return [tuple(np.multiply(p, (1, 1, s)) for p in row) for row in rows]


# ---------------------------------------------------------------- penguins


def penguin(b, keys, xs, nose, beak, wing, wing_normal, feet, tail, *, thickness):
    """The parts both share: a spindle body, a two-part beak, stiff flippers, webbed feet and a
    wedge of tail feathers."""
    h = Hull(b, keys, xs, nose, (keys[-1][0] - 0.035, 0.004), rows=9, split=5)
    beak_keys, beak_xs, beak_tip = beak
    Hull(b, beak_keys, beak_xs, beak_tip, (beak_xs[-1] - 0.01, beak_keys[-1][4]), rows=4, split=2, part='beak')
    for s in (1, -1):
        blade(b, mirrored(wing, s), np.multiply(wing_normal, (1, 1, s)), thickness, 'flipper')
    paw(b, 'foot', *feet, 0.007, web=0.86)
    x, spread = tail
    paw(b, 'tail', ((-0.375, 0.006, -0.02), (-0.375, 0.006, 0.02)),
        [(x + 0.02, 0.0, -spread), (x + 0.004, 0.001, -spread / 2), (x, 0.002, 0.0), (x + 0.004, 0.001, spread / 2), (x + 0.02, 0.0, spread)], 0.007, web=0.94, pair=False)
    return h


def beat(threshold, lift, sweep):
    """Penguins fly under water: the flippers row up and down and a little back."""

    def stroke(p, sign):
        out = p.copy()
        wing = np.maximum(0, np.abs(p[:, 2]) - threshold)
        out[:, 1] += sign * lift * wing
        out[:, 0] -= sign * sweep * wing
        return out

    return stroke


def emperor():
    """Tall and stately: a small black head, a long bill with an orange stripe, golden ear patches
    running down into a yellow breast, slate back, long raised flippers."""
    b = lp.Builder()
    keys = [(0.422, 0.013, 0.013, 0.015, 0.029, 118), (0.405, 0.026, 0.024, 0.027, 0.028, 118), (0.38, 0.039, 0.035, 0.037, 0.025, 118),
            (0.345, 0.047, 0.044, 0.045, 0.021, 120), (0.305, 0.05, 0.051, 0.05, 0.016, 124), (0.265, 0.054, 0.061, 0.057, 0.011, 118),
            (0.205, 0.066, 0.081, 0.076, 0.005, 104), (0.13, 0.077, 0.1, 0.095, 0.0, 94), (0.03, 0.082, 0.11, 0.105, 0.0, 90), (-0.08, 0.078, 0.106, 0.101, 0.0, 88),
            (-0.18, 0.066, 0.089, 0.087, 0.0, 88), (-0.27, 0.051, 0.064, 0.066, 0.0, 92), (-0.34, 0.037, 0.043, 0.047, 0.0, 100), (-0.4, 0.022, 0.024, 0.027, 0.002, 112)]
    xs = (0.422, 0.407, 0.386, 0.36, 0.33, 0.298, 0.262, 0.222, 0.175, 0.12, 0.055, -0.015, -0.085, -0.155, -0.22, -0.28, -0.335, -0.375, -0.4)
    beak = ([(0.485, 0.0045, 0.004, 0.004, 0.0275, 92), (0.455, 0.0085, 0.0075, 0.008, 0.0305, 92), (0.415, 0.0125, 0.0115, 0.0125, 0.031, 92)], (0.485, 0.455, 0.415), (0.505, 0.0225))
    wing = [((0.205, 0.0, 0.07), (0.115, -0.01, 0.075)), ((0.18, 0.044, 0.135), (0.088, 0.032, 0.13)), ((0.128, 0.084, 0.205), (0.04, 0.07, 0.195)),
            ((0.062, 0.117, 0.262), (-0.015, 0.104, 0.25)), ((0.0, 0.141, 0.302), (-0.054, 0.13, 0.292)), ((-0.052, 0.157, 0.326), (-0.079, 0.152, 0.32))]
    feet = ((-0.37, -0.022, 0.016), (-0.37, -0.03, 0.04)), [(-0.486, -0.044, 0.021), (-0.5, -0.049, 0.041), (-0.484, -0.047, 0.061)]
    h = penguin(b, keys, xs, (0.432, 0.029), beak, wing, (0, 0.86, -0.5), feet, (-0.52, 0.024), thickness=0.0115)
    eye(b, h, 0.386, 2.9, 0.0062, 0.52)
    # The golden patch behind the ear, narrowing as it runs down to the breast.
    for path in ([(0.33, 4.0, 0), (0.298, 3.5, 0.5), (0.262, 4.0, 0)], [(0.33, 4.0, 0), (0.298, 4.5, 0.5), (0.262, 4.5, 0.5), (0.222, 5.0, 0)]):
        for s in (1, -1):
            ribbon(b, h, [(x, s * r, 0, w) for x, r, w in path], 'gold', lift=0.0022, sink=-0.0018)

    def extra(name, detail, c, n):
        if name == 'body' and detail == 'belly':
            return '#1c222a' if c[0] > 0.3 else '#efcf78' if c[0] > 0.225 else '#f1e6bf' if c[0] > 0.15 else None
        if name == 'body' and c[0] > 0.28:
            return '#1c222a'
        if name == 'flipper' and n[1] < -0.2:
            return '#ece9e0'

    return b, painter({'back': '#33414e', 'belly': '#ece9e0', 'beak:back': '#1c222a', 'beak:belly': '#e58a3a', 'gold': '#f0b23c', 'flipper': '#2a3641', 'foot': '#1c222a',
                       'tail': '#1c222a', 'eye': '#0a0b0d', 'socket': '#54463c', 'glint': '#eef4f6'}, extra=extra), beat(0.11, 0.5, 0.15)


def adelie():
    """Small, stout and lively: a peaked crown, a stubby brick-red bill, a bold white ring round the
    eye, black to the throat over a clean white front, pink feet and a long stiff tail."""
    b = lp.Builder()
    keys = [(0.385, 0.015, 0.014, 0.018, 0.03, 120), (0.368, 0.031, 0.027, 0.033, 0.029, 120), (0.338, 0.046, 0.039, 0.045, 0.026, 122),
            (0.3, 0.056, 0.05, 0.054, 0.021, 126), (0.258, 0.056, 0.061, 0.06, 0.015, 128), (0.205, 0.067, 0.08, 0.074, 0.008, 110),
            (0.125, 0.084, 0.107, 0.1, 0.002, 96), (0.03, 0.092, 0.12, 0.113, 0.0, 90), (-0.07, 0.092, 0.122, 0.115, 0.0, 87), (-0.17, 0.079, 0.103, 0.1, 0.0, 86),
            (-0.26, 0.059, 0.072, 0.074, 0.0, 90), (-0.33, 0.041, 0.046, 0.05, 0.0, 98), (-0.39, 0.024, 0.025, 0.028, 0.002, 110)]
    xs = (0.385, 0.37, 0.348, 0.322, 0.292, 0.258, 0.22, 0.175, 0.12, 0.06, -0.01, -0.08, -0.145, -0.205, -0.26, -0.31, -0.355, -0.39)
    beak = ([(0.436, 0.0065, 0.0055, 0.0055, 0.0285, 92), (0.41, 0.0125, 0.0105, 0.0115, 0.031, 92), (0.37, 0.018, 0.015, 0.018, 0.031, 92)], (0.436, 0.41, 0.37), (0.45, 0.0235))
    wing = [((0.165, -0.005, 0.085), (0.085, -0.012, 0.09)), ((0.138, -0.008, 0.135), (0.055, -0.016, 0.13)), ((0.083, -0.018, 0.175), (0.005, -0.025, 0.165)),
            ((0.02, -0.028, 0.205), (-0.045, -0.034, 0.193)), ((-0.04, -0.036, 0.224), (-0.082, -0.039, 0.215)), ((-0.087, -0.04, 0.23), (-0.1, -0.041, 0.226))]
    feet = ((-0.36, -0.028, 0.018), (-0.36, -0.036, 0.044)), [(-0.482, -0.054, 0.024), (-0.498, -0.06, 0.046), (-0.48, -0.058, 0.068)]
    h = penguin(b, keys, xs, (0.396, 0.03), beak, wing, (0, 0.966, 0.258), feet, (-0.53, 0.028), thickness=0.0125)
    eye(b, h, 0.334, 2.85, 0.0085, 0.5, rim=1.7, lift=0.0055)

    def extra(name, detail, c, n):
        if name == 'body' and detail == 'belly' and c[0] > 0.24:
            return '#181c22'
        if name == 'body' and c[0] > 0.24:
            return '#181c22'
        if name == 'beak' and c[0] > 0.432:
            return '#181c22'
        if name == 'flipper' and n[1] < -0.2:
            return '#eeede8'

    return b, painter({'back': '#232a33', 'belly': '#eeede8', 'beak:back': '#7d3324', 'beak:belly': '#93452f', 'flipper': '#1f262e', 'foot': '#e2a09a',
                       'tail': '#181c22', 'eye': '#0a0b0d', 'socket': '#f4f3ee', 'glint': '#eef4f6'}, extra=extra), beat(0.12, 1.2, 0.15)


# ---------------------------------------------------------------- green turtle

RIM = ((0.305, 0.0), (0.297, 0.07), (0.255, 0.146), (0.185, 0.206), (0.095, 0.244), (0.0, 0.258), (-0.09, 0.248), (-0.17, 0.214), (-0.24, 0.158), (-0.298, 0.084), (-0.33, 0.0))
MIDDLE = -0.01


def shell(b):
    """A carapace of real plates: five down the spine, four each side and a rim of small ones, over
    a dark base that shows as the seams, and a pale plastron below."""

    def reach(x, z):
        """How far out a point lies, from 0 at the middle to 1 at the rim."""
        a, best = (x - MIDDLE, abs(z)), 0.0
        for (x0, z0), (x1, z1) in zip(RIM, RIM[1:]):
            x0, x1 = x0 - MIDDLE, x1 - MIDDLE
            best = max(best, (a[0] * (z1 - z0) - a[1] * (x1 - x0)) / (x0 * (z1 - z0) - z0 * (x1 - x0)))
        return best

    def dome(x, z, lift=0.0):
        return np.array([x, 0.118 * (1 - min(1.0, reach(x, z)) ** 2.1) ** 0.72 + 0.004 + lift, z])

    ring = list(RIM) + [(x, -z) for x, z in reversed(RIM[1:-1])]
    n = len(ring)
    for face, name, levels in ((1, 'seam', (1.0, 0.86, 0.6, 0.3)), (-1, 'plastron', (1.0, 0.82, 0.45))):
        rows = []
        for r in levels:
            row = []
            for x, z in ring:
                q = (MIDDLE + (x - MIDDLE) * r, z * r)
                y = dome(*q)[1] - 0.004 if face > 0 else -0.036 * (1 - r * r) ** 0.5
                row.append(b.v([q[0], y, q[1]]))
            rows.append(row)
        top = b.v([MIDDLE, 0.118 if face > 0 else -0.036, 0])
        # Clockwise from above, so the upper faces turn over.
        for r0, r1 in zip(rows, rows[1:]):
            for i in range(n):
                q = (r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i])
                b.f(q if face < 0 else q[::-1], name)
        for i in range(n):
            q = (rows[-1][i], rows[-1][(i + 1) % n], top)
            b.f(q if face < 0 else q[::-1], name)

    def plate(outline, part, lift, shrink=0.012):
        """One scute: rays of two tones from its middle, with a bevelled edge."""
        pts = np.asarray(outline, float)
        c = pts.mean(axis=0)
        inner = [p + (c - p) * min(0.4, shrink / np.linalg.norm(c - p)) for p in pts]
        outer = [p + (c - p) * min(0.2, shrink * 0.35 / np.linalg.norm(c - p)) for p in pts]
        top, up = b.v(dome(*c, lift * 1.3)), [b.v(dome(*p, lift)) for p in inner]
        low = [b.v(dome(*p, -0.004)) for p in outer]
        area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, np.roll(pts, -1, axis=0)))
        m = len(pts)
        for i in range(m):
            j = (i + 1) % m
            for q, name in (((top, up[i], up[j]), part + ('' if i % 2 else ':ray')), ((up[i], low[i], low[j], up[j]), part)):
                b.f(q if area < 0 else q[::-1], name)

    inside = [(MIDDLE + (x - MIDDLE) * 0.84, z * 0.84) for x, z in RIM]

    def edge(x):
        return float(np.interp(-x, [-p[0] for p in inside], [p[1] for p in inside]))

    cuts, wide, narrow = (0.248, 0.165, 0.055, -0.062, -0.175, -0.268), 0.088, 0.056
    middles = [(a + c) / 2 for a, c in zip(cuts, cuts[1:])]
    for k, (a, c) in enumerate(zip(cuts, cuts[1:])):
        w0, w1 = (narrow * (0.8 if k == 0 else 1)), (narrow * (0.62 if k == 4 else 1))
        plate([(a, w0), (middles[k], wide * (0.72 if k == 4 else 1)), (c, w1), (c, -w1), (middles[k], -wide * (0.72 if k == 4 else 1)), (a, -w0)], 'scute', 0.009)
    for s in (1, -1):
        for k in range(4):
            a, c = middles[k], middles[k + 1]
            pts = [(a, wide), (cuts[k + 1], narrow), (c, wide * (0.72 if k == 3 else 1))]
            if k == 0:
                pts = [(cuts[0], narrow * 0.8), *pts]
            if k == 3:
                pts += [(cuts[5], narrow * 0.62)]
            far = [(x, z) for x, z in inside[1:-1] if (k == 3 or x > c + 0.012) and (k == 0 or x < a - 0.012)]
            pts += ([] if k == 3 else [(c, edge(c))]) + far[::-1] + ([] if k == 0 else [(a, edge(a))])
            plate([(x, s * z) for x, z in pts], 'scute', 0.009)
        for (p0, p1), (q0, q1) in zip(zip(RIM, RIM[1:]), zip(inside, inside[1:])):
            plate([(x, s * z) for x, z in (p0, p1, q1, q0)], 'margin', 0.0055, 0.007)


def green_turtle():
    """A grazer: a shell of rayed plates, a blunt beaked head tiled with dark scales, long curved
    foreflippers with a dark leading edge and short rounded rudders behind."""
    b = lp.Builder()
    shell(b)
    keys = [(0.5, 0.015, 0.017, 0.019, -0.004, 104), (0.484, 0.026, 0.026, 0.031, -0.001, 104), (0.455, 0.038, 0.034, 0.043, 0.003, 104), (0.42, 0.044, 0.037, 0.049, 0.005, 104),
            (0.385, 0.041, 0.035, 0.046, 0.003, 104), (0.345, 0.033, 0.031, 0.038, -0.001, 104), (0.3, 0.029, 0.029, 0.036, -0.004, 104), (0.24, 0.027, 0.025, 0.036, -0.005, 104)]
    xs = (0.5, 0.486, 0.464, 0.438, 0.41, 0.38, 0.345, 0.3, 0.24)
    h = Hull(b, keys, xs, (0.51, -0.008), (0.2, -0.005), rows=8, split=5, part='head')
    trace(b, h, [(0.503, 6.0, 0), (0.484, 6.0, 0.22), (0.45, 6.05, 0.22), (0.422, 5.6, 0)], 'mouth')
    eye(b, h, 0.462, 3.4, 0.0088, 0.46, rim=1.6)
    for s in (1, -1):
        for x, r, rx, rr in ((0.486, 0.95, 0.009, 0.72), (0.462, 0.95, 0.0115, 0.8), (0.412, 1.05, 0.013, 0.75), (0.418, 2.75, 0.0125, 0.62), (0.39, 3.9, 0.012, 0.52),
                             (0.421, 4.5, 0.0105, 0.45), (0.386, 2.3, 0.0095, 0.5)):
            patch(b, h, x, s * r, rx * 1.18, rr * 1.18, 'scale', 6, 0.0022, sink=-0.0007)
        fore = [((0.2, -0.008, 0.15), (0.09, -0.01, 0.165)), ((0.198, -0.008, 0.215), (0.1, -0.012, 0.215)), ((0.183, -0.01, 0.27), (0.088, -0.014, 0.262)),
                ((0.153, -0.012, 0.32), (0.063, -0.016, 0.305)), ((0.108, -0.016, 0.362), (0.036, -0.018, 0.345)), ((0.056, -0.019, 0.393), (0.01, -0.02, 0.38)),
                ((0.01, -0.02, 0.41), (-0.006, -0.02, 0.404))]
        blade(b, mirrored(fore, s), (0, 1, 0), 0.0135, 'flipper', front='lead')
        rear = [((-0.195, -0.012, 0.085), (-0.275, -0.012, 0.065)), ((-0.232, -0.013, 0.15), (-0.315, -0.014, 0.118)), ((-0.283, -0.014, 0.195), (-0.35, -0.015, 0.155)),
                ((-0.335, -0.015, 0.216), (-0.366, -0.015, 0.19))]
        blade(b, mirrored(rear, s), (0, 1, 0), 0.0105, 'flipper', front='lead')
    patch(b, h, 0.436, 0, 0.012, 0.6, 'scale', 6, 0.0022, sink=-0.0007)
    lp.cone(b, (-0.3, -0.006, 0.0), (-0.38, -0.008, 0.0), 0.014, 6, 'flipper')

    def extra(name, detail, c, n):
        if name in ('flipper', 'plastron') and n[1] < -0.2:
            return '#e0d3a4'
        if name == 'head':
            return '#e0d3a4' if detail == 'belly' else '#9a9367'

    def stroke(p, sign):
        # Long slow wingbeats; the shell stays still.
        out = p.copy()
        out[:, 1] += sign * 0.7 * np.maximum(0, np.abs(p[:, 2]) - 0.26)
        return out

    return b, painter({'back': '#9a9367', 'belly': '#e0d3a4', 'seam': '#3d3020', 'plastron': '#e0d3a4', 'scute': '#6c5531', 'scute:ray': '#8d6f3f', 'margin': '#6c5531',
                       'margin:ray': '#8d6f3f', 'flipper': '#666b45', 'lead': '#465031', 'scale': '#465031', 'mouth': '#3d3020', 'eye': '#0d0e0c', 'socket': '#e0d3a4', 'glint': '#eef4f6'},
                      extra=extra), stroke


# ---------------------------------------------------------------- ocean sunfish


def ocean_sunfish():
    """A great flat disc with no tail: a small round mouth held open, a big calm eye, a scalloped
    rudder for a stern and two tall blades of fin."""
    b = lp.Builder()
    keys = [(0.33, 0.021, 0.022, 0.014, -0.012, 104), (0.312, 0.038, 0.038, 0.024, -0.011, 104), (0.28, 0.088, 0.085, 0.041, -0.006, 104), (0.235, 0.152, 0.148, 0.059, 0.0, 104),
            (0.17, 0.212, 0.209, 0.075, 0.0, 106), (0.09, 0.25, 0.249, 0.084, 0.0, 108), (0.0, 0.262, 0.262, 0.085, 0.0, 110), (-0.08, 0.252, 0.252, 0.074, 0.0, 110),
            (-0.15, 0.223, 0.223, 0.056, 0.0, 110), (-0.2, 0.193, 0.193, 0.038, 0.0, 110), (-0.232, 0.166, 0.166, 0.022, 0.0, 110)]
    xs = (0.33, 0.314, 0.29, 0.258, 0.218, 0.17, 0.115, 0.055, -0.005, -0.06, -0.11, -0.155, -0.195, -0.232)
    # The nose point lies behind the first ring: the mouth stands open.
    h = Hull(b, keys, xs, (0.313, -0.012), (-0.24, 0.0), rows=11, split=7)
    eye(b, h, 0.238, 5.35, 0.0165, 0.42, rim=1.35, lift=0.008)
    for s in (1, -1):
        patch(b, h, 0.125, s * 6.2, 0.013, 0.3, 'gill', 6, 0.002, sink=-0.001)
        foil(b, 'pectoral', (0.095, 0.03, 0.079 * s), (-0.9, 0.22, 0.24 * s), (0.25 * s, 0, 0.97), 0.062, 0.075, ROUNDED, 0.007, back=(0.1, -1, 0))
        fin = [((0.03, 0.225), (-0.18, 0.185)), ((-0.022, 0.295), (-0.172, 0.262)), ((-0.06, 0.358), (-0.167, 0.334)), ((-0.092, 0.417), (-0.166, 0.4)), ((-0.118, 0.463), (-0.166, 0.452)),
               ((-0.138, 0.49), (-0.163, 0.483)), ((-0.15, 0.5), (-0.159, 0.4975))]
        blade(b, [((a[0], s * a[1], 0), (c[0], s * c[1], 0)) for a, c in fin], (0, 0, 1), 0.021, 'fin', front='lead')
    paw(b, 'clavus', ((-0.215, 0.172, 0), (-0.215, -0.172, 0)),
        [(-0.248, 0.163, 0), (-0.272, 0.11, 0), (-0.286, 0.056, 0), (-0.29, 0.0, 0), (-0.286, -0.056, 0), (-0.272, -0.11, 0), (-0.248, -0.163, 0)], 0.017, web=0.9, pair=False)
    spots(b, h, scatter(9, 30, (-0.17, 0.2), (1.2, 8.6), (0.012, 0.024), 0.075), 0.0012)

    def extra(name, detail, c, n):
        if name == 'body' and c[0] > 0.3225:
            return '#33393d'
        if name == 'body' and c[0] > 0.305:
            return '#c4cac8'

    def stroke(p, sign):
        # The dorsal and anal fins scull together from side to side.
        out = p.copy()
        out[:, 2] += sign * 0.3 * np.clip((np.abs(p[:, 1]) - 0.255) / 0.225, 0.0, 1.0)
        return out

    return b, painter({'back': '#8b969c', 'belly': '#b4bebe', 'spot': '#a5afb2', 'fin': '#66727a', 'lead': '#525d64', 'clavus': '#66727a', 'pectoral': '#66727a', 'gill': '#33393d',
                       'eye': '#0c0e10', 'socket': '#d9dedb', 'glint': '#eef4f6'}, extra=extra), stroke
