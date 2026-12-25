"""The humpback, minke and killer whale, each with its own body plan (large-creature overhaul,
pass 2). Built by benchmark_creatures.py; size, reach and stroke are those of the earlier models."""
from __future__ import annotations

import numpy as np

import lowpoly as lp
from anatomy import BROAD, SICKLE, UPRIGHT, Hull, blade, patch, ribbon
from sharks_rays import EYE, eyes, painter, paired, upright


def whale_stroke(p, sign):
    """The flukes beat up and down while the head stays steady."""
    rear = np.clip((-p[:, 0] + 0.08) / 0.62, 0.0, 1.0)
    out = p.copy()
    out[:, 1] += sign * 0.11 * rear * rear
    return out


def trace(b, hull, path, part, sides=(1, -1), **detail):
    """A long mark running along the body. `path` is (x, row, half width in rows) from the front;
    it bends at every ring it crosses, so it always lies on the facets."""
    path = np.asarray(path, float)
    xs = sorted({*path[:, 0], *(x for x in hull.xs if path[-1, 0] < x < path[0, 0])}, reverse=True)
    rows = [(x, *(np.interp(-x, -path[:, 0], path[:, k]) for k in (1, 2))) for x in xs]
    for s in sides:
        ribbon(b, hull, [(x, s * r, 0, w) for x, r, w in rows], part, **detail)


def grooves(b, hull, front, back, part='groove'):
    """Throat pleats: long lines from the chin to the navel, one on each ridge of the belly."""
    for r in range(hull.split + 1, hull.rows + 1):
        reach = back + 0.03 * (hull.rows - r)
        start = front - 0.012 * (hull.rows - r)
        trace(b, hull, [(start, r, 0), (start - 0.03, r, 0.13), (reach + 0.05, r, 0.13), (reach, r, 0)], part,
              (1, -1) if r < hull.rows else (1,), lift=0.0012, sink=0.0002)


def flukes(b, rows, thickness, tip=None):
    """The tail: two blades meeting at the notch. `rows` are (z, leading x, trailing x)."""
    for s in (1, -1):
        blade(b, [((lead, 0.0, s * z), (trail, 0.0, s * z)) for z, lead, trail in rows], (0, 1, 0), thickness, 'fluke', tip)


