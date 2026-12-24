"""The harbour, Weddell and leopard seals, the Weddell pup and the California sea lion, each with its
own body plan (large-creature overhaul, pass 3). Built by benchmark_creatures.py; size, reach and
stroke are those of the earlier models."""
from __future__ import annotations

import numpy as np

import lowpoly as lp
from anatomy import Hull, blade, patch, paw, ribbon
from sharks_rays import painter
from whales import trace


def scull(p, sign):
    """True seals swim with the hind end: it sweeps from side to side."""
    rear = np.clip((-p[:, 0] - 0.1) / 0.45, 0.0, 1.0)
    out = p.copy()
    out[:, 2] += sign * 0.14 * rear * rear
    return out


def face(b, h, *, eye, r, dr, pads, mouth, nose=0.489, whiskers=0.05, ear=None):
    """Big dark eyes with a pale rim and a glint, whisker pads, a nose with two slits, a mouth line."""
    x, row = eye
    for s in (1, -1):
        patch(b, h, x, s * row, r * 1.45, dr * 1.45, 'socket', 8, 0.0026, sink=-0.0014)
        patch(b, h, x + 0.0006, s * row, r, dr, 'eye', 8, 0.0074, sink=-0.0026)
        patch(b, h, x + r * 0.42, s * (row - dr * 0.42), r * 0.27, dr * 0.27, 'glint', 4, 0.0084, sink=-0.0058)
        px, prow, pr, pdr, lift = pads
        patch(b, h, px, s * prow, pr, pdr, 'pad', 7, lift)
        p, n = h.at(px, s * prow)
        for k in range(3):
            root = p + n * lift * 0.5 + np.array([-0.004 * k, 0.006 - 0.006 * k, 0])
            lp.cone(b, root, root + np.array([-0.55 - 0.12 * k, 0.12 - 0.3 * k, 0.85 * s]) * whiskers, 0.0016, 3, 'whisker')
        ribbon(b, h, [(nose + 0.001, s * 0.35, 0, 0), (nose - 0.004, s * 1.1, 0.0026, 0), (nose - 0.012, s * 1.7, 0, 0)], 'eye', lift=0.0062, sink=-0.003)
        if ear:
            patch(b, h, ear[0], s * ear[1], 0.0035, 0.09, 'eye', 5, 0.001)
    patch(b, h, nose - 0.002, 0, 0.0105, 2.0, 'nose', 8, 0.0045, sink=-0.0006)
    trace(b, h, mouth, 'mouth')


def spots(b, h, marks, lift=0.0014):
    """Irregular blotches, never the same on both sides: (x, signed row, size, stretch)."""
    for i, (x, row, size, stretch) in enumerate(marks):
        ring = np.linalg.norm(h.point(x, abs(row) + 0.5) - h.point(x, abs(row) - 0.5))
        patch(b, h, x, row, size * stretch, size / ring, 'spot', 5 + i % 2, lift, 0.7 * i, sink=-0.0009)


def scatter(seed, count, x, rows, size, gap):
    """Blotches spread evenly at random over the back and flanks of both sides."""
    rng, found = np.random.default_rng(seed), []
    for _ in range(4000):
        m = (rng.uniform(*x), rng.uniform(*rows) * rng.choice((1, -1)), rng.uniform(*size), rng.uniform(0.9, 1.6))
        if all(((m[0] - q[0]) / gap) ** 2 + ((m[1] - q[1]) * 0.03 / gap) ** 2 > 1 for q in found):
            found.append(m)
        if len(found) == count:
            break
    return found


HIND = ((-0.537, 0.072, 0.05), (-0.514, 0.037, 0.062), (-0.503, 0.002, 0.069), (-0.515, -0.033, 0.074), (-0.54, -0.066, 0.078))


