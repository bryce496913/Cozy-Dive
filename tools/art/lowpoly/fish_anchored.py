"""Pass B6: faceted low-poly fish and anchored life, authored in Blender.

    python3 tools/art/lowpoly/fish_anchored.py

Writes `src/fish/lowPoly/blender/fishMeshes.ts` (unindexed flat-shaded triangles with a linear
colour per corner, the generated-geometry contract of the B2 small creatures) and the source
`tools/art/lowpoly/sources/fish-anchored.blend`.

- **Core fish** (firefish, bumphead parrotfish): a rest mesh in the core fish's normalized
  units (length 1, head towards +X, the tail end at x = -0.5). `coreFishGeometry` scales it by the
  design length and adds the same stroke and fin poses as every core fish.
- **Anchored fish** (seahorse, frogfish): each part in its pivot's own coordinates (the face
  towards +Z), the shapes and pivots of the code-built parts it replaces, so the existing
  controllers keep posing them unchanged.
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


def transform(b: lp.Builder, start: int, fn) -> None:
    """Apply fn (game-space point -> point) to the vertices added since `start`."""
    for i in range(start, len(b.verts)):
        b.verts[i] = np.asarray(fn(b.verts[i]), float)


def eye(b, centre, r, side):
    """A dark eye bead in a pale ring, set slightly proud of the head."""
    c = np.asarray(centre, float)
    lp.gem(b, c, (r * 1.45, r * 1.45, r * 0.6), 'eye_ring', 6, 2)
    lp.gem(b, c + [side * r * 0.45, 0, 0], (r, r, r * 0.6), 'eye', 6, 2)


# ====================================================================== core fish (normalized)


def firefish():
    b = lp.Builder()
    body = [S(0.47, 0.035, 0.03, 0.028), S(0.4, 0.06, 0.055, 0.05), S(0.3, 0.075, 0.068, 0.06),
            S(0.12, 0.077, 0.07, 0.064), S(-0.08, 0.068, 0.06, 0.056), S(-0.24, 0.048, 0.042, 0.038),
            S(-0.35, 0.03, 0.026, 0.02)]
    lp.loft(b, body, 8, 'body', nose=(0.51, -0.005), tail=(-0.39, 0.0))
    # The firefish's mark: a tall, thin first dorsal held upright like a flag.
    lp.fin(b, [(0.3, 0.07, 0.0), (0.27, 0.2, 0.0), (0.245, 0.36, 0.0), (0.225, 0.37, 0.0), (0.22, 0.2, 0.0),
               (0.2, 0.07, 0.0)], 0.012, 'pennant', root=1)
    lp.fin(b, [(0.14, 0.07, 0.0), (0.05, 0.11, 0.0), (-0.2, 0.1, 0.0), (-0.3, 0.06, 0.0), (-0.32, 0.03, 0.0)],
           0.01, 'dorsal', root=1)
    lp.fin(b, [(0.0, -0.055, 0.0), (-0.1, -0.1, 0.0), (-0.26, -0.09, 0.0), (-0.3, -0.03, 0.0)], 0.01, 'anal',
           root=1)
    # Swept, pointed tail.
    lp.fin(b, [(-0.34, 0.025, 0.0), (-0.44, 0.13, 0.0), (-0.5, 0.17, 0.0), (-0.46, 0.04, 0.0), (-0.48, 0.0, 0.0),
               (-0.46, -0.04, 0.0), (-0.5, -0.17, 0.0), (-0.44, -0.13, 0.0), (-0.34, -0.025, 0.0)], 0.012, 'tail',
           root=1)
    for side in (1, -1):
        pts = [(0.19, -0.02, 0.05), (0.12, -0.03, 0.12), (0.06, -0.035, 0.13), (0.08, -0.025, 0.06)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.008, 'pectoral', root=1)
        eye(b, (0.4, 0.02, side * 0.05), 0.016, side)
    cream, yellow, red, deep = '#efe7d0', '#f2c64a', '#e0503f', '#8f2a3c'

    def colour(part, c, n):
        if part == 'eye':
            return '#101214'
        if part == 'eye_ring':
            return '#f6e36a'
        if part == 'pennant':
            return red if c[1] > 0.3 else cream
        if part == 'tail':
            return deep if abs(c[1]) > 0.11 else red
        if part in ('dorsal', 'anal'):
            return red if c[0] < -0.12 else cream
        if part == 'pectoral':
            return cream
        # A yellow face, a white body, flushing to flame red at the rear.
        if c[0] > 0.36:
            return yellow
        if c[0] < -0.22:
            return red
        if c[0] < -0.06:
            return '#ef8d5a'
        return cream

    return b, colour


def parrotfish():
    b = lp.Builder()
    # The bumphead: a heavy body, a steep bulbous forehead and a fused beak of pale plates.
    body = [S(0.46, 0.06, 0.07, 0.06, -0.02), S(0.4, 0.17, 0.12, 0.1, 0.02), S(0.3, 0.24, 0.17, 0.125, 0.03),
            S(0.12, 0.22, 0.19, 0.135, 0.0), S(-0.08, 0.19, 0.17, 0.125, 0.0), S(-0.26, 0.12, 0.11, 0.085, 0.0),
            S(-0.36, 0.06, 0.055, 0.04, 0.0)]
    lp.loft(b, body, 10, 'body', nose=None, tail=(-0.4, 0.0))
    # The forehead bump: a faceted dome over the eyes.
    lp.gem(b, (0.38, 0.17, 0.0), (0.09, 0.09, 0.08), 'bump', 8, 3)
    # Fused dental plates: upper and lower beak, closed.
    for y, top in ((0.0, True), (-0.06, False)):
        lp.loft(b, [S(0.45, 0.03, 0.03, 0.055, y), S(0.53, 0.022, 0.022, 0.04, y + (0.0 if top else 0.005))], 6,
                'beak', nose=(0.55, y + 0.0))
    lp.fin(b, [(0.2, 0.2, 0.0), (0.1, 0.26, 0.0), (-0.2, 0.22, 0.0), (-0.32, 0.12, 0.0), (-0.34, 0.06, 0.0)], 0.014,
           'dorsal', root=1)
    lp.fin(b, [(-0.05, -0.16, 0.0), (-0.15, -0.22, 0.0), (-0.3, -0.13, 0.0), (-0.33, -0.05, 0.0)], 0.014, 'anal',
           root=1)
    lp.fin(b, [(-0.37, 0.05, 0.0), (-0.46, 0.15, 0.0), (-0.5, 0.17, 0.0), (-0.48, 0.0, 0.0), (-0.5, -0.17, 0.0),
               (-0.46, -0.15, 0.0), (-0.37, -0.05, 0.0)], 0.016, 'tail', root=1)
    for side in (1, -1):
        pts = [(0.17, -0.03, 0.12), (0.08, -0.05, 0.22), (0.02, -0.06, 0.22), (0.06, -0.04, 0.12)]
        lp.fin(b, pts if side > 0 else lp.mirror_z(pts), 0.012, 'pectoral', root=1)
        eye(b, (0.33, 0.07, side * 0.115), 0.022, side)
    green, pale, dark, beak = '#5d8f7d', '#a5c8a1', '#2f5a59', '#d9c79a'

    def colour(part, c, n):
        if part == 'eye':
            return '#0d1011'
        if part == 'eye_ring':
            return '#c8a24a'
        if part == 'beak':
            return beak
        if part == 'bump':
            return '#8fb79e'  # the pale forehead hump
        if part in ('dorsal', 'anal', 'tail', 'pectoral'):
            return dark
        if c[0] > 0.36 and c[1] < 0.04:
            return pale  # pale face and chin
        return pale if c[1] < -0.1 else green

    return b, colour


# ====================================================================== anchored parts (pivot space)


def horse_colour(part, c, n):
    if part == 'eye':
        return '#141a16'
    if part == 'eye_ring':
        return '#e8dc94'
    if part in ('fin', 'dorsal'):
        return '#c9c48f'
    if part == 'crown':
        return '#5f7551'
    # Ringed trunk: alternate light and olive bands, paler on the belly.
    band = int(math.floor(c[1] * 28)) % 2 == 0
    if c[1] > 0.88:
        return '#b5ba86' if band else '#8f9d6f'
    return '#a4ad7b' if band else '#7c8c62'


def horse_body():
    b = lp.Builder()
    pts = [(0, 0.3, -0.03), (0, 0.48, -0.015), (0, 0.66, -0.08), (0, 0.84, -0.1), (0, 1.0, -0.025), (0, 1.025, 0.07),
           (0, 0.985, 0.17), (0, 0.984, 0.34)]
    radii = [0.03, 0.1, 0.09, 0.05, 0.06, 0.078, 0.035, 0.024]
    lp.tube(b, pts, radii, 8, 'body')
    # A faceted crown (coronet) and a closed chest keel: solid, opaque shapes.
    lp.cone(b, (0, 1.06, 0.01), (0, 1.13, 0.0), 0.03, 5, 'crown')
    lp.fin(b, [(0, 0.55, -0.08), (0, 0.6, -0.13), (0, 0.74, -0.135), (0, 0.8, -0.1)], 0.018, 'body', root=1)
    for side in (1, -1):
        eye(b, (side * 0.074, 1.033, 0.07), 0.026, side)
    return b, horse_colour


def horse_tail():
    b = lp.Builder()
    lp.tube(b, [(0, 0, -0.03), (0, -0.15, -0.06), (0, -0.275, 0.035), (0, -0.285, 0.18), (0, -0.18, 0.25),
                (0, -0.1, 0.16), (0, -0.15, 0.095), (0, -0.2, 0.14)],
            [0.03, 0.026, 0.022, 0.019, 0.016, 0.013, 0.01, 0.006], 6, 'body')
    return b, lambda part, c, n: horse_colour(part, c + [0, 0.33, 0], n)


def horse_dorsal():
    b = lp.Builder()
    lp.fin(b, [(0, -0.11, 0.0), (0, -0.08, -0.09), (0, 0.08, -0.12), (0, 0.12, 0.0)], 0.014, 'dorsal', root=1)
    return b, horse_colour


def horse_fin():
    b = lp.Builder()
    lp.fin(b, [(0, 0, 0), (0.07, 0.02, 0), (0.085, -0.025, 0), (0.015, -0.04, 0)], 0.01, 'fin', root=1)
    return b, horse_colour


# The frogfish (creature remake): a round white body with broad orange saddles, a spiky dorsal
# crest, paddle-like feet and a fanned tail, after the owner's reference. Its parts keep the pivots
# and frames the controller poses; the reef and cave frogfish are built from these same parts
# (tools/art/lowpoly/frogfish_variants.py).
FROG_WHITE, FROG_SHADE, FROG_ORANGE, FROG_DEEP = '#efebe4', '#d3cec4', '#c8772f', '#a85d22'


def frog_saddle(c) -> bool:
    """The broad orange saddles: one over the back of the head, one across the rear body, and a
    band down the flank between them (low frequency, so they read as a few big patches)."""
    head = math.exp(-(((c[2] - 0.12) / 0.09) ** 2)) * (c[1] > 0.38)
    rear = math.exp(-(((c[2] + 0.2) / 0.08) ** 2)) * (c[1] > 0.3)
    flank = math.exp(-(((c[2] + 0.02 - 0.6 * (c[1] - 0.3)) / 0.06) ** 2)) * (abs(c[0]) > 0.16)
    return max(head, rear, flank) > 0.45


def frog_colour(part, c, n):
    if part == 'eye':
        return '#121212'
    if part == 'eye_ring':
        return '#f6f3ee'
    if part == 'mouth':
        return FROG_DEEP
    if part in ('lure', 'spike_o'):
        return FROG_ORANGE
    if part == 'spike':
        return FROG_WHITE
    if part == 'tail':
        return FROG_ORANGE if c[2] < -0.48 else FROG_WHITE
    if part == 'web':
        return FROG_WHITE if n[1] >= 0 else FROG_SHADE
    if c[1] < 0.18:
        return FROG_SHADE
    return FROG_ORANGE if frog_saddle(c) else FROG_WHITE


def frog_body():
    b = lp.Builder()
    start = len(b.verts)
    # A round, closed body: no gaps, the mouth shut.
    lp.loft(b, [S(-0.39, 0.025, 0.025, 0.025, 0.2), S(-0.25, 0.17, 0.16, 0.14, 0.24), S(-0.05, 0.27, 0.25, 0.26, 0.29),
                S(0.2, 0.23, 0.15, 0.29, 0.3), S(0.375, 0.12, 0.06, 0.18, 0.28)], 10, 'body', nose=(0.41, 0.28))
    # The closed lip line across the front.
    lp.loft(b, [S(0.33, 0.012, 0.012, 0.19, 0.25), S(0.4, 0.01, 0.01, 0.12, 0.26)], 6, 'mouth', nose=(0.415, 0.26))
    lp.fin(b, [(-0.28, 0.43, 0.0), (-0.16, 0.6, 0.0), (0.05, 0.55, 0.0), (0.19, 0.43, 0.0)], 0.03, 'body', root=1)
    # A fanned tail: a broad paddle with an orange tip.
    lp.fin(b, [(-0.36, 0.3, 0.0), (-0.47, 0.42, 0.0), (-0.55, 0.39, 0.0), (-0.58, 0.25, 0.0), (-0.54, 0.14, 0.0),
               (-0.45, 0.14, 0.0), (-0.36, 0.2, 0.0)], 0.035, 'tail', root=1)
    transform(b, start, lambda p: (-p[2], p[1], p[0]))
    # The spiky crest: a tall orange horn over the brow and two white spines behind it.
    lp.cone(b, (0.0, 0.53, 0.12), (0.0, 0.7, 0.08), 0.05, 5, 'spike_o')
    for x in (0.09, -0.09):
        lp.cone(b, (x, 0.52, 0.02), (x * 1.7, 0.67, -0.03), 0.045, 5, 'spike')
    for side in (1, -1):
        eye(b, (side * 0.245, 0.415, 0.25), 0.034, side)
    return b, frog_colour


def frog_foot():
    b = lp.Builder()
    lp.tube(b, [(0.19, 0.25, 0.035), (0.27, 0.1, 0.15), (0.37, 0.028, 0.27)], [0.05, 0.04, 0.025], 6, 'body')
    lp.fin(b, [(0.29, 0.023, 0.18), (0.41, 0.023, 0.19), (0.46, 0.023, 0.25), (0.45, 0.023, 0.36), (0.31, 0.023, 0.35)],
           0.03, 'web', root=1)
    return b, frog_colour


def frog_jaw():
    b = lp.Builder()
    start = len(b.verts)
    lp.loft(b, [S(0.15, 0.04, 0.04, 0.1, 0.23), S(0.32, 0.065, 0.065, 0.17, 0.225), S(0.41, 0.02, 0.02, 0.16, 0.25)], 10,
            'body', nose=(0.43, 0.245))
    transform(b, start, lambda p: (-p[2], p[1] - 0.31, p[0] - 0.16))
    return b, lambda part, c, n: frog_colour(part, c + [0, 0.31, 0.16], n)


def frog_lure():
    b = lp.Builder()
    lp.tube(b, [(0, 0, 0), (0, 0.12, 0.05), (0, 0.17, 0.11), (0, 0.15, 0.19)], [0.01, 0.009, 0.008, 0.008], 5, 'body')
    lp.gem(b, (0, 0.11, 0.22), (0.026, 0.024, 0.026), 'lure', 6, 3)
    return b, lambda part, c, n: FROG_ORANGE if part == 'body' else frog_colour(part, c, n)


# ====================================================================== lionfish (cave, game space)

# The cave lionfish's side profile (CaveVisitors.ts LION_PROFILE): z (+z the snout), back, belly
# and half-width in metres. Its spines and pectoral fans are posed against this profile, so the
# Blender body follows it exactly.
LION_PROFILE = [(-0.168, 0.068, 0.042, 0.004), (-0.15, 0.072, 0.036, 0.007), (-0.12, 0.082, 0.028, 0.009),
                (-0.08, 0.1, 0.018, 0.015), (-0.03, 0.118, 0.006, 0.022), (0.02, 0.126, 0.002, 0.026),
                (0.06, 0.122, 0.008, 0.026), (0.09, 0.11, 0.018, 0.022), (0.115, 0.092, 0.03, 0.015),
                (0.132, 0.074, 0.042, 0.007), (0.14, 0.062, 0.048, 0.001)]


def lion_profile(z):
    P = LION_PROFILE
    if z <= P[0][0]:
        return P[0][1:]
    for a, b in zip(P, P[1:]):
        if z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            k = t * t * (3 - 2 * t)
            return tuple(a[i] + (b[i] - a[i]) * k for i in (1, 2, 3))
    return P[-1][1:]


def lionfish():
    """Built head towards +X (builder x = game z), then turned to face +Z like the cave's fish."""
    b = lp.Builder()
    g = lambda gx, gy, gz: (gz, gy, -gx)  # noqa: E731 - game point -> builder point
    sections = []
    for z, back, belly, half in reversed(LION_PROFILE[1:-1]):
        sections.append(S(z, (back - belly) / 2, (back - belly) / 2, max(half, 0.003), (back + belly) / 2, 0.25))
    lp.loft(b, sections, 8, 'body', nose=(0.145, 0.055), tail=(-0.172, 0.055))
    # Soft dorsal, anal fin and the rounded tail: closed, solid fans.
    lp.fin(b, [g(0, 0.098, -0.075), g(0, 0.115, -0.035), g(0, 0.16, -0.06), g(0, 0.17, -0.095), g(0, 0.152, -0.125),
               g(0, 0.095, -0.14)], 0.004, 'softfin', root=1)
    lp.fin(b, [g(0, 0.024, -0.09), g(0, 0.012, -0.05), g(0, -0.035, -0.075), g(0, -0.045, -0.105),
               g(0, -0.02, -0.13), g(0, 0.03, -0.14)], 0.004, 'softfin', root=1)
    lp.fin(b, [g(0, 0.055, -0.162), g(0, 0.09, -0.17), g(0, 0.118, -0.2), g(0, 0.118, -0.235), g(0, 0.09, -0.262),
               g(0, 0.055, -0.27), g(0, 0.02, -0.262), g(0, -0.008, -0.235), g(0, -0.008, -0.2), g(0, 0.02, -0.17)],
           0.004, 'tailfin', root=1)
    lp.gem(b, (0.139, 0.056, 0.0), (0.008, 0.007, 0.012), 'lips', 6, 2)
    half = lion_profile(0.095)[2]
    for s in (1, -1):
        lp.gem(b, g(s * (half - 0.001), 0.088, 0.095), (0.012, 0.011, 0.006), 'eye_ring', 6, 2)
        lp.gem(b, g(s * (half + 0.002), 0.089, 0.096), (0.0075, 0.0075, 0.005), 'eye', 6, 2)
        # Long brow tentacles leaning out and back.
        lp.tube(b, [g(s * (half - 0.006), 0.1, 0.09), g(s * (half - 0.0), 0.12, 0.085), g(s * (half + 0.006), 0.14, 0.078)],
                [0.0028, 0.002, 0.0008], 4, 'tentacle')
        lp.cone(b, g(s * 0.01, 0.046, 0.12), g(s * 0.01, 0.034, 0.12), 0.003, 4, 'tab')
        lp.fin(b, [g(s * 0.012, 0.012, 0.045), g(s * 0.022, -0.02, 0.04), g(s * 0.034, -0.042, 0.0),
                   g(s * 0.03, -0.04, -0.035), g(s * 0.016, -0.012, -0.05)], 0.004, 'softfin', root=1)
    lp.rotate_x_to_z(b)
    maroon, fine, cream, throat = '#a5372a', '#7c2a20', '#f2e3cf', '#f6ece0'

    def colour(part, c, n):
        x, y, z = c
        if part == 'eye':
            return '#151210'
        if part in ('eye_ring', 'lips'):
            return maroon
        if part == 'tentacle':
            return maroon if int(y * 160) % 2 else cream
        if part == 'tab':
            return cream
        if part in ('softfin', 'tailfin'):
            # Spotted, translucent-looking fins drawn as solid pale fans with maroon spots.
            return maroon if (y * 97 + z * 61) % 1.0 < 0.22 else '#e9d6c0'
        # Broad maroon bars with fine ones between, slanting forward on the head.
        head = min(1.0, max(0.0, (z - 0.02) / 0.06))
        t = z * 92 + (y - 0.06) * (6 + 22 * head) + abs(x) * 12
        belly = lion_profile(z)[1]
        if y < belly + 0.012 and z > 0.0:
            return throat
        if math.sin(t) > 0.25:
            return maroon
        if abs(math.sin(t * 2 + 1.6)) > 0.94:
            return fine
        return cream

    return b, colour


