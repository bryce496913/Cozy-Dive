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

import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lowpoly as lp  # noqa: E402
from lowpoly import Section as S  # noqa: E402
from sharks_rays import (  # noqa: E402
    bat_ray, blacktip, eagle_ray, great_hammerhead, great_white, leopard, manta_ray, nurse, scalloped_hammerhead, whale_shark, whitetip)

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
    """Creature remake (after the owner's references): a heavy, faceted bear: a deep chest and a
    high shoulder hump falling to broad hips, a long neck into a wedge head with a black-tipped
    muzzle and small rounded ears, and four thick pillar legs with big paws, mid-stride in the
    water (front pair reaching, hind pair trailing)."""
    b = lp.Builder()
    body = [S(0.5, 0.012, 0.012, 0.016, -0.005, 0.1), S(0.47, 0.026, 0.024, 0.026, -0.004, 0.2),
            S(0.42, 0.042, 0.036, 0.04, 0.0, 0.2), S(0.36, 0.055, 0.045, 0.052, 0.01, 0.2),
            S(0.3, 0.06, 0.055, 0.058, 0.01), S(0.22, 0.085, 0.08, 0.08, 0.0),
            S(0.12, 0.115, 0.1, 0.11, 0.0, 0.15), S(0.02, 0.122, 0.105, 0.115, -0.005, 0.15),
            S(-0.1, 0.112, 0.1, 0.112, -0.008, 0.15), S(-0.22, 0.105, 0.095, 0.11, -0.005, 0.15),
            S(-0.33, 0.085, 0.08, 0.09, 0.0), S(-0.41, 0.045, 0.045, 0.05, 0.0)]
    lp.loft(b, body, 10, 'body', nose=(0.52, -0.01), tail=(-0.44, 0.005))
    for z in (0.038, -0.038):
        lp.gem(b, (0.345, 0.062, z), (0.014, 0.016, 0.01), 'ear', 5, 2)
        lp.gem(b, (0.432, 0.03, z * 0.72), (0.007, 0.007, 0.006), 'eye', 4, 2)
    # Four thick pillar legs, mid-stride, each ending in a big paw.
    for zs in (1, -1):
        reach = 0.05 * zs
        lp.tube(b, [(0.15, -0.04, zs * 0.07), (0.15 + reach, -0.14, zs * 0.082), (0.17 + reach, -0.22, zs * 0.085)],
                [0.055, 0.045, 0.04], 7, 'leg')
        lp.gem(b, (0.2 + reach, -0.235, zs * 0.086), (0.06, 0.022, 0.045), 'paw', 6, 2)
        lp.tube(b, [(-0.27, -0.03, zs * 0.075), (-0.3 - reach, -0.13, zs * 0.085), (-0.33 - reach, -0.21, zs * 0.085)],
                [0.06, 0.048, 0.042], 7, 'leg')
        lp.gem(b, (-0.3 - reach, -0.225, zs * 0.086), (0.06, 0.022, 0.045), 'paw', 6, 2)
    lp.cone(b, (-0.42, 0.02, 0.0), (-0.47, 0.03, 0.0), 0.022, 4, 'body')
    cream, shade, warm, black = '#efe9d8', '#d6cdb4', '#e3dac2', '#151515'

    def colour(part, c, n):
        if part == 'eye':
            return black
        if c[0] > 0.495:
            return black  # the nose
        if part == 'paw':
            return shade if n[1] < 0.2 else cream
        if part == 'ear':
            return shade
        # Facets: lit planes cream, side planes warm, under planes shaded (the reference's
        # paper-sculpture look comes from the faces, not from texture).
        if n[1] < -0.3 or c[1] < -0.1:
            return shade
        return cream if n[1] > 0.35 else warm

    def stroke(p, sign):
        # Paddling: the front legs reach and pull (fore and aft), the hind legs trail a little.
        out = p.copy()
        low = np.maximum(0, -0.05 - p[:, 1])
        front = p[:, 0] > -0.1
        out[:, 0] += np.where(front, sign * 0.55 * low, -sign * 0.25 * low)
        return out

    return b, colour, stroke