def hind(b, scale=1.0, y=0.0):
    """Two fans held side by side behind the short tail, the outer digits longest."""
    paw(b, 'hind', ((-0.335, 0.017 + y, 0.016), (-0.335, -0.017 + y, 0.024)), [(x, z0 * scale + y, z) for x, z0, z in HIND], 0.0085)


def colours(back, belly, spot, flipper, socket, pad, *, whisker='#d8d2c4', mouth='#2a2624', extra=None):
    return painter({'back': back, 'belly': belly, 'spot': spot, 'flipper': flipper, 'hind': flipper, 'socket': socket, 'pad': pad, 'whisker': whisker,
                    'mouth': mouth, 'nose': '#201d1f', 'eye': '#0c0d10', 'glint': '#eef4f6'}, extra=extra)


def harbour_seal():
    """Small and plump: a round dog-like head on a short neck, short paws, dark blotches over a
    grey-brown coat."""
    b = lp.Builder()
    keys = [(0.488, 0.017, 0.016, 0.021, -0.008, 96), (0.468, 0.029, 0.029, 0.037, -0.007, 96), (0.442, 0.039, 0.037, 0.045, -0.002, 97),
            (0.41, 0.055, 0.044, 0.056, 0.001, 102), (0.375, 0.059, 0.049, 0.061, 0.0, 106), (0.335, 0.056, 0.055, 0.061, -0.001, 106),
            (0.28, 0.068, 0.073, 0.08, 0.0, 104), (0.2, 0.09, 0.096, 0.107, 0.0, 103), (0.1, 0.099, 0.105, 0.12, 0.0, 103), (0.0, 0.097, 0.102, 0.117, 0.0, 103),
            (-0.1, 0.085, 0.088, 0.102, 0.0, 105), (-0.19, 0.068, 0.068, 0.081, 0.0, 109), (-0.27, 0.049, 0.047, 0.058, 0.0, 114),
            (-0.33, 0.034, 0.031, 0.039, 0.0, 120), (-0.37, 0.021, 0.018, 0.022, 0.002, 124)]
    xs = (0.488, 0.472, 0.45, 0.425, 0.398, 0.365, 0.33, 0.285, 0.235, 0.175, 0.105, 0.03, -0.045, -0.115, -0.18, -0.24, -0.29, -0.335, -0.37)
    h = Hull(b, keys, xs, (0.5, -0.008), (-0.415, 0.004), rows=9, split=5)
    face(b, h, eye=(0.436, 3.0), r=0.0125, dr=0.56, pads=(0.474, 4.6, 0.014, 1.15, 0.0065),
         mouth=[(0.49, 6.6, 0), (0.472, 6.4, 0.2), (0.44, 5.9, 0.17), (0.418, 5.3, 0)], ear=(0.383, 3.3))
    paw(b, 'flipper', ((0.25, -0.045, 0.07), (0.175, -0.055, 0.078)),
        [(0.135, -0.127, 0.196), (0.113, -0.125, 0.193), (0.099, -0.117, 0.18), (0.095, -0.105, 0.162), (0.104, -0.09, 0.138)], 0.0095)
    hind(b)
    spots(b, h, scatter(5, 34, (-0.3, 0.37), (0.15, 4.2), (0.0075, 0.0135), 0.05))
    return b, colours('#857b6d', '#c9bfad', '#4c453e', '#5f574d', '#b3a896', '#a89d8c'), scull