# ====================================================================== moray (tube and head spaces)

# The moray's body is a tube the vertex shader bends along its path: the cross-section in x/y
# (metres), z the position along the body (0 deep in the den .. 1 at the head), exactly as the
# code tube it replaces (Moray.ts). The head and jaw are in the procedural head frame (+z towards
# the snout, Z0..Z1) and the jaw's hinge frame (MorayHead.ts).
MORAY_Z0, MORAY_Z1 = -0.12, 0.34
MORAY_HINGE = (0.0, -0.012, -0.07)


def moray_radius(u):
    return 0.009 + 0.16 * math.sin(u * math.pi * 0.5) ** 0.75


def moray_profile(u):
    snout = max(0.0, 1 - u) ** 0.35
    w = 0.17 * (1 - 0.55 * u ** 2.1) * (0.35 + 0.65 * snout)
    top = (0.15 * (1 - 0.52 * u ** 1.7) + 0.028 * math.exp(-(((u - 0.36) / 0.16) ** 2))) * (0.3 + 0.7 * snout)
    jaw = 0.085 * (1 - 0.45 * u ** 1.5) * (0.3 + 0.7 * snout)
    return w, top, jaw


def moray_skin(part, c, n, along):
    """Moray skin (creature remake, after the owner's reference): charcoal and slate grey in broad
    bands around the body, a pale grey throat, each facet a touch lighter or darker so the planes
    read, a golden eye and white teeth."""
    if part == 'eye':
        return '#0d0d0f'
    if part == 'iris':
        return '#e0a91c'
    if part == 'tooth':
        return '#f2efe8'
    if part in ('lining', 'gill'):
        return '#1c1c20'
    if part == 'nostril':
        return '#2a2b30'
    if part == 'fin':
        return '#26272c'
    # Broad dark bands, irregular in width, around a slate body.
    band = math.sin(along * 23.0 + 0.6 * math.sin(along * 7.0)) > 0.25
    # Facet variation: a stable lighter or darker step per face, from its orientation.
    step = (int((n[0] * 3.1 + n[1] * 5.3 + n[2] * 7.7) * 4) % 3) - 1
    if c[1] < -0.03:
        tones = ['#8e9096', '#9a9ca2', '#a7a9ae']  # the pale throat and belly
    elif band:
        tones = ['#1f2024', '#26272c', '#2e2f35']
    else:
        tones = ['#4d5057', '#585b62', '#64676e']
    return tones[step + 1]