def sea_otter():
    """Creature remake (after the owner's references): a faceted otter: a long brown body, a round
    head with a pale cream face, chin and chest, a black nose, small round ears and dark eyes,
    short legs with broad paws tucked back for swimming, and a thick tail tapering to a point."""
    b = lp.Builder()
    body = [S(0.47, 0.018, 0.014, 0.02, -0.004, 0.2), S(0.44, 0.034, 0.03, 0.036, 0.0, 0.2),
            S(0.39, 0.05, 0.045, 0.052, 0.005, 0.15), S(0.33, 0.055, 0.05, 0.056, 0.004),
            S(0.27, 0.05, 0.05, 0.052, 0.0), S(0.18, 0.062, 0.066, 0.064, -0.004),
            S(0.05, 0.07, 0.074, 0.07, -0.004), S(-0.08, 0.068, 0.072, 0.07, -0.002),
            S(-0.18, 0.055, 0.058, 0.058, 0.0), S(-0.26, 0.032, 0.034, 0.036, 0.004),
            S(-0.38, 0.018, 0.018, 0.02, 0.006)]
    lp.loft(b, body, 9, 'body', nose=(0.49, -0.006), tail=(-0.53, 0.008))
    lp.gem(b, (0.48, 0.0, 0.0), (0.014, 0.012, 0.014), 'nose', 5, 2)
    for z in (0.034, -0.034):
        lp.gem(b, (0.37, 0.052, z * 1.35), (0.01, 0.012, 0.008), 'ear', 5, 2)
        lp.gem(b, (0.43, 0.026, z * 0.95), (0.007, 0.008, 0.006), 'eye', 4, 2)
    # Short legs with broad paws, swept back while swimming.
    for zs in (1, -1):
        lp.tube(b, [(0.2, -0.04, zs * 0.045), (0.16, -0.075, zs * 0.06), (0.12, -0.09, zs * 0.064)], [0.02, 0.017, 0.015], 6, 'leg')
        lp.gem(b, (0.105, -0.095, zs * 0.066), (0.026, 0.008, 0.02), 'paw', 6, 2)
        lp.tube(b, [(-0.14, -0.04, zs * 0.045), (-0.2, -0.07, zs * 0.06), (-0.26, -0.078, zs * 0.064)], [0.022, 0.018, 0.016], 6, 'leg')
        lp.gem(b, (-0.29, -0.08, zs * 0.066), (0.032, 0.008, 0.024), 'paw', 6, 2)
    brown, dark, cream, black = '#6b5847', '#544537', '#d9cbb3', '#141414'

    def colour(part, c, n):
        if part in ('nose', 'eye'):
            return black
        if part in ('paw', 'leg'):
            return dark
        if part == 'ear':
            return brown
        # The pale face, chin, throat and chest; brown above and along the body and tail.
        face = c[0] > 0.3 and (c[1] < 0.02 or (c[0] > 0.42 and c[1] < 0.035))
        chest = 0.05 < c[0] <= 0.3 and n[1] < -0.2
        if face or chest:
            return cream
        return dark if n[1] < -0.4 else brown

    def stroke(p, sign):
        # Swimming: the rear body and tail undulate up and down.
        rear = np.clip((-p[:, 0] + 0.05) / 0.58, 0, 1)
        out = p.copy()
        out[:, 1] += sign * 0.13 * rear * rear
        return out

    return b, colour, stroke


