"""The eight sharks and three rays, each with its own body plan (large-creature overhaul, pass 1).

Built by benchmark_creatures.py. Every animal keeps the size, reach and stroke of the model it
replaces, so routes, clearances and resting places are unchanged; what is new is its anatomy.
"""
from __future__ import annotations

import math

import numpy as np

import lowpoly as lp
from anatomy import (BROAD, ROUNDED, SICKLE, SMALL, SWEPT, UPRIGHT, Disc, Hull, blade, foil, patch, ribbon)

EYE, GILL = '#0b0f12', '#39454a'

# ---------------------------------------------------------------- shared parts


def shark_stroke(p, sign):
    """The tail sweeps, the head stays steady: the reach of every shark's lateral stroke."""
    rear = np.clip((-p[:, 0] + 0.08) / 0.62, 0.0, 1.0)
    out = p.copy()
    out[:, 2] += sign * 0.11 * rear * rear
    return out


def gills(b, hull, first, step, top, bottom, width=0.0026, count=5, lean=0.006):
    """Five slits on each side, each a shallow bow, the first one nearest the head."""
    for side in (1, -1):
        for k in range(count):
            x = first - k * step
            a, c = top + 0.1 * k, bottom - 0.08 * k
            ribbon(b, hull, [(x + lean, side * a, 0, 0), (x + lean * 0.2, side * (a * 0.65 + c * 0.35), width, 0),
                             (x, side * (a * 0.3 + c * 0.7), width, 0), (x + lean * 0.6, side * c, 0, 0)], 'gill')


def mouth(b, hull, corner, front, row, half=0.0035):
    """An underslung crescent below the snout, from one corner round to the other."""
    n = hull.rows
    mid = (row + n) / 2
    bow = corner + (front - corner) * 0.72
    ribbon(b, hull, [(corner, row, 0, 0), (bow, mid, half, 0), (front, n, half * 1.3, 0), (bow, 2 * n - mid, half, 0),
                     (corner, 2 * n - row, 0, 0)], 'mouth')


def eyes(b, hull, x, row, r, dr, *, rim=1.55, lift=0.005):
    for side in (1, -1):
        patch(b, hull, x, side * row, r * rim, dr * rim, 'socket', 8, 0.0018)
        patch(b, hull, x + 0.0008, side * row, r, dr, 'eye', 6, lift)


def nostrils(b, hull, x, row, part='mouth', length=0.006):
    for side in (1, -1):
        ribbon(b, hull, [(x + length, side * (row - 0.25), 0, 0), (x, side * row, 0.0022, 0), (x - length, side * (row + 0.3), 0, 0)], part)


def tail_fin(b, upper, lower, *, thickness=0.011, upper_tip=None, lower_tip=None):
    """A shark's tail: the spine runs up into the long upper lobe; the lower lobe hangs from it.
    Rows are ((leading x, y), (trailing x, y))."""
    for rows, part, tip in ((upper, 'upper', upper_tip), (lower, 'lower', lower_tip)):
        if rows:
            blade(b, [((*a, 0.0), (*c, 0.0)) for a, c in rows], (0, 0, 1), thickness, part, tip)


def lobe(rows, up=1.0, back=1.0, x0=-0.34, y0=0.0):
    """Restyle a tail lobe: taller or longer, about where it leaves the body."""
    return [tuple((x0 + (p[0] - x0) * back, y0 + (p[1] - y0) * up) for p in row) for row in rows]


UPPER = [((-0.34, 0.02), (-0.392, -0.008)), ((-0.385, 0.046), (-0.43, 0.004)), ((-0.428, 0.083), (-0.452, 0.036)),
         ((-0.468, 0.125), (-0.478, 0.082)), ((-0.494, 0.153), (-0.491, 0.118)), ((-0.507, 0.166), (-0.518, 0.128)),
         ((-0.522, 0.178), (-0.53, 0.164))]
LOWER = [((-0.345, -0.012), (-0.415, 0.012)), ((-0.385, -0.04), (-0.436, -0.01)), ((-0.42, -0.072), (-0.447, -0.045)),
         ((-0.445, -0.094), (-0.46, -0.08)), ((-0.464, -0.107), (-0.47, -0.104))]
STATIONS = (0.492, 0.474, 0.45, 0.42, 0.39, 0.355, 0.315, 0.27, 0.22, 0.16, 0.09, 0.01, -0.07, -0.15, -0.22, -0.28, -0.33, -0.375)


def paired(b, part, base, chord, span, outline, *, drop=0.35, thickness=0.011, tip=None, bend=(0, 0, 0)):
    """Fins out to both sides, sloping down by `drop` (the sine of the angle)."""
    c = math.sqrt(1 - drop * drop)
    foil(b, part, base, (0, -drop, c), (0, c, drop), chord, span, outline, thickness, tip, bend=bend, pair=True)


def upright(b, part, x, y, chord, height, outline, *, thickness=0.013, tip=None, down=False):
    """A fin on the midline: a dorsal, or an anal fin when `down`."""
    foil(b, part, (x, y, 0), (0, -1 if down else 1, 0), (0, 0, 1), chord, height, outline, thickness, tip)


def painter(colours, *, pale=('pectoral', 'pelvic'), extra=None):
    """One colour per anatomical part; the undersides of the paired fins take the belly's."""

    def colour(part, c, n):
        name, _, detail = part.partition(':')
        if extra:
            found = extra(name, detail, c, n)
            if found:
                return found
        if part in colours:
            return colours[part]
        if name in pale and n[1] < -0.25:
            return colours['belly']
        if detail in colours:
            return colours[detail]
        return colours.get(name, colours['back'])

    return colour


# ---------------------------------------------------------------- sharks