def moray_tube():
    b = lp.Builder()
    us = [i / 18 for i in range(19)]
    # Built along +X (x = position along the body), turned so x becomes z below.
    lp.loft(b, [S(u, moray_radius(u) * 0.85, moray_radius(u) * 0.85, moray_radius(u)) for u in reversed(us)], 10, 'skin')
    b.verts = [np.array([-p[2], p[1], p[0]]) for p in b.verts]
    return b, lambda part, c, n: moray_skin(part, c, n, c[2])


def moray_dorsal():
    b = lp.Builder()
    us = [i / 12 for i in range(13)]
    edge = [(0.0, moray_radius(u) * 0.82 + 0.085 * math.sin(math.pi * u), u) for u in us]
    root = [(0.0, moray_radius(u) * 0.8, u) for u in reversed(us)]
    lp.fin(b, edge + root, 0.012, 'fin', root=1)
    return b, lambda part, c, n: moray_skin('fin', c, n, 0.0)


def moray_head():
    b = lp.Builder()
    us = [i / 10 for i in range(11)]
    sections = []
    for u in reversed(us):
        w, top, _ = moray_profile(u)
        sections.append(S(MORAY_Z0 + (MORAY_Z1 - MORAY_Z0) * u, top, 0.014, w, 0.0, 0.15))
    lp.loft(b, sections, 10, 'skin', nose=(MORAY_Z1 + 0.012, 0.01))
    b.verts = [np.array([-p[2], p[1], p[0]]) for p in b.verts]

    def colour(part, c, n):
        if c[1] < -0.008:
            return '#4a3934'  # the palate, facing into the gape
        return moray_skin(part, c, n, (c[2] - MORAY_Z0) / (MORAY_Z1 - MORAY_Z0))

    return b, colour