def humpback():
    """Knobbly and long-armed: bumps over a broad flat head, pleated throat, flippers a third of its
    length with lumpy leading edges, a low hump of a fin and ragged flukes, white beneath."""
    b = lp.Builder()
    keys = [(0.488, 0.013, 0.017, 0.024, -0.004, 100), (0.455, 0.026, 0.04, 0.054, -0.006, 100), (0.4, 0.041, 0.068, 0.081, -0.006, 98),
            (0.33, 0.056, 0.092, 0.099, -0.004, 98), (0.24, 0.074, 0.106, 0.108, -0.002, 101), (0.13, 0.086, 0.108, 0.111, 0.0, 105),
            (0.0, 0.088, 0.097, 0.105, 0.0, 109), (-0.12, 0.079, 0.077, 0.089, 0.0, 114), (-0.24, 0.06, 0.053, 0.061, 0.0, 120),
            (-0.34, 0.043, 0.034, 0.035, 0.0, 128), (-0.41, 0.029, 0.021, 0.02, 0.0, 132), (-0.45, 0.018, 0.013, 0.014, 0.0, 132)]
    xs = (0.488, 0.468, 0.44, 0.405, 0.365, 0.32, 0.27, 0.215, 0.15, 0.08, 0.005, -0.07, -0.14, -0.205, -0.265, -0.32, -0.37, -0.415, -0.45)
    h = Hull(b, keys, xs, (0.5, -0.004), (-0.48, 0.0), rows=10, split=5)
    # The long mouth runs back from the snout and turns down below the eye.
    trace(b, h, [(0.49, 4.75, 0), (0.46, 4.75, 0.2), (0.36, 4.5, 0.2), (0.315, 4.8, 0.18), (0.29, 5.35, 0)], 'mouth')
    eyes(b, h, 0.298, 4.25, 0.0085, 0.34)
    for x, r in ((0.468, 0), (0.44, 0), (0.41, 0), (0.38, 0), (0.352, 0)):
        patch(b, h, x, r, 0.009, 0.44, 'knob', 6, 0.005)
    for s in (1, -1):
        for x, r in ((0.462, 2.6), (0.435, 2.5), (0.405, 2.5), (0.375, 2.6), (0.345, 2.8), (0.45, 5.7), (0.418, 5.6), (0.386, 5.5)):
            patch(b, h, x, s * r, 0.0085, 0.38, 'knob', 6, 0.0048)
        patch(b, h, 0.318, s * 0.42, 0.012, 0.2, 'hole', 6, 0.0045)
        arm = [((0.27, -0.055, 0.08), (0.185, -0.06, 0.08)), ((0.246, -0.077, 0.125), (0.163, -0.081, 0.115)), ((0.226, -0.093, 0.163), (0.138, -0.098, 0.15)),
               ((0.19, -0.107, 0.193), (0.114, -0.111, 0.181)), ((0.174, -0.121, 0.231), (0.09, -0.124, 0.213)), ((0.135, -0.134, 0.26), (0.067, -0.137, 0.244)),
               ((0.114, -0.146, 0.295), (0.044, -0.149, 0.276)), ((0.07, -0.158, 0.318), (0.02, -0.159, 0.304)), ((0.036, -0.167, 0.337), (0.002, -0.168, 0.327)),
               ((0.006, -0.173, 0.345), (-0.004, -0.174, 0.342))]
        blade(b, [tuple(np.multiply(p, (1, 1, s)) for p in row) for row in arm], (0, 0.92, 0.39 * s), 0.0125, 'flipper')
    grooves(b, h, 0.45, 0.05)
    upright(b, 'dorsal', -0.105, 0.073, 0.1, 0.034, ((0, 0, 1.0), (0.4, 0.34, 0.97), (0.8, 0.6, 0.92), (1.0, 0.72, 0.9)), thickness=0.016)
    for k, x in enumerate((-0.235, -0.272, -0.307, -0.34, -0.37)):
        patch(b, h, x, 0, 0.011, 0.7, 'knuckle', 6, 0.0065 - 0.0007 * k)
    flukes(b, [(-0.002, -0.415, -0.501), (0.014, -0.417, -0.517), (0.045, -0.424, -0.522), (0.075, -0.433, -0.533), (0.105, -0.445, -0.529),
               (0.135, -0.459, -0.539), (0.165, -0.477, -0.534), (0.193, -0.498, -0.543), (0.215, -0.52, -0.545), (0.228, -0.538, -0.5445)], 0.011, 7)

    def extra(name, detail, c, n):
        if name == 'fluke':
            return '#dfe6e8' if n[1] < 0 and detail != 'tip' else '#2a3a53'
        if name == 'flipper':
            return '#dfe6e8' if n[1] < 0 else None

    return b, painter({'back': '#3b4d68', 'belly': '#b3c2ca', 'mouth': '#253349', 'knob': '#4b5f7c', 'knuckle': '#32435e', 'hole': '#1d2540',
                       'groove': '#8298a8', 'eye': EYE, 'socket': '#66788f', 'dorsal': '#32435e', 'flipper': '#3b4d68'}, extra=extra), whale_stroke