def western_gull():
    """Creature remake (after the owner's reference): a slim white gull with long, straight,
    tapered wings ending in black primaries, a short fanned tail, a yellow bill and a dark eye.
    Normalised so the body is a unit length; the wingspan is its largest dimension."""
    b = lp.Builder()
    body = [S(0.42, 0.04, 0.035, 0.035, 0.0, 0.1), S(0.34, 0.075, 0.06, 0.07, 0.005), S(0.2, 0.095, 0.085, 0.095, 0.0),
            S(0.0, 0.1, 0.095, 0.105, 0.0), S(-0.2, 0.075, 0.07, 0.08, 0.005), S(-0.34, 0.035, 0.03, 0.04, 0.01)]
    lp.loft(b, body, 8, 'body', tail=(-0.38, 0.012))
    lp.loft(b, [S(0.42, 0.022, 0.016, 0.018, -0.004), S(0.52, 0.012, 0.01, 0.01, -0.012)], 6, 'bill', nose=(0.58, -0.022))
    for z in (0.034, -0.034):
        lp.gem(b, (0.37, 0.025, z), (0.012, 0.012, 0.008), 'eye', 4, 2)
    # A short fanned tail.
    lp.fin(b, [(-0.3, 0.02, 0.06), (-0.52, 0.02, 0.11), (-0.56, 0.02, 0.0), (-0.52, 0.02, -0.11), (-0.3, 0.02, -0.06)],
           0.012, 'tail', root=1)
    # Long straight wings: a broad inner arm, then a long tapered hand ending in black primaries.
    for zs in (1, -1):
        lp.fin(b, [(0.12, 0.03, zs * 0.06), (0.1, 0.06, zs * 0.55), (0.05, 0.05, zs * 1.0), (-0.04, 0.03, zs * 1.24),
                   (-0.12, 0.03, zs * 1.2), (-0.12, 0.05, zs * 0.95), (-0.14, 0.06, zs * 0.55), (-0.12, 0.03, zs * 0.06)],
               0.03, 'wing', root=1)
    white, shade, grey, black, yellow = '#f5f4f2', '#dcdbe0', '#c8c8ce', '#1e1e22', '#e9b93c'

    def colour(part, c, n):
        if part == 'bill':
            return yellow
        if part == 'eye':
            return black
        if part == 'wing':
            if abs(c[2]) > 0.98:
                return black
            return white if n[1] > 0 else shade
        if n[1] < -0.3:
            return shade
        return white if n[1] > -0.3 else grey

    def stroke(p, sign):
        # The wingbeat: the wings sweep up (left pose) or down (right pose), most at the tips.
        out = p.copy()
        span = np.maximum(0, np.abs(p[:, 2]) - 0.08)
        out[:, 1] += sign * 0.55 * span
        return out

    return b, colour, stroke


# ====================================================================== pass B5


def green_turtle():
    b = lp.Builder()
    # A domed, faceted carapace over a flat plastron.
    shell = [S(0.3, 0.02, 0.012, 0.08, 0.0, 0.3), S(0.22, 0.09, 0.03, 0.2, 0.0, 0.2), S(0.05, 0.13, 0.035, 0.26, 0.0, 0.2),
             S(-0.12, 0.11, 0.03, 0.23, 0.0, 0.2), S(-0.26, 0.05, 0.02, 0.13, 0.0, 0.3), S(-0.33, 0.012, 0.008, 0.04, 0.0)]
    lp.loft(b, shell, 10, 'shell', nose=None, tail=None)
    # A solid, rounded head on a short neck (no gaps or see-through parts).
    lp.loft(b, [S(0.27, 0.035, 0.03, 0.04, 0.0), S(0.34, 0.045, 0.04, 0.05, 0.0), S(0.42, 0.05, 0.042, 0.055, 0.005),
                S(0.48, 0.035, 0.03, 0.04, 0.0)], 8, 'head', nose=(0.51, -0.005))
    for side in (1, -1):
        fore = [(0.18, -0.01, 0.2), (0.14, -0.01, 0.3), (0.07, -0.015, 0.39), (0.02, -0.02, 0.41), (0.05, -0.015, 0.34),
                (0.08, -0.01, 0.26), (0.1, -0.01, 0.2)]
        lp.fin(b, fore if side > 0 else lp.mirror_z(fore), 0.022, 'flipper', root=1)
        hind = [(-0.22, -0.01, 0.12), (-0.3, -0.012, 0.2), (-0.36, -0.014, 0.22), (-0.34, -0.012, 0.14), (-0.28, -0.01, 0.1)]
        lp.fin(b, hind if side > 0 else lp.mirror_z(hind), 0.016, 'flipper', root=1)
    lp.cone(b, (-0.32, 0.0, 0.0), (-0.38, -0.005, 0.0), 0.012, 4, 'head')
    plate, rim, skin, belly = '#5d4a2c', '#806441', '#6f7a4a', '#d9c996'

    def colour(part, c, n):
        if part == 'shell':
            if n[1] < -0.3:
                return belly
            # Alternating scute tones across the carapace.
            return plate if (int((c[0] + 1) * 9) + int((c[2] + 1) * 7)) % 2 == 0 else rim
        if part == 'head' and 0.42 < c[0] < 0.47 and abs(c[2]) > 0.03 and c[1] > 0.0:
            return '#111111'
        if part == 'flipper':
            return '#e3dab4' if n[1] < -0.3 else skin
        if part == 'head':
            return '#c9bd8a' if c[1] < -0.02 else '#5e6a3c'  # pale jaw, olive crown
        return belly if n[1] < -0.4 else skin

    def stroke(p, sign):
        out = p.copy()
        wing = np.maximum(0, np.abs(p[:, 2]) - 0.2)
        out[:, 1] += sign * 0.5 * wing
        return out

    return b, colour, stroke