def blacktip():
    """Sleek and even, a rounded snout, a tall sickle dorsal; every fin dipped in black, and the white
    of the belly sweeping up the flank ahead of the pelvic fins."""
    b = lp.Builder()
    keys = [(0.492, 0.009, 0.007, 0.016, 0.0, 87), (0.45, 0.026, 0.02, 0.041, 0.0, 91), (0.39, 0.044, 0.036, 0.058, 0.0, 95),
            (0.3, 0.063, 0.053, 0.071, 0.0, 91), (0.2, 0.075, 0.063, 0.079, 0.0, 88), (0.1, 0.079, 0.066, 0.08, 0.0, 90),
            (-0.02, 0.073, 0.057, 0.071, 0.0, 80), (-0.12, 0.06, 0.045, 0.056, 0.0, 66), (-0.17, 0.052, 0.039, 0.046, 0.0, 78), (-0.24, 0.04, 0.03, 0.034, 0.0, 91),
            (-0.32, 0.026, 0.021, 0.02, 0.003, 91), (-0.375, 0.019, 0.015, 0.012, 0.008, 91)]
    h = Hull(b, keys, STATIONS, (0.5, 0.0), (-0.42, 0.014))
    eyes(b, h, 0.408, 3.75, 0.0085, 0.42)
    nostrils(b, h, 0.462, 6.1)
    mouth(b, h, 0.385, 0.426, 6.0)
    gills(b, h, 0.306, 0.0165, 3.1, 5.0)
    upright(b, 'dorsal', 0.12, 0.066, 0.15, 0.138, SICKLE, tip=0.72)
    upright(b, 'dorsal2', -0.205, 0.036, 0.052, 0.044, SMALL, thickness=0.007, tip=0.6)
    upright(b, 'anal', -0.215, -0.024, 0.052, 0.046, SMALL, thickness=0.007, tip=0.6, down=True)
    paired(b, 'pectoral', (0.222, -0.034, 0.05), 0.105, 0.25, SWEPT, tip=0.82)
    paired(b, 'pelvic', (-0.085, -0.036, 0.026), 0.062, 0.06, SMALL, drop=0.6, thickness=0.007, tip=0.7)
    tail_fin(b, UPPER, LOWER, upper_tip=4, lower_tip=2)
    return b, painter({'back': '#6e7e86', 'belly': '#e6e7dd', 'tip': '#14191c', 'eye': EYE, 'socket': '#aab4b4',
                       'gill': GILL, 'mouth': '#55605f'}), shark_stroke


def whitetip():
    """Slim and low, with a short blunt head, heavy brows and tubular nostrils; two white-tipped
    fins catch the light in the cave."""
    b = lp.Builder()
    keys = [(0.482, 0.015, 0.012, 0.03, 0.0, 85), (0.455, 0.028, 0.02, 0.048, 0.0, 89), (0.4, 0.042, 0.031, 0.062, 0.0, 93),
            (0.31, 0.053, 0.044, 0.067, 0.0, 93), (0.2, 0.063, 0.054, 0.071, 0.0, 91), (0.08, 0.067, 0.056, 0.071, 0.0, 89),
            (-0.05, 0.061, 0.049, 0.062, 0.0, 87), (-0.16, 0.049, 0.038, 0.047, 0.0, 87), (-0.27, 0.034, 0.026, 0.029, 0.0, 89),
            (-0.375, 0.019, 0.015, 0.013, 0.007, 89)]
    xs = (0.482, 0.468, 0.448, *STATIONS[3:])
    h = Hull(b, keys, xs, (0.49, 0.001), (-0.42, 0.013))
    eyes(b, h, 0.422, 3.3, 0.0082, 0.42)
    for s in (1, -1):  # the brow ridge that gives it its sleepy look
        ribbon(b, h, [(0.445, s * 2.75, 0, 0), (0.424, s * 2.6, 0, 0.3), (0.395, s * 2.75, 0, 0)], 'brow', lift=0.006)
        lp.cone(b, (0.468, -0.008, s * 0.024), (0.482, -0.024, s * 0.028), 0.005, 5, 'brow')
    mouth(b, h, 0.408, 0.444, 5.9)
    gills(b, h, 0.312, 0.0165, 3.2, 5.0)
    upright(b, 'dorsal', 0.095, 0.054, 0.135, 0.128, SICKLE, tip=0.66)
    upright(b, 'dorsal2', -0.17, 0.038, 0.085, 0.072, SMALL, thickness=0.009)
    upright(b, 'anal', -0.195, -0.024, 0.07, 0.056, SMALL, thickness=0.008, down=True)
    paired(b, 'pectoral', (0.222, -0.032, 0.046), 0.115, 0.254, SWEPT, drop=0.35)
    paired(b, 'pelvic', (-0.07, -0.032, 0.024), 0.07, 0.062, SMALL, drop=0.5, thickness=0.007)
    tail_fin(b, UPPER, lobe(LOWER, 0.95), upper_tip=3)
    return b, painter({'back': '#6b726f', 'belly': '#e6e3d6', 'tip': '#f7f5ed', 'brow': '#59605d', 'eye': '#0b0f12',
                       'socket': '#a7a99c', 'gill': '#3b4442', 'mouth': '#565c58'}), shark_stroke