def minke():
    """The small, quick rorqual: a sharp snout with one ridge along it, a slim body, a hooked fin
    set well back and narrow flippers."""
    b = lp.Builder()
    keys = [(0.485, 0.008, 0.009, 0.012, -0.002, 92), (0.45, 0.018, 0.023, 0.031, -0.002, 94), (0.4, 0.029, 0.04, 0.05, -0.002, 96),
            (0.33, 0.044, 0.057, 0.067, 0.0, 99), (0.24, 0.061, 0.069, 0.08, 0.0, 104), (0.17, 0.069, 0.074, 0.085, 0.0, 92),
            (0.08, 0.074, 0.075, 0.086, 0.0, 104), (-0.02, 0.074, 0.069, 0.081, 0.0, 88), (-0.11, 0.066, 0.058, 0.069, 0.0, 99),
            (-0.2, 0.053, 0.045, 0.052, 0.0, 106), (-0.29, 0.037, 0.031, 0.033, 0.0, 114), (-0.36, 0.025, 0.02, 0.019, 0.0, 124),
            (-0.42, 0.016, 0.013, 0.012, 0.0, 130)]
    xs = (0.485, 0.463, 0.435, 0.4, 0.36, 0.315, 0.265, 0.215, 0.165, 0.11, 0.05, -0.015, -0.08, -0.145, -0.21, -0.27, -0.325, -0.375, -0.42)

    def ridge(x, r):
        return 1 + 0.16 * float(np.clip((x - 0.33) / 0.06, 0, 1)) * (r == 0)

    h = Hull(b, keys, xs, (0.5, -0.002), (-0.445, 0.0), rows=9, split=5, shape=ridge)
    trace(b, h, [(0.488, 4.75, 0), (0.46, 4.7, 0.2), (0.375, 4.55, 0.18), (0.345, 4.9, 0.16), (0.325, 5.3, 0)], 'mouth')
    eyes(b, h, 0.332, 4.25, 0.007, 0.32)
    for s in (1, -1):
        patch(b, h, 0.335, s * 0.45, 0.01, 0.2, 'hole', 6, 0.0035)
    grooves(b, h, 0.445, 0.08)
    # Pale smoke sweeps up behind the flipper.
    trace(b, h, [(0.2, 4.6, 0), (0.165, 4.3, 0.3), (0.11, 3.8, 0.42), (0.05, 3.3, 0.25), (-0.02, 3.0, 0)], 'smoke', lift=0.0014, sink=0.0)
    upright(b, 'dorsal', -0.095, 0.058, 0.082, 0.062, SICKLE, thickness=0.01)
    paired(b, 'flipper', (0.255, -0.042, 0.062), 0.062, 0.15, BROAD, drop=0.5, thickness=0.009)
    flukes(b, [(-0.002, -0.392, -0.468), (0.012, -0.394, -0.48), (0.045, -0.402, -0.486), (0.085, -0.417, -0.489), (0.12, -0.437, -0.493),
               (0.148, -0.46, -0.498), (0.166, -0.482, -0.5), (0.172, -0.493, -0.499)], 0.009, 5)

    def extra(name, detail, c, n):
        if name == 'fluke':
            return '#cfd6d2' if n[1] < 0 and detail != 'tip' else '#3c515a'
        if name == 'flipper':
            return '#cfd6d2' if n[1] < 0 else '#5d727a'

    return b, painter({'back': '#48606a', 'belly': '#dcdfd6', 'mouth': '#2a3a42', 'smoke': '#6b8087', 'hole': '#22313a', 'groove': '#adb8b4', 'eye': EYE,
                       'socket': '#7d9095'}, extra=extra), whale_stroke