def weddell():
    """The heavy one: a small neat head with an upturned mouth on a barrel of a body, short paws,
    dark slate streaked with silver."""
    b = lp.Builder()
    keys = [(0.489, 0.015, 0.015, 0.02, -0.007, 98), (0.47, 0.027, 0.026, 0.034, -0.006, 98), (0.445, 0.036, 0.034, 0.041, -0.002, 100),
            (0.415, 0.047, 0.041, 0.049, 0.0, 104), (0.38, 0.053, 0.049, 0.056, 0.0, 106), (0.33, 0.066, 0.068, 0.073, -0.001, 106),
            (0.26, 0.088, 0.093, 0.1, 0.0, 107), (0.16, 0.107, 0.113, 0.124, 0.0, 109), (0.05, 0.113, 0.119, 0.131, 0.0, 111), (-0.05, 0.111, 0.114, 0.128, 0.0, 112),
            (-0.15, 0.098, 0.097, 0.114, 0.0, 113), (-0.235, 0.076, 0.073, 0.088, 0.0, 116), (-0.3, 0.053, 0.05, 0.062, 0.0, 120), (-0.345, 0.034, 0.031, 0.039, 0.0, 124),
            (-0.375, 0.02, 0.018, 0.022, 0.002, 126)]
    xs = (0.489, 0.473, 0.452, 0.428, 0.4, 0.365, 0.325, 0.275, 0.215, 0.145, 0.07, -0.005, -0.08, -0.15, -0.21, -0.265, -0.31, -0.345, -0.375)
    h = Hull(b, keys, xs, (0.5, -0.007), (-0.415, 0.004), rows=9, split=5)
    face(b, h, eye=(0.438, 3.05), r=0.0115, dr=0.58, pads=(0.474, 4.6, 0.013, 1.1, 0.0055),
         mouth=[(0.49, 6.5, 0), (0.472, 6.2, 0.2), (0.443, 5.4, 0.18), (0.424, 4.5, 0)], whiskers=0.032, ear=(0.395, 3.2))
    paw(b, 'flipper', ((0.25, -0.05, 0.08), (0.18, -0.065, 0.088)),
        [(0.142, -0.127, 0.196), (0.12, -0.126, 0.195), (0.105, -0.12, 0.184), (0.1, -0.11, 0.168), (0.108, -0.097, 0.146)], 0.0095)
    hind(b, 1.05)
    spots(b, h, [(x, r, s, 1.9) for x, r, s, _ in scatter(11, 32, (-0.29, 0.3), (1.6, 6.4), (0.0065, 0.0115), 0.058)])
    return b, colours('#46515d', '#9ba5ae', '#a7b2bb', '#3a4450', '#7f8b96', '#7d8892'), scull


def weddell_pup():
    """All head and eyes: a round face, a soft short body and paws a size too big."""
    b = lp.Builder()
    keys = [(0.487, 0.021, 0.02, 0.026, -0.01, 98), (0.465, 0.04, 0.038, 0.048, -0.008, 98), (0.435, 0.059, 0.051, 0.063, -0.003, 100),
            (0.395, 0.08, 0.063, 0.079, 0.0, 104), (0.35, 0.087, 0.071, 0.087, 0.0, 106), (0.3, 0.082, 0.076, 0.087, 0.0, 106),
            (0.25, 0.085, 0.087, 0.095, 0.0, 106), (0.17, 0.106, 0.11, 0.121, 0.0, 107), (0.07, 0.117, 0.121, 0.134, 0.0, 108), (-0.04, 0.117, 0.119, 0.133, 0.0, 109),
            (-0.14, 0.102, 0.1, 0.115, 0.0, 111), (-0.23, 0.075, 0.072, 0.084, 0.0, 114), (-0.3, 0.05, 0.047, 0.057, 0.0, 118), (-0.345, 0.032, 0.029, 0.036, 0.0, 122),
            (-0.375, 0.02, 0.018, 0.022, 0.002, 124)]
    xs = (0.487, 0.468, 0.445, 0.418, 0.386, 0.35, 0.31, 0.27, 0.22, 0.16, 0.09, 0.015, -0.06, -0.13, -0.195, -0.255, -0.305, -0.345, -0.375)
    h = Hull(b, keys, xs, (0.5, -0.01), (-0.415, 0.004), rows=9, split=5)
    face(b, h, eye=(0.428, 3.2), r=0.0155, dr=0.52, pads=(0.468, 4.7, 0.017, 1.1, 0.0075),
         mouth=[(0.489, 6.6, 0), (0.468, 6.2, 0.17), (0.436, 5.6, 0.15), (0.41, 4.9, 0)], whiskers=0.04, ear=(0.355, 3.3))
    paw(b, 'flipper', ((0.235, -0.055, 0.08), (0.155, -0.065, 0.09)),
        [(0.105, -0.134, 0.206), (0.081, -0.133, 0.204), (0.066, -0.126, 0.19), (0.062, -0.114, 0.171), (0.075, -0.098, 0.146)], 0.0115)
    hind(b, 1.05)
    return b, colours('#978b7e', '#c2b8ab', '#978b7e', '#7d7267', '#c9c0b3', '#b7ada0'), scull