def great_white():
    """A heavy spindle: conical snout, deep chest, tall upright dorsal, a keeled tail stock and a
    near-even crescent tail. Slate above, white below, with a ragged line between."""
    b = lp.Builder()
    keys = [(0.488, 0.011, 0.01, 0.013, 0.0, 92), (0.455, 0.031, 0.026, 0.034, 0.0, 97), (0.4, 0.056, 0.046, 0.056, 0.0, 106),
            (0.345, 0.075, 0.063, 0.073, 0.0, 98), (0.27, 0.093, 0.082, 0.09, 0.0, 104), (0.18, 0.106, 0.096, 0.102, 0.0, 94),
            (0.08, 0.108, 0.098, 0.104, 0.0, 101), (-0.03, 0.096, 0.086, 0.09, 0.0, 92), (-0.14, 0.071, 0.063, 0.068, 0.0, 103),
            (-0.24, 0.045, 0.039, 0.043, 0.0, 94), (-0.31, 0.028, 0.024, 0.031, 0.0, 97), (-0.36, 0.019, 0.017, 0.035, 0.002, 92),
            (-0.4, 0.016, 0.015, 0.024, 0.004, 92)]
    xs = (0.488, 0.47, 0.445, 0.41, 0.375, 0.335, 0.29, 0.235, 0.175, 0.11, 0.04, -0.03, -0.1, -0.17, -0.235, -0.29, -0.33, -0.365, -0.4)
    h = Hull(b, keys, xs, (0.5, 0.001), (-0.425, 0.005))
    eyes(b, h, 0.412, 3.6, 0.0085, 0.34)
    nostrils(b, h, 0.455, 5.6)
    mouth(b, h, 0.355, 0.42, 5.75, 0.006)
    gills(b, h, 0.288, 0.017, 3.0, 5.2, 0.003, lean=0.009)
    upright(b, 'dorsal', 0.13, 0.094, 0.158, 0.142, UPRIGHT, thickness=0.016)
    upright(b, 'dorsal2', -0.225, 0.036, 0.026, 0.024, SMALL, thickness=0.005)
    upright(b, 'anal', -0.24, -0.03, 0.026, 0.026, SMALL, thickness=0.005, down=True)
    paired(b, 'pectoral', (0.205, -0.056, 0.066), 0.118, 0.178, SWEPT, drop=0.42, thickness=0.014, tip=0.8)
    paired(b, 'pelvic', (-0.1, -0.055, 0.03), 0.055, 0.052, SMALL, drop=0.6, thickness=0.008)
    tail_fin(b, [((-0.352, 0.012), (-0.418, -0.002)), ((-0.386, 0.045), (-0.433, 0.018)), ((-0.42, 0.092), (-0.448, 0.058)),
                 ((-0.45, 0.133), (-0.468, 0.106)), ((-0.474, 0.16), (-0.484, 0.143)), ((-0.494, 0.178), (-0.5, 0.174))],
             [((-0.352, -0.01), (-0.418, 0.006)), ((-0.384, -0.04), (-0.43, -0.012)), ((-0.415, -0.082), (-0.442, -0.05)),
              ((-0.443, -0.118), (-0.459, -0.092)), ((-0.464, -0.141), (-0.473, -0.129)), ((-0.48, -0.156), (-0.485, -0.153))], thickness=0.012)

    def under(name, detail, c, n):
        # Black tips under the pectorals only, as on the living animal.
        if name == 'pectoral' and detail == 'tip':
            return '#2b3337' if n[1] < 0 else None

    return b, painter({'back': '#5f6e75', 'belly': '#ebe9df', 'eye': '#080b0d', 'socket': '#4d5a60', 'gill': '#333f45', 'mouth': '#6a5a57',
                       'pectoral:tip': '#5f6e75'}, extra=under), shark_stroke


def leopard():
    """A slender bottom shark: small rounded fins, a second dorsal almost as large as the first and
    a long low tail; saddles across the back with a spot between each pair."""
    b = lp.Builder()
    keys = [(0.482, 0.012, 0.009, 0.024, -0.002, 86), (0.45, 0.024, 0.017, 0.042, -0.001, 90), (0.39, 0.038, 0.029, 0.054, 0.0, 94),
            (0.3, 0.05, 0.042, 0.06, 0.0, 94), (0.2, 0.059, 0.05, 0.063, 0.0, 94), (0.09, 0.062, 0.052, 0.062, 0.0, 94),
            (-0.04, 0.056, 0.045, 0.053, 0.0, 94), (-0.15, 0.046, 0.035, 0.04, 0.0, 94), (-0.27, 0.034, 0.025, 0.026, 0.0, 94),
            (-0.375, 0.021, 0.016, 0.013, 0.003, 94)]
    h = Hull(b, keys, (0.482, 0.468, 0.446, *STATIONS[3:]), (0.49, -0.002), (-0.43, 0.008))
    eyes(b, h, 0.42, 3.2, 0.0085, 0.4)
    nostrils(b, h, 0.462, 6.3)
    mouth(b, h, 0.41, 0.438, 6.1)
    gills(b, h, 0.312, 0.015, 3.6, 5.2, 0.0022)
    # Saddles taper down the flanks between the fins; a round spot sits low between two saddles.
    for x, w in ((0.345, 0.012), (0.25, 0.017), (0.165, 0.016), (-0.055, 0.019), (-0.13, 0.016), (-0.265, 0.013), (-0.33, 0.011)):
        ribbon(b, h, [(x + 0.004, -3, 0, 0), (x + 0.002, -2, w * 0.72, 0), (x, -1, w, 0), (x, 0, w * 0.9, 0), (x, 1, w, 0),
                      (x + 0.002, 2, w * 0.72, 0), (x + 0.004, 3, 0, 0)], 'saddle', lift=0.003, sink=-0.0008)
    for x, r in ((0.3, 3.1), (0.205, 3.9), (0.12, 3.9), (0.07, 3.0), (0.02, 3.9), (-0.02, 3.0), (-0.095, 3.9), (-0.17, 3.8), (-0.215, 3.0), (-0.3, 3.7)):
        for s in (1, -1):
            patch(b, h, x, s * r, 0.0115, 0.4, 'saddle', 6, 0.003, 0.4, -0.0004)
    upright(b, 'dorsal', 0.115, 0.05, 0.13, 0.092, BROAD, thickness=0.012)
    upright(b, 'dorsal2', -0.16, 0.036, 0.095, 0.068, ROUNDED, thickness=0.009)
    upright(b, 'anal', -0.245, -0.02, 0.055, 0.034, SMALL, thickness=0.006, down=True)
    paired(b, 'pectoral', (0.222, -0.032, 0.042), 0.1, 0.196, BROAD, drop=0.35)
    paired(b, 'pelvic', (-0.055, -0.032, 0.022), 0.065, 0.06, SMALL, drop=0.5, thickness=0.007)
    # The tail lies almost in line with the body, its upper lobe long and notched near the end.
    tail_fin(b, [((-0.33, 0.021), (-0.375, -0.016)), ((-0.385, 0.038), (-0.415, -0.018)), ((-0.43, 0.058), (-0.45, 0.004)),
                 ((-0.47, 0.079), (-0.478, 0.036)), ((-0.496, 0.095), (-0.496, 0.06)), ((-0.508, 0.103), (-0.522, 0.066)), ((-0.522, 0.112), (-0.53, 0.098))],
             [((-0.34, -0.012), (-0.405, 0.0)), ((-0.37, -0.032), (-0.418, -0.018)), ((-0.395, -0.046), (-0.422, -0.038))], thickness=0.009)
    for x, y in ((-0.41, 0.03), (-0.465, 0.06)):
        for s in (1, -1):
            lp.gem(b, (x, y, s * 0.005), (0.011, 0.012, 0.0035), 'saddle', 6, 2)

    return b, painter({'back': '#a89772', 'belly': '#e6dec6', 'saddle': '#443e31', 'eye': EYE, 'socket': '#c7b88f', 'gill': '#6a5e47',
                       'mouth': '#6f644e'}), shark_stroke