def ocean_sunfish():
    b = lp.Builder()
    # A tall, flattened disc that ends abruptly in the clavus, with long dorsal and anal fins.
    body = [S(0.3, 0.06, 0.06, 0.035, 0.0, 0.3), S(0.22, 0.2, 0.2, 0.07, 0.0), S(0.05, 0.27, 0.27, 0.085, 0.0),
            S(-0.12, 0.24, 0.24, 0.07, 0.0), S(-0.2, 0.18, 0.18, 0.05, 0.0)]
    lp.loft(b, body, 14, 'body', nose=(0.33, -0.01))
    lp.fin(b, [(-0.2, -0.17, 0.0), (-0.27, -0.12, 0.0), (-0.29, 0.0, 0.0), (-0.27, 0.12, 0.0), (-0.2, 0.17, 0.0)], 0.03,
           'clavus', root=1)
    lp.fin(b, [(-0.03, 0.24, 0.0), (-0.1, 0.48, 0.0), (-0.16, 0.5, 0.0), (-0.17, 0.2, 0.0)], 0.035, 'fin', root=1)
    lp.fin(b, [(-0.03, -0.24, 0.0), (-0.1, -0.48, 0.0), (-0.16, -0.5, 0.0), (-0.17, -0.2, 0.0)], 0.035, 'fin', root=1)
    for side in (1, -1):
        pts = [(0.12, 0.0, 0.07), (0.07, 0.04, 0.1), (0.04, 0.02, 0.1), (0.06, -0.02, 0.07)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.01, 'pectoral', root=1)
    grey, pale, dark = '#8a949a', '#d3d7d3', '#5b6469'

    def colour(part, c, n):
        if part in ('fin', 'clavus'):
            return dark
        if part == 'pectoral':
            return dark
        if 0.2 < c[0] < 0.26 and abs(c[2]) > 0.04 and 0.02 < c[1] < 0.07:
            return '#0c0e10'  # the round eye
        if c[0] > 0.31:
            return '#4b5154'  # the small mouth
        return pale if c[1] < -0.08 else grey

    def stroke(p, sign):
        # The dorsal and anal fins scull together from side to side.
        out = p.copy()
        fin = clamp01((np.abs(p[:, 1]) - 0.22) / 0.26)
        out[:, 2] += sign * 0.3 * fin
        return out

    return b, colour, stroke


