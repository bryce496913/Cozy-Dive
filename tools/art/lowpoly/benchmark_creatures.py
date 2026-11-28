"""Low-poly style benchmarks authored in Blender: humpback whale, emperor penguin, harbour seal and
blacktip reef shark, after the official reference whale, penguin, seal and shark.

    python3 tools/art/lowpoly/benchmark_creatures.py      (Blender 5.1 Python module)

Each writes tools/art/lowpoly/sources/<name>.blend and replaces its shipping GLB in
public/assets/models/creatures/, keeping the runtime contract exactly: the named root, `Body` and
`Body_LOD1` (one shared mesh), `Stroke_Left` / `Stroke_Right`, head towards +X, +Y up, the
largest dimension equal to the species' target. Strokes follow the animal's propulsion: the whale's
flukes beat up and down, the shark's tail sweeps side to side, the penguin rows with its flippers,
the seal sculls with its paired hind flippers.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lowpoly as lp  # noqa: E402
from lowpoly import Section as S  # noqa: E402

ROOT = HERE.parents[2]
OUT = ROOT / 'public/assets/models/creatures'


def clamp01(v):
    return np.clip(v, 0.0, 1.0)


# ---------------------------------------------------------------- humpback whale


def humpback():
    b = lp.Builder()
    body = [
        S(0.46, 0.022, 0.03, 0.045, -0.005, 0.2),
        S(0.40, 0.045, 0.075, 0.085, -0.01, 0.25),
        S(0.30, 0.068, 0.105, 0.105, -0.01, 0.2),
        S(0.16, 0.085, 0.11, 0.11, 0.0, 0.1),
        S(0.00, 0.085, 0.095, 0.104, 0.0),
        S(-0.15, 0.072, 0.072, 0.082, 0.0),
        S(-0.28, 0.05, 0.042, 0.05, 0.0),
        S(-0.38, 0.038, 0.028, 0.024, 0.0),
        S(-0.44, 0.022, 0.016, 0.014, 0.0),
    ]
    lp.loft(b, body, 10, 'body', nose=(0.5, -0.01), tail=(-0.47, 0.0))
    # Long, narrow flippers with a scalloped leading edge, angled down and back.
    for side in (1, -1):
        pts = [(0.27, -0.055, 0.085), (0.22, -0.09, 0.15), (0.17, -0.11, 0.2), (0.12, -0.14, 0.26),
               (0.05, -0.17, 0.33), (0.0, -0.18, 0.35), (0.02, -0.16, 0.3), (0.07, -0.13, 0.22),
               (0.14, -0.09, 0.13), (0.19, -0.06, 0.085)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.012, 'flipper', root=1)
    # Broad flukes with a central notch and serrated trailing edge.
    for side in (1, -1):
        pts = [(-0.41, 0.0, 0.0), (-0.45, 0.0, 0.08), (-0.5, 0.0, 0.17), (-0.545, 0.0, 0.21),
               (-0.54, 0.0, 0.15), (-0.53, 0.0, 0.11), (-0.525, 0.0, 0.06), (-0.5, 0.0, 0.0)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.01, 'fluke', root=1)
    # The small dorsal hump.
    lp.fin(b, [(-0.14, 0.06, 0.0), (-0.19, 0.105, 0.0), (-0.22, 0.1, 0.0), (-0.24, 0.05, 0.0)],
           0.016, 'dorsal', root=1)
    top, belly, dark, pale = '#3b4a7a', '#a9bdcb', '#263259', '#d9e2e6'

    def colour(part, c, n):
        if part == 'flipper':
            return pale if n[1] < -0.2 else top
        if part == 'fluke':
            return pale if n[1] < 0 else dark
        if part == 'dorsal':
            return dark
        if 0.24 < c[0] < 0.33 and abs(c[2]) > 0.06 and -0.01 < c[1] < 0.03:
            return '#11152a'  # the eye
        if c[1] < -0.035 and c[0] > 0.0:
            # Ventral pleats: pale bands with darker grooves along the throat.
            return belly if int(abs(c[2]) * 60) % 2 == 0 else '#8ea3b4'
        if c[1] < -0.025:
            return belly
        if c[1] > 0.06 and 0.36 < c[0] < 0.47:
            return dark  # the knobbly rostrum
        return top

    def stroke(p, sign):
        rear = clamp01((-p[:, 0] + 0.08) / 0.62)
        out = p.copy()
        out[:, 1] += sign * 0.11 * rear * rear
        return out

    return b, colour, stroke


# ---------------------------------------------------------------- emperor penguin


def emperor():
    b = lp.Builder()
    body = [
        S(0.40, 0.036, 0.03, 0.034, 0.03),
        S(0.34, 0.055, 0.05, 0.052, 0.025),
        S(0.27, 0.058, 0.068, 0.058, 0.015),
        S(0.15, 0.075, 0.105, 0.095, 0.0),
        S(0.00, 0.08, 0.112, 0.105, 0.0),
        S(-0.15, 0.07, 0.095, 0.092, 0.0),
        S(-0.28, 0.05, 0.065, 0.064, 0.0),
        S(-0.38, 0.032, 0.035, 0.036, 0.0),
    ]
    lp.loft(b, body, 10, 'body', nose=(0.43, 0.03), tail=(-0.47, 0.005))
    # Long, slightly down-curved beak (black, orange lower mandible).
    lp.fin(b, [(0.405, 0.045, 0.0), (0.5, 0.035, 0.0), (0.505, 0.03, 0.0), (0.4, 0.018, 0.0)],
           0.012, 'beak', root=1, tip_thickness=0.4)
    # Flippers: stiff, narrow, raised and swept back (as in the reference swimmer).
    for side in (1, -1):
        pts = [(0.2, 0.02, 0.085), (0.12, 0.08, 0.2), (0.0, 0.14, 0.3), (-0.08, 0.16, 0.33),
               (-0.05, 0.13, 0.27), (0.05, 0.07, 0.17), (0.12, 0.0, 0.09)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.012, 'flipper', root=1)
    # Feet trailed behind, and the short tail.
    for side in (1, -1):
        pts = [(-0.36, -0.04, 0.03), (-0.47, -0.05, 0.05), (-0.5, -0.045, 0.03), (-0.37, -0.025, 0.02)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.01, 'foot', root=1, tip_thickness=0.4)
    lp.fin(b, [(-0.4, 0.01, 0.0), (-0.52, 0.0, 0.02), (-0.52, 0.0, -0.02)], 0.008, 'tail', root=1)
    black, white, yellow, orange = '#1b2229', '#e8e5dc', '#f0c14b', '#e39a3b'

    def colour(part, c, n):
        if part == 'beak':
            return orange if c[1] < 0.028 else black
        if part == 'flipper':
            return white if n[1] < -0.3 else black
        if part in ('foot', 'tail'):
            return black
        # The golden ear patch behind the head and the yellow wash on the upper breast.
        if 0.25 < c[0] < 0.36 and abs(c[2]) > 0.035 and -0.03 < c[1] < 0.04:
            return yellow
        if 0.27 < c[0] < 0.38 and abs(c[2]) > 0.03 and 0.03 < c[1] < 0.045:
            return '#0b0d10'  # the eye
        if c[1] < -0.02 or (c[0] < 0.27 and abs(c[2]) > 0.08 and c[1] < 0.01):
            return '#f3e6b8' if 0.12 < c[0] < 0.27 else white
        return black

    def stroke(p, sign):
        out = p.copy()
        wing = np.maximum(0, np.abs(p[:, 2]) - 0.11)
        out[:, 1] += sign * 0.5 * wing
        out[:, 0] -= sign * 0.15 * wing
        return out

    return b, colour, stroke


# ---------------------------------------------------------------- harbour seal


def harbour_seal():
    b = lp.Builder()
    body = [
        S(0.47, 0.028, 0.025, 0.03, -0.01, 0.2),
        S(0.42, 0.058, 0.045, 0.058, 0.005, 0.1),
        S(0.37, 0.06, 0.05, 0.062, 0.005),
        S(0.32, 0.055, 0.06, 0.062, -0.005),
        S(0.22, 0.09, 0.1, 0.11, 0.0),
        S(0.05, 0.1, 0.105, 0.12, 0.0),
        S(-0.12, 0.085, 0.085, 0.1, 0.0),
        S(-0.26, 0.055, 0.05, 0.065, 0.0),
        S(-0.36, 0.032, 0.028, 0.038, 0.0),
    ]
    lp.loft(b, body, 10, 'body', nose=(0.5, -0.012), tail=(-0.4, 0.0))
    # Short foreflippers tucked below the chest.
    for side in (1, -1):
        pts = [(0.25, -0.06, 0.09), (0.18, -0.11, 0.16), (0.12, -0.13, 0.2), (0.09, -0.12, 0.17),
               (0.14, -0.08, 0.1)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.014, 'flipper', root=1)
    # Paired hind flippers: two fans spread behind, sole to sole.
    for side in (1, -1):
        pts = [(-0.34, 0.0, 0.012), (-0.44, 0.0, 0.05), (-0.52, 0.0, 0.1), (-0.54, 0.0, 0.06),
               (-0.53, 0.0, 0.02), (-0.4, 0.0, 0.004)]
        # Tilted a little (soles apart), so they read as two flippers from the side too.
        pts = [(x, 0.06 * (z - 0.004) * side * 0 + (0.35 * (z - 0.004)), z) for x, _, z in pts]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.02, 'hind', root=1)
    top, belly, spot, dark = '#7a7063', '#c4b9a6', '#4f473f', '#2b2622'
    spots = np.random.default_rng(5).uniform([-0.25, 0.3, -1], [0.3, 1, 1], (14, 3))

    def colour(part, c, n):
        if part in ('flipper', 'hind'):
            return spot
        if 0.4 < c[0] < 0.45 and abs(c[2]) > 0.035 and c[1] > 0.0:
            return dark  # the large dark eye
        if c[0] > 0.47:
            return dark  # the nose
        if c[1] < -0.04:
            return belly
        # A few dark spots over the back and flanks.
        for s in spots:
            if abs(c[0] - s[0]) < 0.018 and np.sign(c[2]) == np.sign(s[2]) and abs(c[1] - 0.08 * s[1]) < 0.02:
                return spot
        return top

    def stroke(p, sign):
        # Sculling: the hind flippers and the rear body sweep side to side.
        rear = clamp01((-p[:, 0] - 0.1) / 0.45)
        out = p.copy()
        out[:, 2] += sign * 0.14 * rear * rear
        return out

    return b, colour, stroke


# ---------------------------------------------------------------- blacktip reef shark


def blacktip():
    b = lp.Builder()
    body = [
        S(0.45, 0.02, 0.016, 0.03, 0.0),
        S(0.38, 0.04, 0.036, 0.055, 0.0),
        S(0.27, 0.062, 0.055, 0.073, 0.0),
        S(0.12, 0.078, 0.064, 0.08, 0.0),
        S(-0.02, 0.074, 0.058, 0.074, 0.0),
        S(-0.16, 0.058, 0.044, 0.054, 0.0),
        S(-0.27, 0.04, 0.03, 0.034, 0.0),
        S(-0.35, 0.026, 0.02, 0.018, 0.005),
    ]
    lp.loft(b, body, 8, 'body', nose=(0.5, -0.004), tail=(-0.39, 0.008))
    lp.fin(b, [(0.13, 0.06, 0.0), (0.06, 0.13, 0.0), (0.0, 0.2, 0.0), (-0.025, 0.205, 0.0),
               (-0.03, 0.15, 0.0), (-0.05, 0.1, 0.0), (-0.07, 0.065, 0.0)], 0.016, 'dorsal', root=1)
    for side in (1, -1):
        pts = [(0.22, -0.035, 0.055), (0.15, -0.07, 0.15), (0.07, -0.11, 0.25), (0.035, -0.125, 0.29),
               (0.04, -0.11, 0.24), (0.07, -0.07, 0.15), (0.1, -0.045, 0.06)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.012, 'pectoral', root=1)
        pts = [(-0.1, -0.045, 0.03), (-0.15, -0.075, 0.06), (-0.17, -0.075, 0.05), (-0.16, -0.04, 0.025)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.008, 'pelvic', root=1)
    lp.fin(b, [(-0.2, 0.04, 0.0), (-0.24, 0.085, 0.0), (-0.26, 0.08, 0.0), (-0.27, 0.035, 0.0)],
           0.008, 'dorsal2', root=1)
    lp.fin(b, [(-0.22, -0.03, 0.0), (-0.26, -0.07, 0.0), (-0.28, -0.065, 0.0), (-0.28, -0.025, 0.0)],
           0.008, 'anal', root=1)
    # Heterocercal tail: the long upper lobe and the shorter lower lobe, each black-tipped.
    lp.fin(b, [(-0.33, 0.03, 0.0), (-0.42, 0.1, 0.0), (-0.5, 0.17, 0.0), (-0.53, 0.18, 0.0), (-0.5, 0.12, 0.0),
               (-0.46, 0.05, 0.0), (-0.47, 0.0, 0.0), (-0.5, -0.1, 0.0), (-0.47, -0.1, 0.0),
               (-0.41, -0.04, 0.0), (-0.34, -0.02, 0.0)], 0.012, 'caudal', root=1)
    top, belly, tip, band = '#6e7e86', '#e2e3d8', '#14191c', '#c9ccbf'

    def colour(part, c, n):
        if part == 'dorsal':
            return tip if c[1] > 0.165 else top
        if part == 'pectoral':
            return tip if abs(c[2]) > 0.235 else (belly if n[1] < -0.3 else top)
        if part == 'caudal':
            return tip if (c[1] > 0.13 or c[1] < -0.075) else top
        if part in ('pelvic', 'anal', 'dorsal2'):
            return tip if part != 'dorsal2' and (abs(c[1]) > 0.06) else top
        if 0.36 < c[0] < 0.41 and abs(c[2]) > 0.035 and 0.0 < c[1] < 0.025:
            return '#0a0d0f'  # the eye
        if 0.22 < c[0] < 0.31 and abs(c[2]) > 0.05 and -0.025 < c[1] < 0.03:
            # Five gill slits.
            return '#3b464b' if int((c[0] - 0.22) * 110) % 2 == 0 else top
        if c[1] < -0.022:
            return belly
        # The pale flank band reaching forward from the pelvic fins.
        if -0.2 < c[0] < 0.0 and -0.022 < c[1] < 0.0 and abs(c[2]) > 0.04:
            return band
        return top

    def stroke(p, sign):
        rear = clamp01((-p[:, 0] + 0.08) / 0.62)
        out = p.copy()
        out[:, 2] += sign * 0.11 * rear * rear
        return out

    return b, colour, stroke




# ====================================================================== pass B3


def _pinniped(body, head_c, top, belly, spot, *, spots=0, seed=1, eye=0.42, nose=0.49, fore=(0.25, -0.06, 0.09)):
    """A true seal: one heavy spindle body, small foreflippers, paired hind flippers sculling."""
    b = lp.Builder()
    lp.loft(b, body, 10, 'body', nose=(0.5, -0.012), tail=(-0.4, 0.0))
    fx, fy, fz = fore
    for side in (1, -1):
        pts = [(fx, fy, fz), (fx - 0.07, fy - 0.05, fz + 0.07), (fx - 0.13, fy - 0.07, fz + 0.11), (fx - 0.16, fy - 0.06, fz + 0.08),
               (fx - 0.11, fy - 0.02, fz + 0.01)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.016, 'flipper', root=1)
        hind = [(-0.34, 0.0, 0.012), (-0.44, 0.0, 0.05), (-0.52, 0.0, 0.1), (-0.54, 0.0, 0.06), (-0.53, 0.0, 0.02), (-0.4, 0.0, 0.004)]
        hind = [(x, 0.35 * (z - 0.004), z) for x, _, z in hind]
        lp.fin(b, hind if side > 0 else lp.mirror_z(hind), 0.02, 'hind', root=1)
    marks = np.random.default_rng(seed).uniform([-0.3, -0.6, -1], [0.3, 0.6, 1], (spots, 3))

    def colour(part, c, n):
        if part in ('flipper', 'hind'):
            return top
        if eye - 0.03 < c[0] < eye + 0.03 and abs(c[2]) > 0.03 and c[1] > -0.01:
            return '#101215'
        if c[0] > nose:
            return '#1d2024'
        if spots and c[1] > -0.06 and (c[0] * 61.0 + abs(c[2]) * 113.0 + c[1] * 37.0) % 1.0 < 0.28:
            return spot  # mottled flank blotches
        return belly if c[1] < -0.04 else top

    def stroke(p, sign):
        rear = clamp01((-p[:, 0] - 0.1) / 0.45)
        out = p.copy()
        out[:, 2] += sign * 0.14 * rear * rear
        return out

    return b, colour, stroke


def weddell():
    body = [S(0.47, 0.03, 0.026, 0.034, -0.01, 0.2), S(0.43, 0.05, 0.042, 0.05, 0.0, 0.1), S(0.38, 0.054, 0.05, 0.057, 0.0),
            S(0.32, 0.066, 0.072, 0.076, -0.005), S(0.18, 0.105, 0.11, 0.122, 0.0), S(0.0, 0.115, 0.115, 0.13, 0.0),
            S(-0.15, 0.1, 0.095, 0.115, 0.0), S(-0.28, 0.064, 0.058, 0.074, 0.0), S(-0.37, 0.034, 0.03, 0.04, 0.0)]
    # Dark slate above, paler below, silver-grey blotches along the flanks.
    return _pinniped(body, None, '#3d4753', '#8e98a3', '#c2cad2', spots=26, seed=11, eye=0.41)


def weddell_pup():
    # A pup's own proportions: a big rounded head on a short, plump body, soft grey-brown coat.
    body = [S(0.46, 0.04, 0.034, 0.045, -0.01, 0.2), S(0.4, 0.075, 0.06, 0.075, 0.0, 0.1), S(0.32, 0.082, 0.07, 0.085, 0.0),
            S(0.25, 0.08, 0.085, 0.09, -0.005), S(0.12, 0.115, 0.12, 0.13, 0.0), S(-0.02, 0.12, 0.12, 0.135, 0.0),
            S(-0.17, 0.1, 0.095, 0.11, 0.0), S(-0.3, 0.058, 0.052, 0.064, 0.0), S(-0.37, 0.032, 0.028, 0.036, 0.0)]
    return _pinniped(body, None, '#8f8478', '#b8afa3', '#a1978a', spots=0, eye=0.38, nose=0.455, fore=(0.2, -0.07, 0.1))


def adelie():
    b = lp.Builder()
    body = [S(0.36, 0.042, 0.034, 0.04, 0.03), S(0.3, 0.06, 0.056, 0.06, 0.022), S(0.22, 0.068, 0.08, 0.07, 0.012),
            S(0.1, 0.09, 0.12, 0.11, 0.0), S(-0.04, 0.095, 0.125, 0.118, 0.0), S(-0.18, 0.08, 0.1, 0.1, 0.0),
            S(-0.3, 0.05, 0.06, 0.06, 0.0), S(-0.38, 0.028, 0.03, 0.032, 0.0)]
    lp.loft(b, body, 10, 'body', nose=(0.39, 0.03), tail=(-0.45, 0.005))
    # A short, stubby beak.
    lp.fin(b, [(0.37, 0.042, 0.0), (0.45, 0.032, 0.0), (0.45, 0.026, 0.0), (0.37, 0.016, 0.0)], 0.014, 'beak', root=1, tip_thickness=0.5)
    for side in (1, -1):
        pts = [(0.16, 0.02, 0.1), (0.08, 0.0, 0.17), (-0.04, -0.03, 0.22), (-0.1, -0.04, 0.23), (-0.08, -0.02, 0.19),
               (0.02, 0.0, 0.14), (0.08, 0.0, 0.1)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.014, 'flipper', root=1)
        feet = [(-0.36, -0.05, 0.035), (-0.47, -0.06, 0.055), (-0.5, -0.055, 0.035), (-0.37, -0.03, 0.02)]
        lp.fin(b, feet if side > 0 else lp.mirror_z(feet), 0.012, 'foot', root=1, tip_thickness=0.4)
    lp.fin(b, [(-0.4, 0.01, 0.0), (-0.53, 0.0, 0.025), (-0.53, 0.0, -0.025)], 0.01, 'tail', root=1)
    black, white = '#16191d', '#ecebe6'

    def colour(part, c, n):
        if part == 'beak':
            return '#7a2a1c' if c[0] < 0.4 else black
        if part == 'flipper':
            return white if n[1] < -0.3 else black
        if part == 'foot':
            return '#e9a3a0'
        if part == 'tail':
            return black
        # The white eye-ring round a black eye: the Adélie's mark.
        if 0.27 < c[0] < 0.33 and abs(c[2]) > 0.04 and 0.02 < c[1] < 0.06:
            return '#0b0d10' if 0.29 < c[0] < 0.31 else white
        if c[0] < 0.24 and (c[1] < -0.02 or (abs(c[2]) > 0.09 and c[1] < 0.02)):
            return white
        return black

    def stroke(p, sign):
        out = p.copy()
        wing = np.maximum(0, np.abs(p[:, 2]) - 0.12)
        out[:, 1] += sign * 1.2 * wing
        out[:, 0] -= sign * 0.15 * wing
        return out

    return b, colour, stroke


def polar_bear():
    b = lp.Builder()
    body = [S(0.49, 0.018, 0.016, 0.022, 0.0, 0.2), S(0.44, 0.03, 0.026, 0.04, 0.005, 0.2), S(0.38, 0.05, 0.04, 0.055, 0.01),
            S(0.3, 0.055, 0.05, 0.06, 0.005), S(0.2, 0.075, 0.08, 0.085, 0.0), S(0.05, 0.095, 0.1, 0.11, 0.0),
            S(-0.12, 0.1, 0.105, 0.115, 0.0), S(-0.28, 0.08, 0.085, 0.095, 0.0), S(-0.38, 0.045, 0.045, 0.05, 0.0)]
    lp.loft(b, body, 10, 'body', nose=(0.52, -0.002), tail=(-0.43, 0.0))
    for z in (0.03, -0.03):
        lp.cone(b, (0.34, 0.05, z), (0.33, 0.075, z * 1.3), 0.014, 4, 'ear')
    # Four legs swept back (swimming), big paws: the front pair paddles, the hind pair trails.
    for zs in (1, -1):
        lp.tube(b, [(0.15, -0.04, zs * 0.06), (0.1, -0.12, zs * 0.08), (0.03, -0.16, zs * 0.085)], [0.038, 0.032, 0.03], 6, 'leg')
        lp.gem(b, (0.0, -0.17, zs * 0.088), (0.045, 0.02, 0.035), 'paw', 6, 2)
        lp.tube(b, [(-0.28, -0.04, zs * 0.06), (-0.36, -0.08, zs * 0.07), (-0.45, -0.09, zs * 0.07)], [0.038, 0.032, 0.03], 6, 'leg')
        lp.gem(b, (-0.49, -0.09, zs * 0.07), (0.045, 0.018, 0.035), 'paw', 6, 2)
    lp.cone(b, (-0.4, 0.02, 0.0), (-0.45, 0.025, 0.0), 0.02, 4, 'body')
    cream, shade, black = '#eeeadc', '#d8d1bb', '#141414'

    def colour(part, c, n):
        if part == 'paw':
            return shade if n[1] < 0 else cream
        if c[0] > 0.505:
            return black  # the nose
        if 0.38 < c[0] < 0.42 and abs(c[2]) > 0.03 and 0.02 < c[1] < 0.05:
            return black  # the eyes
        return shade if c[1] < -0.06 or part == 'ear' else cream

    def stroke(p, sign):
        # Paddling: the front legs reach and pull (fore and aft), the hind legs trail a little.
        out = p.copy()
        low = np.maximum(0, -0.05 - p[:, 1])
        front = p[:, 0] > -0.1
        out[:, 0] += np.where(front, sign * 1.1 * low, -sign * 0.4 * low)
        return out

    return b, colour, stroke


def _ray(sections, tail_len, *, sides=8):
    b = lp.Builder()
    lp.loft(b, sections, sides, 'body', nose=None, tail=None)
    x0 = sections[-1].x
    lp.tube(b, [(x0, 0.0, 0.0), (x0 - tail_len * 0.4, 0.004, 0.0), (x0 - tail_len, 0.01, 0.0)], [0.012, 0.007, 0.002], 5, 'tail')
    return b


def _ray_stroke(p, sign):
    # A travelling wave out along the wings: the tips rise and fall most, the trailing edge follows.
    out = p.copy()
    wing = np.maximum(0, np.abs(p[:, 2]) - 0.06)
    outboard = np.minimum(1, wing / 0.4)
    out[:, 1] += sign * 0.42 * wing * outboard
    out[:, 1] -= sign * 0.05 * outboard * (p[:, 0] < 0.0)
    return out


def eagle_ray():
    b = _ray([S(0.3, 0.025, 0.02, 0.04, 0.005, 0.3), S(0.24, 0.045, 0.025, 0.09, 0.0), S(0.14, 0.05, 0.022, 0.3, 0.0),
              S(0.06, 0.04, 0.016, 0.5, 0.0), S(-0.02, 0.036, 0.016, 0.3, 0.0), S(-0.1, 0.03, 0.015, 0.11, 0.0),
              S(-0.14, 0.016, 0.01, 0.03, 0.0)], 0.6)
    # The projecting, duck-billed snout.
    lp.loft(b, [S(0.36, 0.012, 0.01, 0.025, 0.0), S(0.31, 0.02, 0.016, 0.035, 0.0)], 6, 'snout', nose=(0.4, -0.002))
    lp.fin(b, [(-0.12, 0.02, 0.0), (-0.16, 0.05, 0.0), (-0.18, 0.02, 0.0)], 0.005, 'body', root=1)
    # Raised white spots scattered across the back and wings.
    for x, z in ((0.17, 0.08), (0.12, 0.17), (0.07, 0.27), (0.05, 0.12), (0.0, 0.2), (-0.03, 0.06), (-0.06, 0.13),
                 (0.1, 0.04), (0.03, 0.36), (0.18, 0.2)):
        for zs in (1, -1):
            lp.gem(b, (x, 0.032 * (1 - z / 0.5) + 0.006, zs * z), (0.019, 0.005, 0.019), 'spot', 5, 2)
    top, belly, spot = '#232b39', '#ecece4', '#f1f1ea'

    def colour(part, c, n):
        if part in ('tail',):
            return top
        if n[1] < -0.2:
            return belly
        if part == 'spot':
            return spot
        return top

    return b, colour, _ray_stroke


def manta_ray():
    b = _ray([S(0.22, 0.03, 0.03, 0.14, 0.0, 0.4), S(0.14, 0.055, 0.035, 0.32, 0.0), S(0.04, 0.05, 0.03, 0.5, 0.0),
              S(-0.06, 0.045, 0.028, 0.3, 0.0), S(-0.14, 0.035, 0.022, 0.12, 0.0), S(-0.2, 0.02, 0.014, 0.04, 0.0)], 0.22)
    # Cephalic lobes curling forward beside the wide terminal mouth.
    for side in (1, -1):
        pts = [(0.19, 0.0, 0.13), (0.3, -0.01, 0.12), (0.36, -0.03, 0.095), (0.34, -0.035, 0.075), (0.22, -0.01, 0.08)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.014, 'lobe', root=1, tip_thickness=0.5)
    black, white = '#161a20', '#eef0ed'

    def colour(part, c, n):
        if part == 'tail':
            return black
        if n[1] < -0.2:
            return '#2a2f36' if c[0] > 0.2 and abs(c[2]) < 0.1 else white
        # The pale shoulder patches of a reef manta.
        if 0.0 < c[0] < 0.14 and 0.14 < abs(c[2]) < 0.3:
            return '#b9c0c6'
        return black

    return b, colour, _ray_stroke


def bat_ray():
    b = _ray([S(0.28, 0.06, 0.03, 0.06, 0.02, 0.4), S(0.2, 0.07, 0.03, 0.12, 0.01, 0.3), S(0.1, 0.05, 0.02, 0.38, 0.0),
              S(0.0, 0.04, 0.018, 0.5, 0.0), S(-0.08, 0.035, 0.016, 0.26, 0.0), S(-0.14, 0.02, 0.012, 0.06, 0.0)], 0.55)
    for z in (0.04, -0.04):
        lp.gem(b, (0.24, 0.085, z), (0.016, 0.014, 0.014), 'eye', 5, 2)
    top, belly = '#3a3027', '#eae4d6'

    def colour(part, c, n):
        if part == 'eye':
            return '#101010'
        if part == 'tail':
            return top
        return belly if n[1] < -0.2 else top

    return b, colour, _ray_stroke


SPECIES = [
    # file, root node, target largest dimension (m), builder
    ('humpback-whale', 'Humpback_Root', 3.05, humpback),
    ('emperor-penguin', 'EmperorPenguin_Root', 1.28, emperor),
    ('harbour-seal', 'Seal_Root', 1.72, harbour_seal),
    ('reef-shark', 'Shark_Root', 2.9, blacktip),
    # Pass B3
    ('weddell-seal', 'WeddellSeal_Root', 2.8, weddell),
    ('weddell-seal-pup', 'WeddellSealPup_Root', 1.45, weddell_pup),
    ('adelie-penguin', 'AdeliePenguin_Root', 0.78, adelie),
    ('polar-bear', 'PolarBear_Root', 2.65, polar_bear),
    ('eagle-ray', 'Ray_Root', 4.35, eagle_ray),
    ('manta-ray', 'Manta_Root', 4.8, manta_ray),
    ('bat-ray', 'BatRay_Root', 3.7, bat_ray),
]


def build(only: list[str] | None = None) -> None:
    import bpy  # noqa: PLC0415

    for file, root_name, target, builder in SPECIES:
        if only and file not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        root = bpy.data.objects.new(root_name, None)
        bpy.context.collection.objects.link(root)
        b, colour, stroke = builder()
        mat = lp.material(f'{root_name.split("_")[0]}_LowPoly')
        body, game = lp.build_object('Body', b, colour, target, root, mat)
        pos = np.array(b.verts)
        k = target / float(np.max(pos.max(0) - pos.min(0)))
        lp.add_morph(body, 'Stroke_Left', stroke(pos, 1) * k)
        lp.add_morph(body, 'Stroke_Right', stroke(pos, -1) * k)
        # The distance level is the same designed mesh (it is already light): same silhouette.
        lod = bpy.data.objects.new('Body_LOD1', body.data)
        bpy.context.collection.objects.link(lod)
        lod.parent = root
        (HERE / 'sources').mkdir(exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / f'{file}.blend'), compress=True)
        lp.export(OUT / f'{file}.glb', [root_name])
        print(f'{file}: {len(b.verts)} vertices, {len(b.faces)} faces')


if __name__ == '__main__':
    build(sys.argv[1:] or None)