def nurse():
    """A broad, flat-headed sleeper: tiny eyes, two barbels at a small mouth, two rounded dorsals set
    far back and a long single-lobed tail."""
    b = lp.Builder()
    keys = [(0.458, 0.018, 0.013, 0.05, -0.004, 88), (0.43, 0.032, 0.021, 0.078, -0.003, 94), (0.37, 0.047, 0.032, 0.098, 0.0, 98),
            (0.28, 0.06, 0.044, 0.105, 0.0, 98), (0.17, 0.068, 0.053, 0.103, 0.0, 96), (0.05, 0.067, 0.052, 0.094, 0.0, 96),
            (-0.07, 0.059, 0.044, 0.076, 0.0, 96), (-0.18, 0.046, 0.034, 0.053, 0.0, 96), (-0.29, 0.032, 0.024, 0.029, 0.002, 96),
            (-0.4, 0.019, 0.015, 0.012, 0.01, 96)]
    xs = (0.458, 0.446, 0.425, 0.398, 0.365, 0.325, 0.28, 0.225, 0.16, 0.09, 0.015, -0.06, -0.135, -0.205, -0.27, -0.33, -0.375, -0.41)
    h = Hull(b, keys, xs, (0.472, -0.004), (-0.44, 0.012))
    eyes(b, h, 0.398, 2.9, 0.0075, 0.32)
    # A small mouth right at the front, with a barbel on each side.
    n = h.rows
    ribbon(b, h, [(0.418, 6.2, 0, 0), (0.438, 7, 0.0035, 0), (0.445, 8, 0.004, 0), (0.438, 9, 0.0035, 0), (0.418, 2 * n - 6.2, 0, 0)], 'mouth')
    for s in (1, -1):
        lp.tube(b, [(0.452, -0.012, s * 0.024), (0.464, -0.03, s * 0.027), (0.462, -0.05, s * 0.031)], [0.0045, 0.0032, 0.0012], 5, 'barbel')
    gills(b, h, 0.3, 0.015, 3.5, 5.0, 0.0024)
    upright(b, 'dorsal', -0.035, 0.05, 0.13, 0.08, ROUNDED, thickness=0.014)
    upright(b, 'dorsal2', -0.195, 0.036, 0.1, 0.062, ROUNDED, thickness=0.011)
    upright(b, 'anal', -0.245, -0.022, 0.075, 0.04, SMALL, thickness=0.008, down=True)
    paired(b, 'pectoral', (0.235, -0.032, 0.07), 0.125, 0.178, BROAD, drop=0.32, thickness=0.013)
    paired(b, 'pelvic', (-0.05, -0.032, 0.036), 0.075, 0.064, BROAD, drop=0.4, thickness=0.008)
    tail_fin(b, [((-0.34, 0.029), (-0.385, -0.014)), ((-0.395, 0.044), (-0.422, -0.028)), ((-0.44, 0.058), (-0.456, -0.016)),
                 ((-0.478, 0.071), (-0.486, 0.004)), ((-0.502, 0.079), (-0.503, 0.03)), ((-0.514, 0.082), (-0.526, 0.03)), ((-0.526, 0.082), (-0.53, 0.06))],
             None, thickness=0.01)
    return b, painter({'back': '#8a7a5b', 'belly': '#cdbf99', 'barbel': '#6b5e47', 'eye': EYE, 'socket': '#a89a78', 'gill': '#5f543f',
                       'mouth': '#5c523f'}), shark_stroke


def _hammer(b, rows, thickness, eye):
    """The cephalofoil: one wing across the head, thick in the middle, an eye on each tip."""
    for s in (1, -1):
        rings = []
        for z, lead, trail, y, t in rows:
            pts = [(lead, y, s * z)]
            pts += [(lead + (trail - lead) * u, y + h * thickness * t, s * z) for u, h in ((0.2, 0.75), (0.5, 1.0), (0.8, 0.6))]
            pts += [(trail, y, s * z)]
            pts += [(lead + (trail - lead) * u, y - h * thickness * t, s * z) for u, h in ((0.8, 0.45), (0.5, 0.75), (0.2, 0.6))]
            rings.append([b.v(p) for p in pts])
        for r0, r1 in zip(rings, rings[1:]):
            for j in range(8):
                k = (j + 1) % 8
                b.f((r0[j], r1[j], r1[k], r0[k]), 'head:back' if j < 4 else 'head:belly')
        b.f(tuple(rings[-1]), 'head:back')
        b.f(tuple(reversed(rings[0])), 'head:back')
        x, y, z, r = eye
        lp.gem(b, (x, y, s * z), (r * 1.25, r * 0.95, r * 0.75), 'eye', 6, 3)


def _hammer_mouth(b, x, y):
    pts = [(x - 0.03, 0.03), (x - 0.008, 0.02), (x, 0.0), (x - 0.008, -0.02), (x - 0.03, -0.03)]
    lp.tube(b, [(px, y, z) for px, z in pts], [0.0015, 0.003, 0.0034, 0.003, 0.0015], 4, 'mouth')