def sea_lion():
    b = lp.Builder()
    # A sleek body with a distinct neck and pointed muzzle, external ears and big foreflippers.
    body = [S(0.5, 0.015, 0.012, 0.016, -0.005, 0.2), S(0.45, 0.032, 0.026, 0.035, 0.0), S(0.39, 0.048, 0.04, 0.05, 0.01),
            S(0.32, 0.045, 0.04, 0.045, 0.0), S(0.22, 0.075, 0.07, 0.075, -0.01), S(0.06, 0.1, 0.095, 0.1, 0.0),
            S(-0.1, 0.085, 0.08, 0.085, 0.0), S(-0.24, 0.055, 0.05, 0.055, 0.0), S(-0.33, 0.03, 0.025, 0.03, 0.0)]
    lp.loft(b, body, 10, 'body', nose=(0.53, -0.006), tail=(-0.37, 0.0))
    for z in (0.035, -0.035):
        lp.cone(b, (0.37, 0.035, z), (0.35, 0.05, z * 1.2), 0.008, 4, 'ear')
    for side in (1, -1):
        fore = [(0.2, -0.06, 0.06), (0.13, -0.09, 0.16), (0.04, -0.12, 0.27), (0.0, -0.12, 0.29), (0.04, -0.1, 0.2),
                (0.1, -0.07, 0.1), (0.12, -0.06, 0.06)]
        lp.fin(b, fore if side > 0 else lp.mirror_z(fore), 0.018, 'flipper', root=1)
        hind = [(-0.3, -0.01, 0.02), (-0.4, -0.02, 0.06), (-0.46, -0.025, 0.1), (-0.47, -0.02, 0.06), (-0.4, -0.01, 0.015)]
        lp.fin(b, hind if side > 0 else lp.mirror_z(hind), 0.016, 'hind', root=1)
    brown, belly, dark = '#5c4532', '#8b6d4e', '#2f241b'

    def colour(part, c, n):
        if part in ('flipper', 'hind', 'ear'):
            return dark
        if 0.39 < c[0] < 0.43 and abs(c[2]) > 0.03 and c[1] > 0.005:
            return '#0b0b0b'
        if c[0] > 0.5:
            return '#151515'
        return belly if c[1] < -0.04 else brown

    def stroke(p, sign):
        # Sea lions fly with their foreflippers: they sweep down and back.
        out = p.copy()
        wing = np.maximum(0, np.abs(p[:, 2]) - 0.08) * (p[:, 0] > -0.05)
        out[:, 1] += sign * 0.7 * wing
        out[:, 0] -= sign * 0.2 * wing
        return out

    return b, colour, stroke


def leopard_seal():
    # A long, serpentine body and a huge reptilian head; silver-grey, dark-spotted throat and flanks.
    body = [S(0.49, 0.022, 0.02, 0.03, -0.01, 0.2), S(0.43, 0.045, 0.04, 0.055, 0.0), S(0.35, 0.055, 0.05, 0.068, 0.0),
            S(0.27, 0.05, 0.05, 0.058, 0.0), S(0.15, 0.08, 0.082, 0.09, 0.0), S(0.0, 0.09, 0.09, 0.1, 0.0),
            S(-0.15, 0.078, 0.075, 0.088, 0.0), S(-0.28, 0.05, 0.045, 0.058, 0.0), S(-0.37, 0.028, 0.025, 0.032, 0.0)]
    return _pinniped(body, None, '#59616a', '#b7bcbf', '#2d3238', spots=30, seed=7, eye=0.41, nose=0.485, fore=(0.17, -0.06, 0.08))


