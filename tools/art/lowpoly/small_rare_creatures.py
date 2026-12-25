"""Low-poly pass B2: the small and rare creatures authored in Blender in the official faceted style.

    python3 tools/art/lowpoly/small_rare_creatures.py      (Blender 5.1 Python module)

Two outputs, each keeping its existing runtime contract:

* The rare libraries (`rare-minis.glb`: Pikachu nudibranch, leaf sheep, candy crab;
  `reef-minis.glb`: harlequin shrimp, ornate ghost pipefish, hairy frogfish, mimic octopus). Same
  roots, node names, sizes, head towards +Z, foot on y = 0, `Stroke_Left` / `Stroke_Right` and
  the mimic octopus's `Mimic_Flatfish` / `Mimic_Lionfish`. The wild animal, the album card and
  the aquarium miniature all read these nodes.
* The small shapes that the cave, kelp and ice systems build synchronously (crab, krill, sea
  butterfly, giant isopod, spiny lobster, Spanish shawl). They are exported as one generated data
  module (`src/creatures/lowPoly/blender/smallMeshes.ts`): unindexed flat-shaded triangles with
  per-face colours, the same contract as the code they replace.

Sources: tools/art/lowpoly/sources/{rare-minis,reef-minis,small-creatures}.blend.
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
from anatomy import Hull, limb, patch, ribbon  # noqa: E402
from lowpoly import Section as S  # noqa: E402
from mini_parts import leaf, rayfan, shrink  # noqa: E402

ROOT = HERE.parents[2]
MODELS = ROOT / 'public/assets/models/creatures'


def side(pose: str) -> float:
    return {'left': 1.0, 'right': -1.0}.get(pose, 0.0)


def sway(b: lp.Builder, pose: str, amount: float, length: float, axis: int = 2) -> None:
    """A lateral (axis 2) or vertical (axis 1) bend of the rear body, for the stroke poses."""
    s = side(pose)
    if not s:
        return
    for p in b.verts:
        rear = max(0.0, min(1.0, (-p[0] + 0.15 * length) / (0.65 * length)))
        p[axis] += s * amount * rear * rear


# ====================================================================== rare libraries
# Authored head towards +X (body along x), then turned to +Z.


def pikachu(pose: str):
    """Thecacera: a plump yellow slug with sheathed black feelers, two long black-and-blue horns
    over its back, and a frilled gill between them. Authored in decimetres."""
    b = lp.Builder()
    keys = [(0.72, 0.075, 0.075, 0.125, 0.1, 104), (0.6, 0.13, 0.1, 0.175, 0.115, 106), (0.42, 0.155, 0.115, 0.2, 0.125, 106),
            (0.18, 0.18, 0.125, 0.22, 0.135, 106), (-0.08, 0.185, 0.125, 0.215, 0.135, 106), (-0.3, 0.14, 0.1, 0.165, 0.11, 106),
            (-0.52, 0.08, 0.065, 0.095, 0.075, 106), (-0.7, 0.04, 0.035, 0.045, 0.05, 106)]
    h = Hull(b, keys, (0.72, 0.6, 0.42, 0.2, -0.02, -0.2, -0.38, -0.55, -0.7), (0.79, 0.09), (-0.86, 0.055), rows=6, split=4)
    for z in (1, -1):
        # The front of the head spreads into two soft lobes.
        lp.tube(b, [(0.66, 0.09, z * 0.07), (0.78, 0.075, z * 0.13), (0.88, 0.055, z * 0.2)], [0.05, 0.036, 0.012], 5, 'body')
        # Feelers: a yellow sheath, then a ridged black club.
        lp.tube(b, [(0.5, 0.2, z * 0.085), (0.515, 0.33, z * 0.1)], [0.058, 0.066], 7, 'sheath')
        lp.tube(b, [(0.515, 0.31, z * 0.1), (0.52, 0.38, z * 0.106), (0.525, 0.43, z * 0.11), (0.53, 0.5, z * 0.117), (0.535, 0.59, z * 0.125), (0.54, 0.65, z * 0.13)],
                [0.04, 0.05, 0.036, 0.044, 0.028, 0.008], 6, 'black')
        lp.gem(b, (0.655, 0.18, z * 0.075), (0.017, 0.017, 0.012), 'black', 5, 2)
        # The long horns lean back and out: yellow, then black, tipped in blue-white.
        path = [(-0.2, 0.22, z * 0.11), (-0.27, 0.37, z * 0.15), (-0.35, 0.49, z * 0.18), (-0.43, 0.56, z * 0.2), (-0.5, 0.6, z * 0.21)]
        lp.tube(b, path[:3], [0.055, 0.046, 0.04], 6, 'body')
        lp.tube(b, path[2:4], [0.041, 0.034], 6, 'black')
        lp.tube(b, path[3:], [0.035, 0.008], 6, 'blue')
        for x, row in ((0.3, 1.4), (0.02, 1.9)):
            patch(b, h, x, z * row, 0.035, 0.34, 'black', 5, 0.012, turn=0.4, sink=0.006)
    # The gill: three frilled plumes in front of the horns.
    for a, lean in ((0.0, 1.0), (2.2, 0.8), (-2.2, 0.8)):
        d = np.array([math.cos(a) * 0.09 - 0.05, 0.0, math.sin(a) * 0.13]) * lean
        base = np.array([-0.12, 0.29, 0.0]) + d * 0.2
        rayfan(b, 'gill', (base + (0.02, 0, 0.02), base - (0.02, 0, 0.02)),
               [base + d * 0.7 + (0.05, 0.12, 0.05), base + d + (0.0, 0.2, 0.0), base + d * 0.7 + (-0.05, 0.12, -0.05)], (0, 0.6, 1), 0.012, 0.6)
    ribbon(b, h, [(-0.32, 0.0, 0, 0), (-0.45, 0.0, 0, 0.7), (-0.6, 0.0, 0, 0.9), (-0.69, 0.0, 0, 0)], 'black', lift=0.01, sink=0.005)
    shrink(b, 0.1)
    sway(b, pose, 0.008, 0.16)
    lp.rotate_x_to_z(b)

    def colour(part, c, n):
        if part.startswith('gill'):
            return '#16130f' if part.split(':')[1] == '1' else '#f7dc6a'
        return {'black': '#16130f', 'blue': '#a9c9f0', 'sheath': '#f7d44e', 'body:belly': '#d9951a'}.get(part, '#f2c21c')

    return b, colour


def leaf_sheep(pose: str):
    b = lp.Builder()
    body = [S(0.036, 0.006, 0.005, 0.007, 0.006), S(0.02, 0.008, 0.006, 0.01, 0.007),
            S(-0.005, 0.008, 0.006, 0.01, 0.007), S(-0.03, 0.005, 0.004, 0.006, 0.005)]
    lp.loft(b, body, 8, 'body', nose=(0.046, 0.007), tail=(-0.046, 0.003))
    lp.gem(b, (0.038, 0.01, 0.0), (0.009, 0.007, 0.009), 'face', 6, 3)
    for z in (0.0028, -0.0028):
        lp.gem(b, (0.044, 0.016, z), (0.0016, 0.0016, 0.0016), 'eye', 4, 2)
        lp.tube(b, [(0.04, 0.015, z), (0.044, 0.027, z * 3), (0.047, 0.036, z * 4)], [0.0017, 0.0013, 0.0008], 4, 'rhino')
    # Rows of swollen leaf cerata over the back: green, pale-blue tipped.
    for i, x in enumerate(np.linspace(0.026, -0.032, 6)):
        for zs in (1, -1):
            for k, spread in enumerate((0.45, 1.0)):
                a = zs * spread
                root = (x, 0.009, zs * 0.004)
                tip = (x - 0.004, 0.009 + 0.016 * math.cos(a) * (1 - 0.15 * k), zs * 0.004 + 0.016 * math.sin(a))
                lp.cone(b, root, tip, 0.0042 - 0.0008 * k, 5, 'ceras', 'ceras_tip')
    sway(b, pose, 0.004, 0.09)
    lp.rotate_x_to_z(b)

    def colour(part, c, n):
        return {'face': '#f4f2ea', 'eye': '#0d0d0d', 'ceras': '#3f8a2b', 'body': '#d8e3c4'}.get(
            part, '#b9dcef' if part == 'ceras_tip' else ('#111111' if c[1] > 0.026 and c[1] < 0.031 else '#f4f2ea'))

    return b, colour


def candy_crab(pose: str):
    b = lp.Builder()
    s = side(pose)
    lp.loft(b, [S(0.02, 0.009, 0.006, 0.012, 0.022), S(0.0, 0.013, 0.008, 0.02, 0.022),
                S(-0.022, 0.009, 0.006, 0.014, 0.022)], 8, 'shell', nose=(0.034, 0.024), tail=(-0.03, 0.022))
    rng = np.random.default_rng(31)
    for _ in range(26):
        x, z = rng.uniform(-0.02, 0.02), rng.uniform(-0.015, 0.015)
        lp.cone(b, (x, 0.03, z), (x - 0.002, 0.039, z * 1.25), 0.0022, 4, 'spine', 'spine_tip')
    for z in (0.004, -0.004):
        lp.cone(b, (0.03, 0.026, z), (0.042, 0.03, z * 2.4), 0.0018, 4, 'shell', 'spine_tip')
        lp.gem(b, (0.028, 0.03, z * 2.6), (0.0018, 0.0018, 0.0018), 'eye', 4, 2)
    for zs in (1, -1):
        lp.tube(b, [(0.018, 0.017, zs * 0.012), (0.03, 0.016, zs * 0.022), (0.042, 0.017, zs * 0.024)], 0.0024, 5, 'leg')
        lp.gem(b, (0.046, 0.017, zs * 0.025), (0.005, 0.0025, 0.0028), 'claw', 5, 2)
        for k, x in enumerate((0.012, 0.002, -0.008, -0.017)):
            lift = 0.004 * s * (1 if (k % 2 == 0) == (zs > 0) else -1)
            out = 0.04 - 0.003 * k
            lp.tube(b, [(x, 0.016, zs * 0.016), (x - 0.002 + 0.002 * k, 0.028 + lift, zs * out * 0.65),
                        (x - 0.004 + 0.003 * k, 0.0 + max(0, lift), zs * out)], [0.0024, 0.0019, 0.0011], 4, 'leg')
    lp.rotate_x_to_z(b)
    pink, rose, white = '#f0a3b8', '#d9667f', '#fbeef0'

    def colour(part, c, n):
        return {'shell': pink if n[1] > -0.2 else rose, 'spine': pink, 'spine_tip': white,
                'eye': '#2a1a1f', 'claw': white, 'leg': pink if int(c[1] * 300) % 3 else white}[part]

    return b, colour


def harlequin(pose: str):
    """The harlequin shrimp: a humped cream body with ringed blue spots, two great flat paddle
    claws held out in front, leaf-shaped feelers and banded legs. Authored in centimetres."""
    b = lp.Builder()
    s = side(pose)
    keys = [(1.75, 0.2, 0.18, 0.2, 1.3, 104), (1.35, 0.42, 0.36, 0.4, 1.3, 104), (0.8, 0.6, 0.48, 0.56, 1.32, 104), (0.2, 0.66, 0.5, 0.6, 1.36, 104),
            (-0.5, 0.62, 0.46, 0.54, 1.38, 104), (-1.1, 0.56, 0.42, 0.46, 1.3, 104), (-1.75, 0.42, 0.32, 0.34, 1.06, 104), (-2.3, 0.26, 0.2, 0.22, 0.8, 104)]
    h = Hull(b, keys, (1.75, 1.35, 0.85, 0.3, -0.25, -0.8, -1.3, -1.8, -2.3), (1.95, 1.32), (-2.5, 0.7), rows=6, split=4)
    lp.cone(b, (1.6, 1.5, 0), (2.3, 1.78, 0), 0.1, 4, 'cream')
    patch(b, h, 0.35, 0.0, 0.46, 1.0, 'rim', 7, 0.05, sink=-0.012)
    patch(b, h, 0.35, 0.0, 0.27, 0.58, 'spot', 7, 0.085, sink=-0.04)
    for z in (1, -1):
        for x, row, r in ((1.05, 2.4, 0.26), (0.1, 2.9, 0.32), (-0.55, 1.5, 0.3), (-1.0, 3.0, 0.22), (-1.55, 1.6, 0.22)):
            patch(b, h, x, z * row, r * 1.15, r * 2.1, 'rim', 6, 0.045, turn=0.3, sink=-0.012)
            patch(b, h, x, z * row, r * 0.62, r * 1.15, 'spot', 6, 0.08, turn=0.3, sink=-0.035)
        # Eyes on short stalks.
        lp.tube(b, [(1.5, 1.55, z * 0.16), (1.72, 1.74, z * 0.34)], [0.07, 0.06], 5, 'cream')
        lp.gem(b, (1.76, 1.78, z * 0.38), (0.11, 0.11, 0.11), 'eye', 6, 3)
        # Leaf-shaped feelers, raised like a pair of ears.
        lp.tube(b, [(1.7, 1.5, z * 0.14), (2.0, 1.86, z * 0.3)], 0.045, 4, 'cream')
        leaf(b, 'cream', (2.2, 2.08, z * 0.38), (0.3, 0.24, z * 0.1), (-0.1, 0.14, z * 0.16), 0.035, 7, ((0.15, 0.0, 0.5),))
        # The paddles: two joints, then a plate as broad as the head, with a small dark pincer.
        wave = 0.35 * s * z
        lp.tube(b, [(1.2, 1.12, z * 0.35), (1.5, 0.98, z * 0.85), (1.95, 1.2 + wave * 0.6, z * 0.98)], [0.09, 0.08, 0.07], 5, 'cream')
        paddle = ((2.55, 1.45 + wave, z * 1.04), (0.78, 0.26, z * 0.02), (-0.16, 0.5, z * 0.16))
        spots = ((-0.36, 0.28, 0.33), (0.06, -0.36, 0.35), (0.48, 0.24, 0.29))
        leaf(b, 'cream', *paddle, 0.1, 10, spots, 'rim')
        for u, v, r in spots:
            at = np.array(paddle[0]) + np.array(paddle[1]) * u + np.array(paddle[2]) * v
            leaf(b, 'spot', at, np.array(paddle[1]) * r * 0.6, np.array(paddle[2]) * r * 0.6, 0.1 * (1 - math.hypot(u, v)) + 0.055, 6)
        for d in (0.1, -0.08):
            lp.cone(b, (3.22, 1.68 + wave + d * 0.6, z * 1.06), (3.44, 1.8 + wave + d * 0.3, z * 1.04), 0.055, 4, 'eye')
        # Skirt plates along the abdomen, and banded walking legs.
        for x, y in ((-0.45, 0.98), (-0.95, 0.94), (-1.45, 0.82)):
            leaf(b, 'cream', (x, y, z * 0.46), (0.06, -0.3, z * 0.08), (0.27, 0.06, 0.0), 0.04, 6, ((0.4, 0.0, 0.42),), 'rim')
        for k, x in enumerate((0.95, 0.4, -0.15)):
            foot = (x + 0.25 - 0.3 * k, 0.0, z * 1.32)
            pts = [np.array(p, float) for p in ((x, 0.95, z * 0.4), (x + 0.12 - 0.1 * k, 1.12, z * 0.92), (x + 0.2 - 0.2 * k, 0.5, z * 1.2), foot)]
            for i, (p, q) in enumerate(zip(pts, pts[1:])):
                middle = p + (q - p) * 0.62
                lp.tube(b, [p, middle], [0.075 - 0.015 * i, 0.066 - 0.015 * i], 4, 'cream')
                lp.tube(b, [middle, q], [0.07 - 0.015 * i, 0.058 - 0.018 * i], 4, 'rim')
    for k, a in enumerate((-0.62, -0.3, 0.0, 0.3, 0.62)):
        d = np.array([-math.cos(a), -0.12, math.sin(a)])
        leaf(b, 'cream', np.array([-2.35, 0.76, 0.0]) + d * 0.55, d * 0.52, (math.sin(a) * 0.17, 0.0, math.cos(a) * 0.17), 0.035, 6,
             ((0.45, 0.0, 0.36),), 'spot' if k % 2 else 'rim')
    shrink(b, 0.01)
    lp.rotate_x_to_z(b)

    def colour(part, c, n):
        return {'rim': '#8a3f7c', 'spot': '#4f7fd6', 'eye': '#241a33', 'body:belly': '#efd9c4'}.get(part, '#fbf1e2')

    return b, colour


def pipefish(pose: str):
    """The ornate ghost pipefish: a long trumpet snout, an angular body and outsized fins on rays,
    all streaked red, yellow and white, with a fringe of skin threads. Authored in centimetres."""
    b = lp.Builder()
    s = side(pose)
    keys = [(2.1, 0.24, 0.22, 0.2, 4.24, 100), (1.7, 0.42, 0.34, 0.33, 4.26, 100), (1.25, 0.5, 0.42, 0.38, 4.24, 100), (0.75, 0.38, 0.36, 0.3, 4.2, 100),
            (0.2, 0.5, 0.5, 0.4, 4.18, 100), (-0.6, 0.58, 0.7, 0.46, 4.16, 100), (-1.4, 0.5, 0.62, 0.42, 4.12, 100), (-2.2, 0.34, 0.36, 0.28, 4.06, 100),
            (-3.4, 0.27, 0.27, 0.21, 4.0, 100), (-4.6, 0.2, 0.2, 0.15, 3.98, 100)]
    # Bony plates: every other ring stands a little proud.
    xs = (2.1, 1.7, 1.25, 0.8, 0.35, -0.15, -0.65, -1.15, -1.65, -2.2, -2.8, -3.4, -4.0, -4.6)
    h = Hull(b, keys, xs, (2.3, 4.24), (-4.8, 3.98), rows=4, split=2, shape=lambda x, r: 1.07 if xs.index(x) % 2 else 0.95)
    lp.tube(b, [(2.0, 4.24, 0), (2.7, 4.2, 0)], [0.2, 0.16], 6, 'red')
    lp.tube(b, [(2.7, 4.2, 0), (3.4, 4.15, 0)], [0.16, 0.145], 6, 'white')
    lp.tube(b, [(3.4, 4.15, 0), (4.2, 4.1, 0)], [0.145, 0.15], 6, 'red')
    lp.tube(b, [(4.2, 4.1, 0), (4.75, 4.07, 0), (5.0, 4.12, 0)], [0.15, 0.2, 0.11], 6, 'yellow')
    for z in (1, -1):
        patch(b, h, 1.55, z * 1.45, 0.24, 0.62, 'yellow', 8, 0.05, sink=0.0)
        patch(b, h, 1.56, z * 1.45, 0.14, 0.36, 'black', 8, 0.1, sink=-0.03)
        # The pelvic fins: two broad fans the fish hides behind.
        rayfan(b, 'pelvic', ((0.15, 3.7, z * 0.2), (-1.5, 3.62, z * 0.22)),
               [(0.75, 1.5, z * 0.95 + s * 0.2), (0.25, 0.55, z * 1.2 + s * 0.3), (-0.6, 0.1, z * 1.35 + s * 0.35), (-1.6, 0.05, z * 1.35 + s * 0.35),
                (-2.55, 0.55, z * 1.2 + s * 0.3), (-3.1, 1.55, z * 0.95 + s * 0.2)], (0, 0.34, 0.68, 1), 0.07, 0.84)
        rayfan(b, 'small', ((0.55, 4.2, z * 0.3), (0.4, 3.95, z * 0.3)), [(0.35, 4.5, z * 0.75), (0.0, 4.2, z * 0.95), (0.15, 3.85, z * 0.8)], (0, 0.55, 1), 0.03, 0.8)
    rayfan(b, 'dorsal', ((0.05, 4.62, 0), (-1.5, 4.55, 0)),
           [(0.7, 6.1, s * 0.25), (0.35, 6.85, s * 0.4), (-0.45, 7.2, s * 0.4), (-1.35, 7.1, s * 0.4), (-2.15, 6.55, s * 0.3), (-2.6, 5.7, s * 0.2)],
           (0, 0.34, 0.68, 1), 0.07, 0.84)
    rayfan(b, 'anal', ((-2.2, 3.78, 0), (-3.1, 3.78, 0)), [(-2.4, 3.1, 0), (-2.95, 2.9, 0), (-3.5, 3.15, 0)], (0, 0.5, 1), 0.04, 0.8)
    rayfan(b, 'back', ((-2.2, 4.34, 0), (-3.1, 4.24, 0)), [(-2.4, 4.98, 0), (-2.95, 5.1, 0), (-3.5, 4.85, 0)], (0, 0.5, 1), 0.04, 0.8)
    rayfan(b, 'tail', ((-4.55, 4.16, 0), (-4.55, 3.8, 0)),
           [(-5.7, 6.0, s * 0.4), (-6.6, 5.35, s * 0.6), (-7.0, 4.45, s * 0.7), (-7.0, 3.5, s * 0.7), (-6.6, 2.6, s * 0.6), (-5.7, 1.95, s * 0.4)],
           (0, 0.36, 0.7, 1), 0.06, 0.84)
    # Skin threads on the snout, chin, back and belly.
    for x, y, dx, dy in ((2.9, 4.36, 0.12, 0.4), (3.7, 4.28, 0.1, 0.36), (3.0, 4.03, 0.1, -0.42), (3.8, 3.98, 0.08, -0.34), (1.75, 4.6, -0.05, 0.6), (1.2, 4.66, -0.15, 0.5),
                         (1.3, 3.84, 0.0, -0.45), (0.7, 3.86, -0.1, -0.35), (-1.9, 4.45, -0.2, 0.4), (-3.9, 4.2, -0.15, 0.4), (-3.9, 3.76, -0.15, -0.4)):
        lp.cone(b, (x, y, 0), (x + dx, y + dy, 0), 0.06, 4, 'yellow')
    shrink(b, 0.01)
    lp.rotate_x_to_z(b)
    red, yellow, white, black = '#c8392a', '#eec24b', '#f5ecdd', '#1d1112'

    def colour(part, c, n):
        name, *cell = part.split(':')
        if name == 'body':
            ring = sum(c[2] * 100 < x for x in xs)
            upper = cell[0] == 'back'
            return (red, white, yellow, red, black, white)[ring % 6] if upper else (white, red, yellow)[ring % 3]
        if cell:
            row, k = int(cell[0]), int(cell[1])
            if len([1 for p in ('small', 'anal', 'back') if p == name]):
                return (yellow, red)[(row + k // 2) % 2]
            # Streaks along the rays: a white and yellow root, dark eyes in the middle, red edge.
            return ((white, yellow), (red, black), (yellow, red))[row][((k + 1) // 2) % 2]
        return {'red': red, 'white': white, 'yellow': yellow, 'black': black}[part]

    return b, colour


def hairy_frogfish(pose: str):
    """Creature remake: built from the new tank frogfish (frogfish_variants.py), with its tan
    tiger-striped skin and a coat of spinules, at the size of the node it replaces."""
    from frogfish_variants import frogfish_variant  # noqa: PLC0415

    return frogfish_variant('hairy', pose, 0.163)


def mimic_octopus(pose: str):
    b = lp.Builder()
    s = side(pose)
    flat, lion = pose == 'flatfish', pose == 'lionfish'
    h = 0.018 if flat else 0.03
    lp.gem(b, (0.0, h, 0.0), (0.02, 0.016 if not flat else 0.01, 0.018), 'head', 7, 3)
    lp.gem(b, (-0.032, h + (0.004 if flat else 0.012), 0.0), (0.028, 0.014 if not flat else 0.007, 0.016), 'mantle', 7, 3)
    for z in (0.012, -0.012):
        lp.gem(b, (0.004, h + (0.008 if flat else 0.014), z), (0.005, 0.006, 0.005), 'eye', 5, 2)
    for k in range(8):
        a0 = (k + 0.5) / 8 * 2 * math.pi
        pts = []
        for u in np.linspace(0, 1, 9):
            length = 0.22 * u
            if flat:
                a, y = math.pi + (a0 - math.pi) * 0.12, 0.004
            elif lion:
                a, y = a0, 0.02 + 0.12 * u ** 1.2
            else:
                a = a0 + s * 0.35 * math.sin(u * 3 + k)
                y = 0.012 * (1 - u) + 0.003 + 0.01 * math.sin(u * 4 + k) ** 2
            pts.append((math.cos(a) * length, y, math.sin(a) * length))
        lp.tube(b, pts, list(0.0055 * (1 - np.linspace(0, 1, 9)) ** 0.9 + 0.0008), 5, 'arm')
    lp.rotate_x_to_z(b)
    brown, cream = '#6b4a2e', '#eee2c8'

    def colour(part, c, n):
        if part == 'eye':
            return cream if c[1] < 0.042 else '#2e1f14'
        if part == 'arm':
            return cream if int(math.hypot(c[0], c[2]) * 50) % 2 else brown
        return cream if int(c[2] * 120) % 2 else brown

    return b, colour


RARE_LIBRARIES = {
    'rare-minis': ('RareMinis_Root', 0.3, [('Pikachu_Nudibranch', pikachu, ()), ('Leaf_Sheep', leaf_sheep, ()),
                                            ('Candy_Crab', candy_crab, ())]),
    'reef-minis': ('ReefMinis_Root', 0.6, [('Harlequin_Shrimp', harlequin, ()), ('Ghost_Pipefish', pipefish, ()),
                                            ('Hairy_Frogfish', hairy_frogfish, ()),
                                            ('Mimic_Octopus', mimic_octopus, (('Mimic_Flatfish', 'flatfish'),
                                                                              ('Mimic_Lionfish', 'lionfish')))]),
}

# ====================================================================== small shapes (generated)


def crab():
    """Crab facing +Z, walking along X, underside on y = 0 (CaveCrabs.crabBody's contract)."""
    b = lp.Builder()
    # Carapace: broad, flattened, widest at the front (authored head +X then turned).
    lp.loft(b, [S(0.1, 0.03, 0.022, 0.1, 0.06, 0.4), S(0.04, 0.045, 0.028, 0.16, 0.06, 0.4),
                S(-0.04, 0.038, 0.026, 0.14, 0.06, 0.4), S(-0.09, 0.02, 0.016, 0.08, 0.055, 0.3)], 8, 'shell')
    for z in (0.03, -0.03):
        lp.tube(b, [(0.1, 0.075, z), (0.115, 0.09, z * 1.1)], 0.006, 4, 'shell')
        lp.gem(b, (0.118, 0.094, z * 1.15), (0.008, 0.008, 0.008), 'eye', 5, 2)
    for zs in (1, -1):
        lp.tube(b, [(0.07, 0.05, zs * 0.11), (0.12, 0.05, zs * 0.15), (0.17, 0.05, zs * 0.13)], [0.015, 0.012, 0.012], 5, 'leg')
        lp.gem(b, (0.2, 0.05, zs * 0.12), (0.035, 0.02, 0.022), 'claw', 6, 3)
        for k, x in enumerate((0.04, -0.0, -0.04, -0.075)):
            out = 0.29 - 0.03 * k
            lp.tube(b, [(x, 0.05, zs * 0.14), (x - 0.01 * k, 0.085, zs * out * 0.62), (x - 0.02 - 0.01 * k, 0.0, zs * out)],
                    [0.013, 0.01, 0.005], 4, 'leg')
    lp.rotate_x_to_z(b)
    shell, under, dark = '#b55a3c', '#e0b08a', '#3a1f16'

    def colour(part, c, n):
        if part == 'eye':
            return dark
        if part == 'claw':
            return dark if c[2] > 0.215 else shell
        if part == 'leg':
            return shell if c[1] > 0.03 else under
        return under if n[1] < -0.3 else shell

    return b, colour


def krill():
    """Krill facing +Z, about 7.7 cm (IceCritterShapes.krillShape's contract)."""
    b = lp.Builder()
    lp.loft(b, [S(0.03, 0.004, 0.004, 0.005, 0.0), S(0.01, 0.0055, 0.0055, 0.006, 0.0), S(-0.01, 0.0045, 0.0045, 0.005, 0.0),
                S(-0.025, 0.003, 0.003, 0.0035, -0.002)], 6, 'body', nose=(0.042, 0.0), tail=(-0.034, -0.003))
    lp.fin(b, [(-0.03, -0.003, 0.0), (-0.036, -0.002, 0.005), (-0.038, -0.002, 0.0), (-0.036, -0.002, -0.005)], 0.0008, 'body', root=1)
    for z in (0.003, -0.003):
        lp.gem(b, (0.036, 0.003, z), (0.0018, 0.0018, 0.0018), 'eye', 4, 2)
        lp.tube(b, [(0.04, 0.001, z), (0.045, 0.004, z * 2.2)], 0.0005, 3, 'leg')
    for x in (0.016, 0.008, 0.0, -0.008, -0.016):
        for z in (0.0025, -0.0025):
            lp.tube(b, [(x, -0.004, z), (x + 0.002, -0.0079, z * 1.6)], 0.0006, 3, 'leg')
    lp.rotate_x_to_z(b)

    def colour(part, c, n):
        return {'eye': '#151010', 'leg': '#f3b2a0'}.get(part, '#f07a5a' if n[1] > -0.2 else '#f6c1a8')

    return b, colour


def sea_butterfly():
    """A sea butterfly, about 1 cm: a coiled glassy shell under two broad wing-feet, out to the
    sides (x) (seaButterflyShape's contract). Authored in centimetres."""
    b = lp.Builder()
    # The shell coils in a flat spiral, facing the viewer.
    turns, points, radii = 1.6, [], []
    for i in range(11):
        u = i / 10
        a, r = -0.4 - u * turns * 2 * math.pi, 0.26 * (1 - u) ** 0.8
        points.append((math.sin(a) * r, -0.3 - math.cos(a) * r, 0.05 + 0.14 * u))
        radii.append(0.155 * (1 - u) + 0.05)
    limb(b, [(*p, r, r) for p, r in zip(points, radii)], 'shell', 6)
    lp.gem(b, (0, 0.06, 0), (0.2, 0.2, 0.17), 'body', 6, 3)
    for x in (1, -1):
        rayfan(b, 'wing', ((x * 0.1, 0.2, 0), (x * 0.12, -0.06, 0)),
               [(x * 0.55, 0.66, 0.12), (x * 1.1, 0.72, 0.16), (x * 1.43, 0.42, 0.06), (x * 1.12, 0.06, -0.08), (x * 0.6, -0.08, -0.06)], (0, 0.72, 1), 0.05, 0.9)
        lp.cone(b, (x * 0.07, 0.2, 0.04), (x * 0.13, 0.42, 0.08), 0.035, 4, 'body')
    shrink(b, 0.01)

    def colour(part, c, n):
        if part.startswith('wing'):
            return '#f6e3bd' if part.split(':')[1] == '0' else '#d79a6a'
        if part == 'shell':
            return '#e9c27a' if int((math.atan2(c[1] + 0.003, c[0]) + math.pi) * 5 / math.pi) % 2 else '#c98f52'
        return '#8a4a52'

    return b, colour


def isopod():
    """A giant isopod along x, head at +x, about 26 cm (isopodGeometry's contract)."""
    b = lp.Builder()
    lp.loft(b, [S(0.12, 0.01, 0.004, 0.035, 0.008, 0.3), S(0.09, 0.02, 0.006, 0.052, 0.008, 0.4),
                S(0.04, 0.024, 0.006, 0.06, 0.008, 0.4), S(-0.02, 0.024, 0.006, 0.06, 0.008, 0.4),
                S(-0.07, 0.02, 0.005, 0.052, 0.008, 0.4), S(-0.105, 0.012, 0.004, 0.04, 0.007, 0.3)], 8, 'shell',
            nose=(0.138, 0.01), tail=(-0.121, 0.008))
    for z in (0.025, -0.025):
        lp.gem(b, (0.112, 0.018, z), (0.008, 0.005, 0.006), 'eye', 5, 2)
        lp.tube(b, [(0.13, 0.012, z * 0.5), (0.16, 0.02, z * 1.6), (0.18, 0.016, z * 2.2)], 0.002, 4, 'leg')
        for k, x in enumerate(np.linspace(0.08, -0.07, 7)):
            zs = np.sign(z)
            lp.tube(b, [(x, 0.006, zs * 0.045), (x + 0.004, 0.0, zs * 0.061)], 0.0025, 4, 'leg')
    lp.fin(b, [(-0.1, 0.01, 0.0), (-0.115, 0.01, 0.035), (-0.12, 0.009, 0.0), (-0.115, 0.01, -0.035)], 0.004, 'shell', root=1)

    def colour(part, c, n):
        if part == 'eye':
            return '#1c1d22'
        if part == 'leg':
            return '#b8a98f'
        # Overlapping plates: alternate light and dark bands across the back.
        return '#cfc2a8' if int((c[0] + 0.13) * 55) % 2 else '#a99a7e'

    return b, colour


def spiny_lobster():
    """A spiny lobster along z, head at +z, about 0.67 m with antennae (spinyLobsterBody's contract)."""
    b = lp.Builder()
    lp.loft(b, [S(0.16, 0.05, 0.035, 0.06, 0.06), S(0.09, 0.07, 0.04, 0.085, 0.07), S(0.02, 0.062, 0.035, 0.08, 0.065),
                S(-0.05, 0.05, 0.03, 0.07, 0.055), S(-0.12, 0.038, 0.025, 0.055, 0.045), S(-0.19, 0.025, 0.018, 0.04, 0.035)], 8, 'shell',
            nose=(0.2, 0.06), tail=(-0.22, 0.03))
    lp.fin(b, [(-0.21, 0.03, 0.0), (-0.27, 0.025, 0.06), (-0.3, 0.02, 0.0), (-0.27, 0.025, -0.06)], 0.006, 'tail', root=1)
    for z in (0.03, -0.03):
        lp.gem(b, (0.19, 0.1, z), (0.012, 0.012, 0.012), 'eye', 5, 2)
        # (Its long antennae are the cave's separate, animated mesh: CaveLobsters.lobsterAntennae.)
        for k, x in enumerate((0.11, 0.06, 0.01, -0.04, -0.08)):
            zs = np.sign(z)
            lp.tube(b, [(x, 0.03, zs * 0.06), (x + 0.02, 0.06, zs * 0.12), (x + 0.04, 0.0, zs * 0.17)], [0.008, 0.006, 0.004], 4, 'leg')
    for x in np.linspace(0.14, -0.15, 9):
        lp.cone(b, (x, 0.07 if x > 0 else 0.05, 0.0), (x - 0.01, 0.09 if x > 0 else 0.065, 0.0), 0.007, 4, 'shell', 'spot')
    lp.rotate_x_to_z(b)
    orange, brown, spot, under = '#c46a32', '#7a3e22', '#f2d6a0', '#e3b48a'

    def colour(part, c, n):
        if part == 'eye':
            return '#1a1210'
        if part == 'spot':
            return spot
        if part == 'antenna':
            return orange if int(c[2] * 40) % 2 else brown
        if part == 'leg':
            return under if c[1] < 0.03 else orange
        if part == 'tail':
            return orange
        return under if n[1] < -0.3 else (spot if int(c[2] * 30) % 4 == 0 and n[1] > 0.5 else brown)

    return b, colour


def spanish_shawl():
    """The Spanish shawl facing +Z, foot on y = 0, about 9 cm: a violet body, scarlet ringed
    rhinophores and clustered orange cerata, fewer and stronger than before (the review)."""
    b = lp.Builder()
    lp.loft(b, [S(0.04, 0.005, 0.004, 0.009, 0.005), S(0.02, 0.008, 0.005, 0.013, 0.006), S(-0.005, 0.008, 0.005, 0.013, 0.006),
                S(-0.025, 0.006, 0.004, 0.009, 0.005)], 8, 'body', nose=(0.05, 0.004), tail=(-0.035, 0.002))
    for z in (0.004, -0.004):
        lp.tube(b, [(0.035, 0.01, z), (0.038, 0.02, z * 1.2), (0.039, 0.025, z * 1.3)], [0.0022, 0.0018, 0.0009], 5, 'rhino')
        lp.cone(b, (0.045, 0.004, z), (0.05, 0.003, z * 4.5), 0.0016, 4, 'body')
    # Fewer, stronger cerata: four clusters a side, three each.
    for x in (0.022, 0.01, -0.002, -0.014):
        for zs in (1, -1):
            for k, spread in enumerate((0.45, 0.85, 1.25)):
                a = zs * spread
                root = (x, 0.009, zs * 0.005)
                tip = (x - 0.005, 0.009 + 0.014 * math.cos(a), zs * 0.005 + 0.014 * math.sin(a))
                lp.cone(b, root, tip, 0.0026, 5, 'ceras', 'ceras_tip')
    lp.rotate_x_to_z(b)

    def colour(part, c, n):
        if part == 'rhino':
            return '#cc1a1f' if int(c[1] * 600) % 3 else '#e05a40'
        return {'ceras': '#f97316', 'ceras_tip': '#ffc06a'}.get(part, '#9e7ae6' if c[1] < 0.003 else '#7246c6')

    return b, colour


# Each keeps the largest dimension (m) of the code-built shape it replaces, so dens, routes,
# instancing scales and tank sizes stay as they were.
SMALL = [('crab', crab, 0.373), ('krill', krill, 0.0775), ('seaButterfly', sea_butterfly, 0.0286),
         ('isopod', isopod, 0.2619), ('spinyLobster', spiny_lobster, 0.673), ('spanishShawl', spanish_shawl, 0.0855)]

# ====================================================================== build


def extent(b: lp.Builder) -> float:
    p = np.array(b.verts)
    return float(np.max(p.max(0) - p.min(0)))


def build_rare() -> None:
    import bpy  # noqa: PLC0415

    for file, (root_name, spacing, species) in RARE_LIBRARIES.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        root = bpy.data.objects.new(root_name, None)
        bpy.context.collection.objects.link(root)
        for i, (node, builder, extra) in enumerate(species):
            b, colour = builder('rest')
            size = extent(b)
            obj, _ = lp.build_object(node, b, colour, size, root, lp.material(f'{node}_LowPoly', 0.8))
            for key, pose in [('Stroke_Left', 'left'), ('Stroke_Right', 'right'), *extra]:
                moved, _ = builder(pose)
                assert len(moved.verts) == len(b.verts), (node, pose)
                lp.add_morph(obj, key, np.array(moved.verts))
            obj.location.x = i * spacing
            print(f'{node}: {len(b.faces)} faces')
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / f'{file}.blend'), compress=True)
        lp.export(MODELS / f'{file}.glb', [root_name])