HAMMER_KEYS = [(0.42, 0.022, 0.018, 0.038, 0.0, 88), (0.36, 0.041, 0.033, 0.049, 0.0, 90), (0.27, 0.06, 0.049, 0.063, 0.0, 90),
               (0.17, 0.073, 0.06, 0.072, 0.0, 88), (0.07, 0.075, 0.06, 0.071, 0.0, 90), (-0.04, 0.067, 0.052, 0.062, 0.0, 88),
               (-0.15, 0.052, 0.04, 0.047, 0.0, 88), (-0.25, 0.036, 0.027, 0.031, 0.0, 90), (-0.33, 0.023, 0.018, 0.018, 0.003, 90),
               (-0.375, 0.018, 0.014, 0.012, 0.007, 90)]
HAMMER_XS = (0.42, 0.395, 0.365, 0.33, 0.29, 0.245, 0.195, 0.14, 0.08, 0.015, -0.055, -0.13, -0.2, -0.265, -0.32, -0.375)


def great_hammerhead():
    """The largest hammerhead: a nearly straight front to its head and a towering sickle dorsal."""
    b = lp.Builder()
    h = Hull(b, HAMMER_KEYS, HAMMER_XS, (0.44, 0.0), (-0.42, 0.013))
    _hammer(b, [(-0.002, 0.468, 0.365, 0.001, 1.0), (0.04, 0.47, 0.374, 0.001, 0.98), (0.085, 0.469, 0.391, 0.0, 0.8), (0.13, 0.464, 0.4, -0.001, 0.64),
                (0.158, 0.459, 0.403, -0.001, 0.56), (0.17, 0.45, 0.41, -0.001, 0.4)], 0.022, (0.43, 0.0, 0.171, 0.0095))
    _hammer_mouth(b, 0.4, -0.0245)
    gills(b, h, 0.292, 0.0165, 3.1, 5.0)
    upright(b, 'dorsal', 0.155, 0.06, 0.14, 0.219, SICKLE, thickness=0.014)
    upright(b, 'dorsal2', -0.195, 0.034, 0.06, 0.068, SMALL, thickness=0.007)
    upright(b, 'anal', -0.2, -0.026, 0.06, 0.056, SMALL, thickness=0.007, down=True)
    paired(b, 'pectoral', (0.218, -0.036, 0.046), 0.1, 0.222, SWEPT, drop=0.34)
    paired(b, 'pelvic', (-0.08, -0.034, 0.024), 0.07, 0.072, SMALL, drop=0.55, thickness=0.007)
    tail_fin(b, UPPER, LOWER)
    return b, painter({'back': '#6e8582', 'belly': '#dfdfd1', 'eye': EYE, 'gill': '#37484a', 'mouth': '#5b6866'}), shark_stroke


def scalloped_hammerhead():
    """Smaller, with a bowed, scalloped front to its head, a lower dorsal and dusky fin tips."""
    b = lp.Builder()
    keys = [(x, t * 0.95, u * 0.95, w * 0.95, y, line) for x, t, u, w, y, line in HAMMER_KEYS]
    h = Hull(b, keys, HAMMER_XS, (0.44, 0.0), (-0.42, 0.013))
    # Four scallops: a notch on the midline and one towards each side; the tips sweep back.
    _hammer(b, [(-0.002, 0.468, 0.365, 0.001, 1.0), (0.018, 0.476, 0.367, 0.001, 1.0), (0.044, 0.478, 0.373, 0.001, 0.94), (0.063, 0.467, 0.381, 0.0, 0.86),
                (0.09, 0.468, 0.388, 0.0, 0.74), (0.112, 0.456, 0.39, -0.001, 0.64), (0.134, 0.447, 0.39, -0.001, 0.54), (0.147, 0.431, 0.395, -0.001, 0.4)],
            0.021, (0.413, 0.0, 0.148, 0.009))
    _hammer_mouth(b, 0.4, -0.0235)
    gills(b, h, 0.292, 0.0165, 3.1, 5.0)
    upright(b, 'dorsal', 0.135, 0.056, 0.13, 0.15, SICKLE)
    upright(b, 'dorsal2', -0.215, 0.032, 0.045, 0.036, SMALL, thickness=0.006)
    upright(b, 'anal', -0.21, -0.025, 0.055, 0.046, SMALL, thickness=0.006, down=True)
    paired(b, 'pectoral', (0.218, -0.034, 0.044), 0.095, 0.208, SWEPT, drop=0.34, tip=0.8)
    paired(b, 'pelvic', (-0.08, -0.032, 0.023), 0.06, 0.054, SMALL, drop=0.55, thickness=0.007)
    tail_fin(b, UPPER, LOWER, lower_tip=2)

    def under(name, detail, c, n):
        if name == 'pectoral' and detail == 'tip' and n[1] > 0:
            return '#718783'

    return b, painter({'back': '#718783', 'belly': '#e0dfd1', 'tip': '#2f3b3a', 'eye': EYE, 'gill': '#38494a', 'mouth': '#5d6a67'}, extra=under), shark_stroke