def killer_whale():
    b = lp.Builder()
    body = [S(0.47, 0.03, 0.03, 0.035, -0.005, 0.3), S(0.4, 0.06, 0.06, 0.065, 0.0), S(0.28, 0.09, 0.09, 0.095, 0.0),
            S(0.1, 0.11, 0.105, 0.11, 0.0), S(-0.08, 0.1, 0.095, 0.1, 0.0), S(-0.22, 0.07, 0.065, 0.068, 0.0),
            S(-0.33, 0.04, 0.035, 0.035, 0.0), S(-0.4, 0.02, 0.018, 0.018, 0.0)]
    lp.loft(b, body, 10, 'body', nose=(0.5, -0.01), tail=(-0.43, 0.0))
    # The tall, upright dorsal fin.
    lp.fin(b, [(0.08, 0.1, 0.0), (0.04, 0.2, 0.0), (0.0, 0.3, 0.0), (-0.02, 0.31, 0.0), (-0.03, 0.2, 0.0), (-0.07, 0.09, 0.0)],
           0.02, 'dorsal', root=1)
    for side in (1, -1):
        pts = [(0.26, -0.07, 0.08), (0.2, -0.12, 0.15), (0.13, -0.15, 0.2), (0.09, -0.14, 0.19), (0.12, -0.1, 0.12),
               (0.18, -0.07, 0.08)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.018, 'flipper', root=1)
        fluke = [(-0.4, 0.0, 0.01), (-0.46, 0.0, 0.08), (-0.52, 0.0, 0.16), (-0.55, 0.0, 0.15), (-0.52, 0.0, 0.07),
                 (-0.5, 0.0, 0.005)]
        lp.fin(b, fluke if side > 0 else lp.mirror_z(fluke), 0.016, 'fluke', root=1)
    black, white, grey = '#121417', '#f2f1ec', '#a8adb2'

    def colour(part, c, n):
        if part in ('dorsal', 'flipper'):
            return black
        if part == 'fluke':
            return white if n[1] < -0.3 else black
        # The white eye patch above and behind the eye.
        if 0.3 < c[0] < 0.38 and 0.0 < c[1] < 0.05 and abs(c[2]) > 0.05:
            return white
        # The grey saddle patch behind the dorsal fin.
        if -0.14 < c[0] < 0.02 and c[1] > 0.045 and part == 'body':
            return grey
        # White chin and belly, and the white flank sweep towards the tail.
        if c[1] < -0.045 and c[0] > -0.15:
            return white
        if -0.3 < c[0] < -0.08 and -0.04 < c[1] < 0.03 and abs(c[2]) > 0.05:
            return white
        return black

    def stroke(p, sign):
        rear = clamp01((-p[:, 0] + 0.08) / 0.62)
        out = p.copy()
        out[:, 1] += sign * 0.11 * rear * rear
        return out

    return b, colour, stroke


