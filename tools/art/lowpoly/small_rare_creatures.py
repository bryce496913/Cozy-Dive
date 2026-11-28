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
from lowpoly import Section as S  # noqa: E402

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
    b = lp.Builder()
    body = [S(0.07, 0.008, 0.008, 0.011, 0.011), S(0.05, 0.016, 0.011, 0.019, 0.013),
            S(0.02, 0.021, 0.013, 0.023, 0.015), S(-0.01, 0.019, 0.013, 0.021, 0.014),
            S(-0.04, 0.013, 0.01, 0.015, 0.011), S(-0.065, 0.006, 0.006, 0.008, 0.007)]
    lp.loft(b, body, 8, 'body', nose=(0.082, 0.01), tail=(-0.085, 0.005))
    for z in (0.008, -0.008):
        lp.tube(b, [(0.045, 0.026, z), (0.048, 0.044, z * 1.2), (0.05, 0.062, z * 1.3)], [0.0042, 0.0032, 0.0018], 5, 'rhino')
        lp.cone(b, (0.072, 0.011, z * 0.9), (0.09, 0.006, z * 2.2), 0.003, 4, 'body')
        lp.cone(b, (-0.03, 0.026, z * 1.3), (-0.034, 0.05, z * 2.0), 0.0045, 5, 'papilla', 'tip')
    for dz, dx in ((0.0, -0.012), (0.009, -0.018), (-0.009, -0.018)):
        lp.cone(b, (-0.015, 0.03, dz * 0.5), (-0.015 + dx, 0.05, dz), 0.0035, 4, 'gill')
    sway(b, pose, 0.008, 0.16)
    lp.rotate_x_to_z(b)
    yellow, deep, black = '#f2c21c', '#d9951a', '#16130f'

    def colour(part, c, n):
        if part == 'tip':
            return black
        if part == 'rhino':
            return black if c[1] > 0.048 else yellow
        if part == 'gill':
            return '#f5d24a'
        if c[1] < 0.006:
            return deep
        return yellow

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
    b = lp.Builder()
    s = side(pose)
    lp.loft(b, [S(0.016, 0.004, 0.004, 0.005, 0.012), S(0.004, 0.006, 0.005, 0.007, 0.013),
                S(-0.01, 0.005, 0.004, 0.006, 0.012), S(-0.02, 0.003, 0.003, 0.004, 0.01)], 8, 'body',
            nose=(0.022, 0.012), tail=(-0.028, 0.008))
    lp.fin(b, [(-0.025, 0.008, 0.0), (-0.034, 0.007, 0.006), (-0.036, 0.007, 0.0), (-0.034, 0.007, -0.006)], 0.001, 'body', root=1)
    for zs in (1, -1):
        wave = 0.004 * s * zs
        lp.tube(b, [(0.012, 0.012, zs * 0.004), (0.02, 0.016 + wave, zs * 0.008)], 0.0012, 4, 'leg')
        lp.gem(b, (0.026, 0.018 + wave, zs * 0.01), (0.008, 0.0013, 0.0045), 'claw', 6, 2)
        lp.tube(b, [(0.017, 0.013, zs * 0.002), (0.02, 0.017, zs * 0.004)], 0.0008, 4, 'body')
        lp.gem(b, (0.023, 0.02, zs * 0.006), (0.004, 0.0008, 0.0026), 'antennule', 5, 2)
        for x in (0.008, 0.002, -0.004, -0.01):
            lp.tube(b, [(x, 0.009, zs * 0.004), (x + 0.001, 0.012, zs * 0.01), (x + 0.002, 0.0, zs * 0.013)], 0.0007, 4, 'leg')
    lp.rotate_x_to_z(b)
    cream, violet, white = '#f4ead8', '#8e4fb0', '#fbf8f2'

    def colour(part, c, n):
        if part == 'leg':
            return white
        if part in ('claw', 'antennule'):
            return violet if int((c[0] + c[2]) * 600) % 3 == 0 else white
        return violet if int(c[2] * 500) % 4 == 0 or int(c[0] * 500) % 5 == 0 else cream

    return b, colour