def whale_shark():
    """The gentle giant: a broad flat head with its mouth right across the front, three ridges down
    each side of the back, and pale spots between pale bars."""
    b = lp.Builder()
    keys = [(0.462, 0.028, 0.026, 0.088, 0.0, 92), (0.43, 0.043, 0.038, 0.112, 0.0, 96), (0.36, 0.063, 0.055, 0.124, 0.0, 100),
            (0.27, 0.08, 0.068, 0.125, 0.0, 100), (0.16, 0.091, 0.075, 0.119, 0.0, 98), (0.04, 0.09, 0.072, 0.106, 0.0, 98),
            (-0.08, 0.077, 0.059, 0.085, 0.0, 96), (-0.19, 0.056, 0.042, 0.059, 0.0, 96), (-0.29, 0.035, 0.027, 0.036, 0.0, 96),
            (-0.35, 0.024, 0.019, 0.026, 0.004, 94), (-0.4, 0.018, 0.014, 0.014, 0.01, 94)]
    xs = (0.462, 0.445, 0.42, 0.385, 0.34, 0.29, 0.235, 0.175, 0.11, 0.04, -0.03, -0.1, -0.165, -0.225, -0.28, -0.33, -0.375, -0.405)

    def ridges(x, r):
        # Long keels on rows 1, 3 and 5, fading in behind the head and out at the tail.
        fade = np.clip((0.36 - x) / 0.12, 0, 1) * np.clip((x + 0.36) / 0.15, 0, 1)
        return 1 + 0.045 * fade * (1 if r in (1, 3, 5) else -0.6 if r in (2, 4) else 0)

    h = Hull(b, keys, xs, (0.468, 0.0), (-0.43, 0.014), rows=9, split=6, shape=ridges)
    # The mouth: a dark letterbox between two lips, almost as wide as the head.
    lp.gem(b, (0.461, 0.001, 0.0), (0.0085, 0.0095, 0.08), 'mouth', 10, 4)
    eyes(b, h, 0.425, 5.0, 0.0078, 0.3, rim=1.6)
    gills(b, h, 0.305, 0.0185, 3.8, 6.6, 0.0034, lean=0.008)
    # A checkerboard: bars across the back, a row of spots between each pair.
    columns = [0.33, 0.275, 0.22, 0.165, 0.11, 0.055, 0.0, -0.055, -0.11, -0.165, -0.22, -0.275]
    for i, x in enumerate(columns):
        reach, w = (3 if 0.2 < x < 0.32 else 5), 0.0042
        for s in (1, -1):
            ribbon(b, h, [(x, s * 0.4, 0, 0), *((x, s * r, w, 0) for r in range(1, reach)), (x, s * (reach - 0.05), 0, 0)], 'bar', lift=0.0024, sink=-0.0008)
        if i + 1 < len(columns):
            m = (x + columns[i + 1]) / 2
            size = 0.0088 if x > -0.1 else 0.0068
            for r in (0.75, 2.2, 3.6, 4.9) if x > -0.18 else (0.9, 2.6, 4.3):
                if x > 0.18 and r > 3.3:
                    continue
                for s in (1, -1):
                    patch(b, h, m, s * r, size, size * 26, 'spot', 5, 0.003, 0.3 * i, -0.0004)
    for x, r in ((0.435, 1.4), (0.41, 0.8), (0.41, 2.5), (0.385, 1.7), (0.385, 3.3), (0.36, 0.7), (0.36, 2.5)):
        for s in (1, -1):
            patch(b, h, x, s * r, 0.0055, 0.2, 'spot', 5, 0.0022)
    upright(b, 'dorsal', -0.015, 0.07, 0.13, 0.116, BROAD, thickness=0.016)
    upright(b, 'dorsal2', -0.21, 0.044, 0.05, 0.042, SMALL, thickness=0.008)
    upright(b, 'anal', -0.215, -0.032, 0.045, 0.036, SMALL, thickness=0.007, down=True)
    paired(b, 'pectoral', (0.235, -0.04, 0.09), 0.125, 0.236, SWEPT, drop=0.36, thickness=0.016)
    paired(b, 'pelvic', (-0.1, -0.044, 0.03), 0.055, 0.05, SMALL, drop=0.5, thickness=0.008)
    tail_fin(b, lobe(UPPER, 1.02), lobe(LOWER, 0.95), thickness=0.013)
    return b, painter({'back': '#4e6870', 'belly': '#dcdbc7', 'spot': '#e6e8d8', 'bar': '#8ea5a6', 'mouth': '#172024', 'eye': EYE, 'socket': '#8fa3a4',
                       'gill': '#2f4249'}), shark_stroke


# ---------------------------------------------------------------- rays


def ray_stroke(p, sign):
    """A wave out along the wings: the tips rise and fall most and the trailing edge follows."""
    out = p.copy()
    wing = np.maximum(0, np.abs(p[:, 2]) - 0.06)
    outboard = np.minimum(1, wing / 0.4)
    follow = np.clip((0.03 - p[:, 0]) / 0.06, 0.0, 1.0)
    out[:, 1] += sign * 0.415 * wing * outboard - sign * 0.12 * outboard * (1 - outboard) * follow
    return out


def _under_gills(b, disc, xs, z0, z1, edges, part='gill'):
    """Five pairs of slits on the belly, angling in towards the tail. `edges` gives u for an x."""
    for s in (1, -1):
        for k, x in enumerate(xs):
            a, c = z0 - 0.004 * k, z1 - 0.007 * k
            ribbon(b, disc, [(-edges(x - 0.004), s * a, 0, 0), (-edges(x), s * (a + c) / 2, 0.009, 0), (-edges(x + 0.004), s * c, 0, 0)], part)


def _spread(disc, x, z):
    """The chord fraction of point x on the disc at z."""
    zs = [s[0] for s in disc.stations]
    lead, trail = (np.interp(abs(z), zs, [s[k] for s in disc.stations]) for k in (1, 2))
    return float(np.clip((x - lead) / (trail - lead), 0.02, 0.98))


def _spot(b, disc, x, z, r, part, sides=6, lift=0.0022):
    u = _spread(disc, x, z)
    zs = [s[0] for s in disc.stations]
    chord = np.interp(abs(z), zs, [s[1] - s[2] for s in disc.stations])
    patch(b, disc, u, z, r / chord, r, part, sides, lift, 0.3)