def build_small() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('SmallCreatures_Root', None)
    bpy.context.collection.objects.link(root)
    out = {}
    for i, (name, builder, size) in enumerate(SMALL):
        b, colour = builder()
        obj, _ = lp.build_object(name, b, colour, size, root, lp.material(f'{name}_LowPoly'))
        pos, rgb = lp.triangles(obj)
        out[name] = {'position': pos, 'color': rgb}
        obj.location.x = i * 0.8
        print(f'{name}: {len(pos) // 9} triangles')
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'small-creatures.blend'), compress=True)
    target = ROOT / 'src/creatures/lowPoly/blender/smallMeshes.ts'
    target.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        '// Generated by tools/art/lowpoly/small_rare_creatures.py from its Blender sources',
        '// (tools/art/lowpoly/sources/small-creatures.blend). Do not edit by hand.',
        '/** Flat-shaded, unindexed triangles with a colour per corner (linear RGB), in metres. */',
        'export interface BlenderMesh {',
        '  readonly position: readonly number[];',
        '  readonly color: readonly number[];',
        '}',
        'export const BLENDER_SMALL_MESHES = {',
    ]
    for name, data in out.items():
        lines.append(f'  {name}: {{ position: {json.dumps(data["position"])}, color: {json.dumps(data["color"])} }},')
    lines.append('} as const satisfies Record<string, BlenderMesh>;')
    target.write_text('\n'.join(lines) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    what = sys.argv[1:] or ['rare', 'small']
    (HERE / 'sources').mkdir(exist_ok=True)
    if 'rare' in what:
        build_rare()
    if 'small' in what:
        build_small()