def pufferfish():
    """A guineafowl-style puffer: round body, beak, big eyes, small fins, spines lying flat. Its
    extra `Puff` morph swells the body round and stands every spine out."""
    b = lp.Builder()
    body = [S(0.33, 0.03, 0.03, 0.035, -0.01), S(0.29, 0.08, 0.07, 0.085, 0.0), S(0.2, 0.13, 0.12, 0.13, 0.0),
            S(0.08, 0.15, 0.14, 0.145, 0.0), S(-0.05, 0.14, 0.13, 0.13, 0.0), S(-0.17, 0.1, 0.09, 0.09, 0.0),
            S(-0.26, 0.055, 0.05, 0.045, 0.0), S(-0.31, 0.035, 0.03, 0.025, 0.0)]
    lp.loft(b, body, 10, 'body', nose=(0.35, -0.01), tail=(-0.32, 0.0))
    # The beak: two small pale plates at the snout.
    lp.gem(b, (0.34, -0.012, 0.0), (0.022, 0.016, 0.026), 'beak', sides=5, rings=2)
    for side in (1, -1):
        lp.gem(b, (0.21, 0.055, side * 0.1), (0.032, 0.032, 0.022), 'eyering', sides=6, rings=2)
        lp.gem(b, (0.222, 0.058, side * 0.118), (0.018, 0.018, 0.01), 'eye', sides=5, rings=2)
        pec = [(0.12, 0.0, side * 0.13), (0.09, 0.05, side * 0.2), (0.06, 0.03, side * 0.22),
               (0.05, -0.04, side * 0.2), (0.09, -0.03, side * 0.13)]
        lp.fin(b, pec, 0.008, 'fin', root=1)
    # Dorsal and anal fins set far back, and a rounded tail.
    lp.fin(b, [(-0.12, 0.09, 0), (-0.15, 0.17, 0), (-0.2, 0.17, 0), (-0.22, 0.07, 0)], 0.008, 'fin', root=1)
    lp.fin(b, [(-0.12, -0.08, 0), (-0.15, -0.16, 0), (-0.2, -0.16, 0), (-0.22, -0.06, 0)], 0.008, 'fin', root=1)
    lp.fin(b, [(-0.3, 0.02, 0), (-0.38, 0.09, 0), (-0.44, 0.07, 0), (-0.46, 0.0, 0), (-0.44, -0.07, 0),
               (-0.38, -0.09, 0), (-0.3, -0.02, 0)], 0.008, 'tail', root=1)
    # Spines: short cones lying back along the body (tips recorded for the Puff morph).
    tips = []
    for x in (0.18, 0.1, 0.02, -0.06, -0.14):
        r = 0.135 if abs(x - 0.06) < 0.1 else 0.115
        for k in range(10):
            a = (k + 0.5 * (int(x * 50) % 2)) / 10 * 2 * math.pi
            if abs(math.sin(a)) < 0.25 and x > 0.12:
                continue
            base = np.array([x, math.sin(a) * r * 0.95, math.cos(a) * r])
            out = base - np.array([x, 0, 0])
            out /= np.linalg.norm(out)
            tip = base + out * 0.008 + np.array([-0.03, 0, 0])
            lp.cone(b, base, tip, 0.011, 3, 'spine')
            tips.append((len(b.verts) - 1, out))
    spot, back, belly, beak, ring, eye, fin = '#3a3226', '#b99a52', '#efe6cf', '#e9dcc0', '#7fae84', '#121417', '#c8ae6a'

    def colour(part, c, n):
        if part == 'beak':
            return beak
        if part == 'eye':
            return eye
        if part == 'eyering':
            return ring
        if part in ('fin', 'tail'):
            return fin
        if part == 'spine':
            return spot if c[1] > -0.02 else belly
        if c[1] < -0.05:
            return belly
        # Dark spots scattered over the back, by facet.
        if (int((c[0] + 1) * 37) + int((c[2] + 1) * 29) + int((c[1] + 1) * 23)) % 5 == 0:
            return spot
        return back

    def stroke(p, sign):
        rear = clamp01((-p[:, 0] - 0.12) / 0.34)
        out = p.copy()
        out[:, 2] += sign * 0.09 * rear * rear
        return out

    def puff(p):
        centre = np.array([0.03, 0.0, 0.0])
        out = centre + (p - centre) * np.array([0.95, 1.75, 1.75])
        for i, d in tips:
            out[i] += d * 0.1 + np.array([0.035, 0, 0])
        return out

    return b, colour, stroke, puff