def eagle_ray():
    """Long pointed wings, a raised head with a duck-billed snout, white spots and rings over dark
    blue, and a whip of a tail."""
    b = lp.Builder()
    d = Disc(b, [(0.0, 0.29, -0.155, 0.047, 0.022, 0.0), (0.035, 0.283, -0.152, 0.045, 0.021, 0.0), (0.07, 0.245, -0.142, 0.04, 0.019, 0.0),
                 (0.115, 0.214, -0.125, 0.034, 0.017, 0.0), (0.175, 0.19, -0.098, 0.028, 0.014, 0.0), (0.245, 0.155, -0.072, 0.022, 0.011, 0.0),
                 (0.32, 0.11, -0.055, 0.016, 0.008, 0.0), (0.395, 0.055, -0.048, 0.011, 0.006, 0.0), (0.455, -0.0, -0.05, 0.007, 0.004, 0.0),
                 (0.488, -0.036, -0.056, 0.004, 0.003, 0.0), (0.5, -0.056, -0.064, 0.002, 0.002, 0.0)])
    head = [(0.262, 0.03, 0.017, 0.05, 0.004, 98), (0.3, 0.032, 0.018, 0.052, 0.003, 98), (0.335, 0.026, 0.016, 0.046, 0.001, 98), (0.362, 0.015, 0.012, 0.035, -0.003, 98),
            (0.386, 0.007, 0.007, 0.022, -0.007, 98)]
    h = Hull(b, head, (0.386, 0.372, 0.35, 0.328, 0.304, 0.28, 0.262), (0.4, -0.008), (0.23, 0.0), rows=6, split=4, part='head')
    for s in (1, -1):
        patch(b, h, 0.312, s * 3.1, 0.0115, 0.62, 'socket', 8, 0.003)
        patch(b, h, 0.313, s * 3.1, 0.0075, 0.4, 'eye', 6, 0.007)
        patch(b, h, 0.283, s * 2.6, 0.0075, 0.42, 'spiracle', 6, 0.0012)
    ribbon(b, h, [(0.325, 5, 0, 0), (0.335, 6, 0.0035, 0), (0.325, 7, 0, 0)], 'spiracle')
    _under_gills(b, d, (0.2, 0.175, 0.15, 0.125, 0.1), 0.04, 0.075, lambda x: _spread(d, x, 0.055))
    # Rings along the wings, plain spots between them, smaller towards the edges.
    for x, z in ((0.13, 0.075), (0.045, 0.1), (0.12, 0.175), (0.035, 0.205), (0.075, 0.285), (-0.05, 0.055)):
        for s in (1, -1):
            _spot(b, d, x, s * z, 0.019, 'spot', 7, 0.0022)
            _spot(b, d, x, s * z, 0.0095, 'ring', 6, 0.0036)
    for x, z in ((0.19, 0.055), (0.085, 0.035), (0.0, 0.045), (0.08, 0.135), (-0.03, 0.12), (-0.09, 0.035), (0.165, 0.13), (0.15, 0.225), (0.075, 0.235),
                 (-0.015, 0.17), (0.0, 0.255), (0.03, 0.33), (0.075, 0.35), (0.005, 0.385), (-0.02, 0.32), (0.022, 0.42)):
        for s in (1, -1):
            _spot(b, d, x, s * z, 0.0105 if z < 0.3 else 0.008, 'spot', 5)
    for x, r in ((0.35, 1.2), (0.335, 2.4), (0.27, 1.1)):
        for s in (1, -1):
            patch(b, h, x, s * r, 0.005, 0.35, 'spot', 5, 0.002)
    foil(b, 'pelvic', (-0.115, 0.002, 0.018), (-0.72, -0.02, 0.69), (0, 1, 0), 0.055, 0.085, BROAD, 0.009, pair=True, back=(-0.6, 0, -0.35))
    upright(b, 'dorsal', -0.15, 0.012, 0.036, 0.034, SMALL, thickness=0.007)
    lp.tube(b, [(-0.12, 0.006, 0), (-0.19, 0.006, 0), (-0.29, 0.006, 0), (-0.42, 0.007, 0), (-0.57, 0.009, 0), (-0.74, 0.012, 0)],
            [0.017, 0.0115, 0.0085, 0.0062, 0.0042, 0.0016], 6, 'tail')
    for x in (-0.2, -0.218):
        lp.cone(b, (x, 0.013, 0), (x - 0.055, 0.024, 0), 0.0036, 4, 'spine')
    return b, painter({'back': '#273244', 'top': '#273244', 'under': '#ecece4', 'belly': '#ecece4', 'spot': '#eef0ea', 'ring': '#1a2231', 'eye': EYE,
                       'socket': '#54627a', 'spiracle': '#141a25', 'gill': '#a9aca8', 'spine': '#c9c6b4'}, pale=('pelvic',)), ray_stroke