def leopard_seal():
    """Long and sinuous, with a great flat reptilian head: heavy jaws and a gape running back below
    the eye, small eyes, high shoulders, long pointed foreflippers and a spotted throat."""
    b = lp.Builder()
    keys = [(0.488, 0.017, 0.018, 0.026, -0.008, 98), (0.465, 0.029, 0.03, 0.042, -0.007, 98), (0.43, 0.037, 0.042, 0.055, -0.004, 98),
            (0.385, 0.045, 0.053, 0.066, -0.002, 98), (0.34, 0.05, 0.057, 0.068, 0.0, 98), (0.29, 0.049, 0.053, 0.06, 0.001, 98),
            (0.24, 0.056, 0.058, 0.064, 0.0, 99), (0.17, 0.077, 0.078, 0.085, 0.0, 100), (0.09, 0.086, 0.09, 0.098, 0.0, 101), (0.0, 0.085, 0.088, 0.097, 0.0, 102),
            (-0.1, 0.077, 0.077, 0.088, 0.0, 104), (-0.19, 0.063, 0.061, 0.071, 0.0, 108), (-0.27, 0.046, 0.044, 0.053, 0.0, 113), (-0.33, 0.032, 0.029, 0.036, 0.0, 119),
            (-0.37, 0.02, 0.017, 0.021, 0.002, 124)]
    xs = (0.488, 0.47, 0.445, 0.415, 0.38, 0.34, 0.3, 0.255, 0.205, 0.145, 0.08, 0.01, -0.06, -0.125, -0.185, -0.24, -0.29, -0.335, -0.37)

    def brow(x, r):  # A flat crown with a corner along each side of it.
        return 1 + 0.09 * float(np.clip(1 - abs(x - 0.4) / 0.09, 0, 1)) * (r in (2, 3)) - 0.06 * float(np.clip(1 - abs(x - 0.4) / 0.09, 0, 1)) * (r == 0)

    h = Hull(b, keys, xs, (0.5, -0.008), (-0.415, 0.004), rows=9, split=5, shape=brow)
    face(b, h, eye=(0.418, 2.95), r=0.0082, dr=0.36, pads=(0.472, 4.2, 0.014, 0.9, 0.005),
         mouth=[(0.491, 5.7, 0), (0.468, 5.75, 0.2), (0.42, 5.7, 0.24), (0.37, 5.35, 0.2), (0.342, 4.7, 0)], whiskers=0.022, ear=(0.345, 3.0))
    paw(b, 'flipper', ((0.19, -0.04, 0.06), (0.105, -0.05, 0.075)),
        [(0.03, -0.126, 0.188), (0.024, -0.122, 0.18), (0.027, -0.112, 0.163), (0.037, -0.1, 0.143), (0.053, -0.085, 0.12)], 0.0095)
    hind(b, 1.0)
    throat = [(x, r, s, 1.2) for x, r, s, _ in scatter(3, 20, (0.14, 0.36), (4.4, 7.6), (0.0045, 0.0075), 0.03)]
    spots(b, h, throat + scatter(7, 22, (-0.28, 0.12), (2.6, 6.0), (0.0055, 0.0105), 0.055))
    return b, colours('#525c66', '#c3c9cc', '#343b43', '#454e57', '#7b858d', '#8a939a'), scull