def moray_head_detail():
    b = lp.Builder()
    for side in (-1, 1):
        u = 0.58
        w, top, _ = moray_profile(u)
        z = MORAY_Z0 + (MORAY_Z1 - MORAY_Z0) * u
        cx, cy = side * w * 0.8, top * 0.62
        lp.gem(b, (cx, cy, z), (0.016, 0.021, 0.021), 'iris', 6, 3)
        lp.gem(b, (cx + side * 0.012, cy, z + 0.004), (0.008, 0.011, 0.011), 'eye', 6, 2)
        nw, ntop, _ = moray_profile(0.93)
        nz = MORAY_Z0 + (MORAY_Z1 - MORAY_Z0) * 0.93
        lp.cone(b, (side * nw * 0.55, ntop * 0.5, nz), (side * nw * 0.55, ntop * 0.62 + 0.016, nz + 0.022), 0.006, 5,
                'nostril')
        gw = moray_profile(0.08)[0]
        lp.gem(b, (side * gw * 0.95, -0.004, MORAY_Z0 + 0.04), (0.006, 0.014, 0.018), 'gill', 5, 2)
        for k in range(6):
            u = 0.3 + k * 0.11
            w = moray_profile(u)[0]
            z = MORAY_Z0 + (MORAY_Z1 - MORAY_Z0) * u
            lp.cone(b, (side * w * 0.8, -0.006, z), (side * w * 0.8, -0.026 + k * 0.001, z), 0.0055, 4, 'tooth')
    return b, lambda part, c, n: moray_skin(part, c, n, 0.0)