def bottlenose_dolphin():
    b = lp.Builder()
    # Beak, the rounded melon above it, a deep chest and a long taper to the tail stock.
    body = [S(0.5, 0.012, 0.012, 0.014, -0.02), S(0.45, 0.02, 0.018, 0.022, -0.02),
            S(0.41, 0.045, 0.03, 0.04, 0.0), S(0.34, 0.075, 0.06, 0.065, 0.0),
            S(0.22, 0.095, 0.085, 0.085, 0.0), S(0.06, 0.1, 0.09, 0.085, 0.0),
            S(-0.1, 0.08, 0.07, 0.065, 0.0), S(-0.24, 0.05, 0.045, 0.038, 0.0),
            S(-0.35, 0.03, 0.026, 0.02, 0.0), S(-0.41, 0.018, 0.015, 0.012, 0.0)]
    lp.loft(b, body, 8, 'body', nose=(0.52, -0.02), tail=(-0.44, 0.0))
    # The swept, falcate dorsal fin.
    lp.fin(b, [(0.06, 0.09, 0.0), (0.0, 0.15, 0.0), (-0.07, 0.21, 0.0), (-0.1, 0.205, 0.0),
               (-0.08, 0.14, 0.0), (-0.1, 0.075, 0.0)], 0.016, 'dorsal', root=1)
    for side in (1, -1):
        pec = [(0.22, -0.06, 0.07), (0.16, -0.1, 0.13), (0.09, -0.13, 0.17), (0.07, -0.12, 0.15),
               (0.12, -0.08, 0.1), (0.17, -0.06, 0.07)]
        lp.fin(b, pec if side > 0 else lp.mirror_z(pec), 0.014, 'flipper', root=1)
        fluke = [(-0.4, 0.0, 0.01), (-0.45, 0.0, 0.07), (-0.52, 0.0, 0.15), (-0.55, 0.0, 0.14),
                 (-0.51, 0.0, 0.06), (-0.49, 0.0, 0.005)]
        lp.fin(b, fluke if side > 0 else lp.mirror_z(fluke), 0.014, 'fluke', root=1)
    cap, flank, belly, eye = '#b9c3cb', '#dfe4e8', '#f4f3ef', '#1a1d21'

    def colour(part, c, n):
        if part in ('dorsal', 'fluke'):
            return cap
        if part == 'flipper':
            return flank
        if 0.33 < c[0] < 0.37 and -0.01 < c[1] < 0.03 and abs(c[2]) > 0.045:
            return eye
        if c[1] < -0.04 or n[1] < -0.55:
            return belly
        if c[1] > 0.05 or n[1] > 0.6:
            return cap
        return flank

    def stroke(p, sign):
        rear = clamp01((-p[:, 0] + 0.05) / 0.6)
        out = p.copy()
        out[:, 1] += sign * 0.12 * rear * rear
        return out

    return b, colour, stroke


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
    # Creature remake
    ('western-gull', 'Gull_Root', 1.48, western_gull),
    ('sea-otter', 'Otter_Root', 1.3, sea_otter),
    ('eagle-ray', 'Ray_Root', 4.35, eagle_ray),
    ('manta-ray', 'Manta_Root', 4.8, manta_ray),
    ('bat-ray', 'BatRay_Root', 3.7, bat_ray),
    # Pass B4
    ('great-white-shark', 'GreatWhite_Root', 3.05, great_white),
    ('whitetip-shark', 'Whitetip_Root', 2.9, whitetip),
    ('leopard-shark', 'LeopardShark_Root', 1.65, leopard),
    ('nurse-shark', 'NurseShark_Root', 2.65, nurse),
    ('hammerhead', 'Hammerhead_Root', 3.05, great_hammerhead),
    ('scalloped-hammerhead', 'ScallopedHammerhead_Root', 3.05, scalloped_hammerhead),
    ('whale-shark', 'WhaleShark_Root', 3.05, whale_shark),
    # Pass B5
    ('sea-turtle', 'Turtle_Root', 2.15, green_turtle),
    ('ocean-sunfish', 'Sunfish_Root', 1.85, ocean_sunfish),
    ('sea-lion', 'SeaLion_Root', 2.25, sea_lion),
    ('leopard-seal', 'LeopardSeal_Root', 3.1, leopard_seal),
    ('killer-whale', 'Orca_Root', 3.05, killer_whale),
    # The outer reef's pufferfish (its extra Puff morph inflates it)
    ('pufferfish', 'Puffer_Root', 0.45, pufferfish),
    # Wreck dolphin pod
    ('bottlenose-dolphin', 'Dolphin_Root', 2.5, bottlenose_dolphin),
]


def build(only: list[str] | None = None) -> None:
    import bpy  # noqa: PLC0415

    for file, root_name, target, builder in SPECIES:
        if only and file not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        root = bpy.data.objects.new(root_name, None)
        bpy.context.collection.objects.link(root)
        built = builder()
        b, colour, stroke = built[:3]
        mat = lp.material(f'{root_name.split("_")[0]}_LowPoly')
        body, game = lp.build_object('Body', b, colour, target, root, mat)
        pos = np.array(b.verts)
        k = target / float(np.max(pos.max(0) - pos.min(0)))
        lp.add_morph(body, 'Stroke_Left', stroke(pos, 1) * k)
        lp.add_morph(body, 'Stroke_Right', stroke(pos, -1) * k)
        if len(built) > 3:
            lp.add_morph(body, 'Puff', built[3](pos) * k)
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