def sea_lion():
    """The flier: a dog's face with small furled ears, a long strong neck, a deep chest and great
    smooth foreflippers set at the middle, hind flippers trailing."""
    b = lp.Builder()
    keys = [(0.518, 0.013, 0.014, 0.018, -0.008, 98), (0.5, 0.021, 0.022, 0.028, -0.007, 98), (0.472, 0.027, 0.028, 0.034, -0.003, 100),
            (0.442, 0.039, 0.033, 0.042, 0.002, 104), (0.408, 0.052, 0.037, 0.048, 0.004, 108), (0.37, 0.051, 0.042, 0.048, 0.003, 110),
            (0.32, 0.051, 0.051, 0.053, 0.0, 110), (0.25, 0.066, 0.068, 0.069, -0.002, 110), (0.17, 0.086, 0.087, 0.088, -0.001, 111), (0.08, 0.098, 0.097, 0.099, 0.0, 112),
            (-0.02, 0.093, 0.09, 0.095, 0.0, 114), (-0.12, 0.076, 0.072, 0.079, 0.0, 117), (-0.21, 0.054, 0.051, 0.058, 0.0, 120), (-0.28, 0.036, 0.033, 0.039, 0.0, 124),
            (-0.32, 0.022, 0.02, 0.024, 0.0, 126)]
    xs = (0.518, 0.503, 0.48, 0.455, 0.428, 0.398, 0.362, 0.322, 0.272, 0.215, 0.15, 0.08, 0.005, -0.07, -0.135, -0.19, -0.24, -0.285, -0.32)
    h = Hull(b, keys, xs, (0.53, -0.008), (-0.36, 0.003), rows=9, split=5)
    face(b, h, eye=(0.45, 3.05), r=0.0098, dr=0.5, pads=(0.499, 4.5, 0.013, 1.2, 0.0055), nose=0.519,
         mouth=[(0.52, 6.6, 0), (0.5, 6.3, 0.22), (0.465, 5.9, 0.2), (0.437, 5.3, 0)], whiskers=0.045)
    for s in (1, -1):
        p, n = h.at(0.395, s * 2.9)
        lp.cone(b, p - n * 0.002, p + n * 0.012 + np.array([-0.026, -0.004, 0]), 0.0062, 5, 'ear')
        wing = [((0.215, -0.045, 0.045), (0.1, -0.05, 0.05)), ((0.185, -0.063, 0.1), (0.075, -0.068, 0.1)), ((0.15, -0.08, 0.15), (0.05, -0.084, 0.145)),
                ((0.112, -0.095, 0.195), (0.022, -0.098, 0.188)), ((0.072, -0.107, 0.235), (0.0, -0.109, 0.226)), ((0.036, -0.115, 0.265), (-0.015, -0.116, 0.255)),
                ((0.008, -0.12, 0.284), (-0.02, -0.12, 0.277))]
        blade(b, [tuple(np.multiply(p, (1, 1, s)) for p in row) for row in wing], (0, 0.94, 0.34 * s), 0.015, 'flipper')
    paw(b, 'hind', ((-0.285, 0.008, 0.012), (-0.285, -0.012, 0.026)),
        [(-0.468, 0.012, 0.04), (-0.453, 0.001, 0.056), (-0.447, -0.01, 0.07), (-0.451, -0.021, 0.084), (-0.466, -0.031, 0.097)], 0.0085)

    def row(p, sign):
        """Sea lions fly with their foreflippers: they sweep down and back."""
        out = p.copy()
        wing = np.maximum(0, np.abs(p[:, 2]) - 0.1) * (p[:, 0] > -0.05)
        out[:, 1] += sign * 0.77 * wing
        out[:, 0] -= sign * 0.22 * wing
        return out

    paint = colours('#6a5140', '#94765a', '#6a5140', '#3b2e26', '#8a6e56', '#86694f')
    return b, lambda part, c, n: '#3b2e26' if part == 'ear' else paint(part, c, n), row