def moray_jaw():
    b = lp.Builder()
    us = [0.05 + 0.93 * i / 9 for i in range(10)]
    sections = []
    for u in reversed(us):
        w, _, jaw = moray_profile(u)
        sections.append(S(MORAY_Z0 + (MORAY_Z1 - MORAY_Z0) * u, 0.008, jaw, w * 0.92, 0.0, 0.2))
    lp.loft(b, sections, 10, 'skin', nose=(MORAY_Z0 + (MORAY_Z1 - MORAY_Z0) * 0.995, -0.01))
    hx, hy, hz = MORAY_HINGE
    b.verts = [np.array([-p[2] - hx, p[1] - hy, p[0] - hz]) for p in b.verts]

    def colour(part, c, n):
        if c[1] > -0.012 - MORAY_HINGE[1] + 0.004:
            return '#4a3934'  # the floor of the mouth
        return moray_skin(part, c, n, (c[2] + MORAY_HINGE[2] - MORAY_Z0) / (MORAY_Z1 - MORAY_Z0))

    return b, colour


def moray_jaw_detail():
    b = lp.Builder()
    hx, hy, hz = MORAY_HINGE
    for side in (-1, 1):
        for k in range(6):
            u = 0.3 + k * 0.11
            w = moray_profile(u)[0]
            z = MORAY_Z0 + (MORAY_Z1 - MORAY_Z0) * u
            lp.cone(b, (side * w * 0.72 - hx, 0.004 - hy, z - hz), (side * w * 0.72 - hx, 0.022 - hy, z - hz), 0.005, 4,
                    'tooth')
    return b, lambda part, c, n: moray_skin(part, c, n, 0.0)