def manta_ray():
    """Broad swept wings, two cephalic fins beside a wide open mouth, pale shoulders, a white belly
    with its own pattern of spots."""
    b = lp.Builder()

    def paint(face, i, j):
        # The pale shoulder chevrons sit just behind the head; the wings' rear edge is dusky below.
        cells = {(3, 1): (None, 'shoulder', 'inner'), (4, 1): 'shoulder', (5, 1): 'shoulder', (6, 1): ('shoulder', None, 'outer'),
                 (4, 2): (None, 'shoulder', 'inner'), (5, 2): ('shoulder', None, 'outer')}
        if face == 'top' and (i, j) in cells:
            return cells[i, j]
        if face == 'under' and (i >= 9 or (i >= 5 and j == 5)):
            return 'dusk'
        return None

    d = Disc(b, [(0.0, 0.214, -0.185, 0.05, 0.034, 0.0), (0.035, 0.216, -0.18, 0.049, 0.034, 0.0), (0.075, 0.214, -0.168, 0.046, 0.033, 0.0),
                 (0.115, 0.2, -0.152, 0.041, 0.029, 0.0), (0.165, 0.178, -0.135, 0.035, 0.024, 0.0), (0.225, 0.148, -0.12, 0.029, 0.019, 0.0),
                 (0.29, 0.106, -0.108, 0.022, 0.014, 0.0), (0.355, 0.055, -0.1, 0.016, 0.01, 0.0), (0.415, -0.002, -0.1, 0.011, 0.007, 0.0),
                 (0.46, -0.053, -0.11, 0.007, 0.004, 0.0), (0.489, -0.098, -0.126, 0.004, 0.003, 0.0), (0.5, -0.128, -0.138, 0.002, 0.002, 0.0)], paint=paint)
    # The mouth is terminal: a wide dark slot, with the pale lower jaw showing beneath it.
    lp.gem(b, (0.209, 0.0015, 0.0), (0.012, 0.0115, 0.084), 'mouth', 10, 4)
    for s in (1, -1):
        lp.gem(b, (0.183, 0.004, s * 0.13), (0.0125, 0.01, 0.0085), 'eye', 6, 4)
        # Each cephalic fin: a flat paddle rooted at the mouth's corner, curling in at its end.
        blade(b, [((0.196, 0.016, s * 0.118), (0.198, -0.02, s * 0.086)), ((0.24, 0.012, s * 0.12), (0.236, -0.027, s * 0.09)),
                  ((0.283, 0.004, s * 0.116), (0.274, -0.034, s * 0.084)), ((0.32, -0.006, s * 0.105), (0.308, -0.038, s * 0.074)),
                  ((0.345, -0.015, s * 0.09), (0.332, -0.038, s * 0.066)), ((0.355, -0.024, s * 0.078), (0.35, -0.033, s * 0.069))],
              (0, 0.62, -0.78 * s), 0.0095, 'lobe')
    _under_gills(b, d, (0.135, 0.11, 0.085, 0.06, 0.035), 0.032, 0.088, lambda x: _spread(d, x, 0.06))
    for x, z, r in ((0.0, 0.03, 0.011), (-0.03, -0.02, 0.014), (-0.055, 0.045, 0.009), (-0.015, -0.07, 0.01), (-0.075, -0.01, 0.01), (0.012, 0.085, 0.008),
                    (-0.06, -0.075, 0.008)):
        u = _spread(d, x, z)
        patch(b, d, -u, z, r / 0.36, r, 'blot', 6, 0.002)
    foil(b, 'pelvic', (-0.14, 0.0, 0.022), (-0.8, -0.02, 0.6), (0, 1, 0), 0.055, 0.075, BROAD, 0.01, pair=True, back=(-0.6, 0, -0.4))
    upright(b, 'dorsal', -0.165, 0.012, 0.036, 0.03, SMALL, thickness=0.008)
    lp.tube(b, [(-0.15, 0.003, 0), (-0.21, 0.003, 0), (-0.29, 0.004, 0), (-0.42, 0.006, 0)], [0.017, 0.0105, 0.007, 0.0018], 6, 'tail')
    return b, painter({'back': '#1d232b', 'top': '#1d232b', 'under': '#eef0ed', 'belly': '#eef0ed', 'shoulder': '#6d7a83', 'dusk': '#6b747b',
                       'mouth': '#0c0f13', 'eye': '#050709', 'gill': '#4e575e', 'blot': '#39424a', 'lobe': '#262d36'}, pale=('pelvic',)), ray_stroke


def bat_ray():
    """A heavy, blunt head standing proud of angular brown wings, bulging eyes and a long tail."""
    b = lp.Builder()
    d = Disc(b, [(0.0, 0.235, -0.155, 0.05, 0.019, 0.0), (0.04, 0.23, -0.152, 0.049, 0.019, 0.0), (0.08, 0.208, -0.144, 0.044, 0.018, 0.0),
                 (0.13, 0.192, -0.13, 0.037, 0.016, 0.0), (0.195, 0.168, -0.112, 0.03, 0.013, 0.0), (0.27, 0.128, -0.096, 0.023, 0.01, 0.0),
                 (0.345, 0.078, -0.082, 0.016, 0.008, 0.0), (0.415, 0.024, -0.072, 0.011, 0.005, 0.0), (0.465, -0.022, -0.068, 0.006, 0.004, 0.0),
                 (0.492, -0.05, -0.068, 0.004, 0.003, 0.0), (0.5, -0.062, -0.069, 0.002, 0.002, 0.0)])
    head = [(0.02, 0.036, 0.012, 0.05, 0.012, 100), (0.08, 0.047, 0.014, 0.066, 0.012, 100), (0.15, 0.062, 0.018, 0.074, 0.012, 100), (0.21, 0.07, 0.021, 0.072, 0.01, 100),
            (0.25, 0.061, 0.022, 0.063, 0.008, 100), (0.272, 0.038, 0.017, 0.046, 0.006, 100)]
    h = Hull(b, head, (0.272, 0.264, 0.249, 0.228, 0.203, 0.172, 0.135, 0.095, 0.055, 0.02), (0.28, 0.008), (-0.02, 0.02), rows=7, split=4, part='head')
    for s in (1, -1):
        # Eyes stand out from the sides of the head, each with a spiracle close behind.
        patch(b, h, 0.234, s * 2.75, 0.017, 0.78, 'brow', 8, 0.0085)
        patch(b, h, 0.236, s * 3.15, 0.0095, 0.42, 'eye', 6, 0.0105)
        patch(b, h, 0.196, s * 2.7, 0.011, 0.45, 'spiracle', 6, 0.0012)
    ribbon(b, h, [(0.25, 5.6, 0, 0), (0.256, 7, 0.003, 0), (0.25, 8.4, 0, 0)], 'mouth')
    _under_gills(b, d, (0.16, 0.135, 0.11, 0.085, 0.06), 0.035, 0.078, lambda x: _spread(d, x, 0.055))
    foil(b, 'pelvic', (-0.115, 0.002, 0.02), (-0.75, -0.02, 0.66), (0, 1, 0), 0.06, 0.082, BROAD, 0.009, pair=True, back=(-0.6, 0, -0.35))
    upright(b, 'dorsal', -0.155, 0.012, 0.04, 0.036, SMALL, thickness=0.008)
    lp.tube(b, [(-0.12, 0.006, 0), (-0.19, 0.006, 0), (-0.29, 0.006, 0), (-0.41, 0.008, 0), (-0.55, 0.009, 0), (-0.69, 0.01, 0)],
            [0.018, 0.012, 0.0088, 0.0064, 0.0042, 0.0018], 6, 'tail')
    lp.cone(b, (-0.21, 0.013, 0), (-0.27, 0.025, 0), 0.0042, 4, 'spine')
    return b, painter({'back': '#43382c', 'top': '#43382c', 'under': '#eae4d6', 'belly': '#eae4d6', 'brow': '#54483a', 'eye': '#0d0d0d',
                       'spiracle': '#1f1a14', 'mouth': '#8d8471', 'gill': '#a59c89', 'spine': '#c8b991'}, pale=('pelvic',)), ray_stroke