def killer_whale():
    """Stout and glossy: a rounded head, a tall straight fin, broad paddles. White runs from the chin
    along the belly and flares up each flank; an oval sits behind each eye and a grey saddle behind
    the fin."""
    b = lp.Builder()
    keys = [(0.486, 0.023, 0.021, 0.029, -0.006, 94), (0.45, 0.047, 0.044, 0.057, -0.004, 96), (0.4, 0.068, 0.064, 0.076, -0.002, 102),
            (0.33, 0.087, 0.084, 0.091, 0.0, 116), (0.25, 0.101, 0.097, 0.104, 0.0, 136), (0.15, 0.11, 0.106, 0.111, 0.0, 143),
            (0.05, 0.11, 0.105, 0.11, 0.0, 138), (-0.04, 0.103, 0.096, 0.102, 0.0, 126), (-0.09, 0.095, 0.088, 0.094, 0.0, 108),
            (-0.14, 0.085, 0.079, 0.084, 0.0, 86), (-0.19, 0.072, 0.067, 0.071, 0.0, 76), (-0.235, 0.061, 0.056, 0.059, 0.0, 84),
            (-0.275, 0.051, 0.046, 0.047, 0.0, 118), (-0.32, 0.041, 0.035, 0.035, 0.0, 152), (-0.38, 0.028, 0.023, 0.022, 0.0, 162),
            (-0.43, 0.017, 0.014, 0.014, 0.0, 162)]
    xs = (0.486, 0.464, 0.433, 0.398, 0.36, 0.32, 0.27, 0.205, 0.13, 0.05, -0.03, -0.085, -0.13, -0.175, -0.215, -0.25, -0.285, -0.33, -0.385, -0.43)
    h = Hull(b, keys, xs, (0.5, -0.008), (-0.46, 0.0), rows=9, split=5)
    trace(b, h, [(0.49, 5.1, 0), (0.465, 5.05, 0.17), (0.42, 5.1, 0.17), (0.395, 4.9, 0)], 'mouth')
    eyes(b, h, 0.384, 4.0, 0.006, 0.22)
    trace(b, h, [(0.372, 3.15, 0), (0.355, 3.05, 0.5), (0.33, 3.0, 0.72), (0.3, 3.0, 0.62), (0.275, 3.0, 0.3), (0.262, 3.0, 0)], 'white', lift=0.0022, sink=-0.0006)
    # The saddle: one strip per row of facets, meeting on the ridges so it never breaks over the spine.
    for path in ([(-0.055, 0.5, 0.01, 0.5), (-0.085, 0.5, 0, 0.5), (-0.13, 0.5, 0, 0.5), (-0.15, 0.5, -0.01, 0.5)],
                 [(-0.0625, 1.5, -0.0175, 0.5), (-0.085, 1.5, 0, 0.5), (-0.13, 1.5, 0, 0.5), (-0.166, 1.5, -0.006, 0.5)],
                 [(-0.085, 2.0, 0, 0), (-0.13, 2.25, 0, 0.25), (-0.172, 2.0, 0, 0)]):
        for s in (1, -1):
            ribbon(b, h, [(x, s * r, dx, s * w) for x, r, dx, w in path], 'saddle', lift=0.0022, sink=-0.002)
    patch(b, h, 0.33, 0, 0.009, 0.5, 'hole', 6, 0.003)
    upright(b, 'dorsal', 0.095, 0.098, 0.155, 0.207, UPRIGHT, thickness=0.018)
    paired(b, 'flipper', (0.275, -0.05, 0.078), 0.105, 0.145, ((0, 0, 1.0), (0.18, 0.0, 1.06), (0.42, 0.06, 1.12), (0.68, 0.2, 1.14), (0.88, 0.42, 1.08), (1.0, 0.68, 0.96)),
           drop=0.62, thickness=0.016)
    flukes(b, [(-0.002, -0.405, -0.492), (0.014, -0.407, -0.512), (0.05, -0.418, -0.52), (0.09, -0.434, -0.525), (0.13, -0.458, -0.533),
               (0.165, -0.487, -0.542), (0.186, -0.513, -0.547), (0.195, -0.532, -0.546)], 0.013, 6)

    def extra(name, detail, c, n):
        if name == 'fluke':
            return '#f2f1ec' if n[1] < 0 and detail != 'tip' else '#14171b'

    return b, painter({'back': '#14171b', 'belly': '#f2f1ec', 'white': '#f2f1ec', 'saddle': '#8e969c', 'mouth': '#33383d', 'eye': '#050607',
                       'socket': '#30363c', 'hole': '#050607'}, pale=(), extra=extra), whale_stroke