CORE = [('firefishGoby', firefish), ('parrotfish', parrotfish)]
ANCHORED = [('HorseBody', horse_body), ('HorseTail', horse_tail), ('HorseDorsal', horse_dorsal),
            ('HorseLeftFin', horse_fin), ('HorseRightFin', horse_fin), ('FrogBody', frog_body),
            ('FrogFoot', frog_foot), ('FrogJaw', frog_jaw), ('FrogLure', frog_lure)]
LION = [('lionfish', lionfish)]
MORAY = [('morayTube', moray_tube), ('morayDorsal', moray_dorsal), ('morayHead', moray_head),
         ('morayHeadDetail', moray_head_detail), ('morayJaw', moray_jaw), ('morayJawDetail', moray_jaw_detail)]


def extent(b: lp.Builder) -> float:
    p = np.array(b.verts)
    return float(np.max(p.max(0) - p.min(0)))


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('FishAnchored_Root', None)
    bpy.context.collection.objects.link(root)
    out = {}
    for i, (name, builder) in enumerate(CORE + ANCHORED + LION + MORAY):
        b, colour = builder()
        # Kept at their authored size: normalized for the core fish, metres in pivot space for the
        # anchored parts (the controllers' coordinates).
        obj, _ = lp.build_object(name, b, colour, extent(b), root, lp.material(f'{name}_LowPoly'))
        pos, rgb = lp.triangles(obj)
        out[name] = {'position': pos, 'color': rgb}
        obj.location.x = i * 1.4
        print(f'{name}: {len(pos) // 9} triangles')
    (HERE / 'sources').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'fish-anchored.blend'), compress=True)
    target = ROOT / 'src/fish/lowPoly/blender/fishMeshes.ts'
    target.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        '// Generated by tools/art/lowpoly/fish_anchored.py from its Blender source',
        '// (tools/art/lowpoly/sources/fish-anchored.blend). Do not edit by hand.',
        "import type { BlenderMesh } from '../../../creatures/lowPoly/blender/smallMeshes';",
        '/** Core fish rest meshes in normalized units (length 1, head towards +X). */',
        'export const BLENDER_CORE_FISH_MESHES = {',
    ]
    for name, _ in CORE:
        d = out[name]
        lines.append(f'  {name}: {{ position: {json.dumps(d["position"])}, color: {json.dumps(d["color"])} }},')
    lines.append('} as const satisfies Record<string, BlenderMesh>;')
    lines.append('/** Seahorse and frogfish parts in their pivots\' coordinates (metres, face towards +Z). */')
    lines.append('export const BLENDER_ANCHORED_MESHES = {')
    for name, _ in ANCHORED:
        d = out[name]
        lines.append(f'  {name}: {{ position: {json.dumps(d["position"])}, color: {json.dumps(d["color"])} }},')
    lines.append('} as const satisfies Record<string, BlenderMesh>;')
    lines.append('/** The cave lionfish body, facing +Z with its belly at y 0 (metres). */')
    lines.append('export const BLENDER_LION_MESHES = {')
    for name, _ in LION:
        d = out[name]
        lines.append(f'  {name}: {{ position: {json.dumps(d["position"])}, color: {json.dumps(d["color"])} }},')
    lines.append('} as const satisfies Record<string, BlenderMesh>;')
    lines.append('/** The moray: its tube and dorsal fin in tube space (z 0..1 along the body), its head in')
    lines.append(' * the head frame and its jaw in the hinge frame (metres). */')
    lines.append('export const BLENDER_MORAY_MESHES = {')
    for name, _ in MORAY:
        d = out[name]
        lines.append(f'  {name}: {{ position: {json.dumps(d["position"])}, color: {json.dumps(d["color"])} }},')
    lines.append('} as const satisfies Record<string, BlenderMesh>;')
    target.write_text('\n'.join(lines) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    build()