def pipefish(pose: str):
    b = lp.Builder()
    s = side(pose)
    lp.loft(b, [S(0.012, 0.004, 0.004, 0.003, 0.042), S(-0.005, 0.005, 0.005, 0.004, 0.042),
                S(-0.025, 0.004, 0.004, 0.003, 0.041), S(-0.045, 0.002, 0.002, 0.002, 0.04)], 6, 'body',
            nose=(0.02, 0.043), tail=(-0.055, 0.04))
    lp.tube(b, [(0.018, 0.043, 0), (0.05, 0.041, 0)], [0.0018, 0.0013], 5, 'snout')
    for z in (0.003, -0.003):
        lp.gem(b, (0.016, 0.046, z), (0.0016, 0.0016, 0.0016), 'eye', 4, 2)
    lp.fin(b, [(0.0, 0.046, 0.0), (-0.004, 0.068, s * 0.004), (-0.014, 0.072, s * 0.004), (-0.022, 0.06, 0.0), (-0.02, 0.046, 0.0)],
           0.0012, 'fin', root=1)
    for zs in (1, -1):
        lp.fin(b, [(-0.004, 0.038, zs * 0.002), (-0.01, 0.004, zs * 0.012 + s * 0.003), (-0.024, 0.001, zs * 0.012 + s * 0.003),
                   (-0.026, 0.034, zs * 0.003)], 0.0012, 'fin', root=1)
    lp.fin(b, [(-0.05, 0.04, 0.0), (-0.066, 0.056, s * 0.006), (-0.07, 0.04, s * 0.006), (-0.066, 0.024, s * 0.006)], 0.001, 'fin', root=1)
    lp.rotate_x_to_z(b)
    red, yellow, white, black = '#c23a2a', '#e8c04a', '#f2ece0', '#1a1010'

    def colour(part, c, n):
        if part == 'eye':
            return black
        if part == 'fin':
            h = int(c[1] * 300 + c[2] * 200) % 5
            return black if h == 0 else yellow if h in (1, 3) else red
        if part == 'snout':
            return yellow if int(c[2] * 150) % 2 else red
        return white if int(c[2] * 120) % 3 == 0 else red if int(c[2] * 120) % 3 == 1 else yellow

    return b, colour


def hairy_frogfish(pose: str):
    b = lp.Builder()
    s = side(pose)
    lp.loft(b, [S(0.05, 0.03, 0.028, 0.035, 0.05), S(0.025, 0.045, 0.042, 0.045, 0.05), S(-0.01, 0.045, 0.042, 0.044, 0.05),
                S(-0.04, 0.032, 0.03, 0.03, 0.05), S(-0.058, 0.014, 0.014, 0.014, 0.05)], 8, 'body',
            nose=(0.064, 0.058), tail=(-0.064, 0.05))
    lp.fin(b, [(-0.056, 0.05, 0.0), (-0.085, 0.07, s * 0.012), (-0.092, 0.05, s * 0.012), (-0.085, 0.03, s * 0.012)], 0.003, 'fin', root=1)
    for z in (0.022, -0.022):
        lp.gem(b, (0.045, 0.082, z), (0.0055, 0.0055, 0.0055), 'eye', 5, 2)
    lp.tube(b, [(0.052, 0.085, 0.0), (0.06, 0.11, s * 0.004), (0.065, 0.12, s * 0.008)], 0.0013, 4, 'lure')
    lp.gem(b, (0.067, 0.123, s * 0.009), (0.004, 0.003, 0.003), 'esca', 5, 2)
    for zs in (1, -1):
        step = 0.01 * s * zs
        lp.tube(b, [(0.01, 0.04, zs * 0.04), (0.018 + step, 0.022, zs * 0.06), (0.026 + step, 0.002, zs * 0.064)], [0.008, 0.006, 0.006], 5, 'arm')
        lp.tube(b, [(0.02, 0.02, zs * 0.015), (0.03 - step, 0.002, zs * 0.022)], 0.004, 5, 'arm')
    rng = np.random.default_rng(7)
    for _ in range(46):
        u, v = rng.uniform(0, 2 * math.pi), rng.uniform(0.2, 2.4)
        d = np.array([math.sin(v) * math.cos(u), math.cos(v), math.sin(v) * math.sin(u)])
        root = np.array([0.005, 0.05, 0.0]) + d * [0.05, 0.043, 0.043]
        if root[1] < 0.012:
            continue
        lp.cone(b, root - d * 0.002, root + d * rng.uniform(0.008, 0.014), 0.0025, 4, 'spinule', 'spinule')
    lp.rotate_x_to_z(b)
    tan, stripe, pale = '#c9a55a', '#4b3218', '#e8d6a0'

    def colour(part, c, n):
        return {'eye': '#2a2010', 'esca': '#f0d8c8', 'lure': stripe, 'fin': tan, 'arm': tan,
                'spinule': tan if int(c[1] * 200) % 2 else stripe}.get(
            part, stripe if math.sin(c[0] * 120 + c[1] * 80) > 0.55 else (pale if c[1] < 0.03 else tan))

    return b, colour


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
    """A sea butterfly, about 1 cm, wings out to the sides (x) (seaButterflyShape's contract)."""
    b = lp.Builder()
    lp.gem(b, (0.0, -0.001, 0.0), (0.0035, 0.0055, 0.0032), 'body', 6, 3)
    for xs in (1, -1):
        lp.fin(b, [(xs * 0.002, 0.003, 0.0), (xs * 0.009, 0.0075, 0.002), (xs * 0.0143, 0.004, 0.0), (xs * 0.011, 0.0, -0.002),
                   (xs * 0.003, 0.0, 0.0)], 0.0007, 'wing', root=1)
    lp.gem(b, (0.0, 0.0035, 0.0), (0.0022, 0.0018, 0.0022), 'head', 5, 2)

    def colour(part, c, n):
        return {'body': '#e9c27a', 'wing': '#f3d9a6', 'head': '#f0e2c4'}[part]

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
