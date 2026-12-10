"""Pass 110: ten new shipwreck creatures (and the remora that also rides the big animals of other
worlds), authored in Blender in the same low-poly, vertex-coloured style as the wreck minis.

    python3 tools/art/pass110/wreck_extras.py      (needs the `bpy` module, Blender 4.2+)

+Y up, +Z forward (head), metres, at the animal's own size. One mesh and one vertex-colour
material per animal. Every pose is a deformation of the same rest mesh, exported as shape keys:

* `Stroke_Left` / `Stroke_Right`: the swimming stroke (a body wave, the ray's and cuttlefish's fin
  ripple, the sea star's arm curl, the anemone's sway), played as a sine by the runtime.
* Extras per animal: `Retract` (anemone), `Retreat` (conger, mantis shrimp), `Strike` (mantis),
  `Flare` (scorpionfish), `Settle` (ray).

Writes public/assets/models/creatures/wreck-extras.glb and tools/art/pass110/wreck-extras.blend.
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / 'v07'), str(HERE.parent / 'pass100'), str(HERE.parent / 'pass101')]
import cozy_art as ca  # noqa: E402
from rare_minis import Part, blob, hexc, tube, vertex_material  # noqa: E402
from reef_minis import welded  # noqa: E402

TAU = math.pi * 2


def fin(p: Part, points, colour) -> None:
    """A flat fin from an outline fan (first point is the root), drawn on both sides. The two sides
    sit a hair apart, so flat-shaded renders never see coincident opposite faces."""
    pts = np.asarray(points, float)
    n = len(pts)
    normal = np.cross(pts[1] - pts[0], pts[-1] - pts[0])
    normal = normal / (np.linalg.norm(normal) or 1) * 0.0008
    faces = [(0, j, j + 1) for j in range(1, n - 1)]
    p.add(pts + normal, faces, np.zeros((n, 2)), np.tile(colour, (n, 1)))
    p.add(pts - normal, [(0, j + 1, j) for j in range(1, n - 1)], np.zeros((n, 2)), np.tile(colour, (n, 1)))


def body(p: Part, length: float, profile, colour, *, seg=12, flat=1.0, wide=1.0, z0=None, y=0.0, n=24):
    """A fish body along +Z: `profile(t)` gives (height radius, width radius) at t in 0..1."""
    z0 = -length / 2 if z0 is None else z0
    ts = np.linspace(0, 1, n)
    path = np.array([[0, y, z0 + length * t] for t in ts])
    r = np.array([profile(t) for t in ts])
    tube(p, path, r[:, 1] * wide, colour, seg=seg, ry=r[:, 0] * flat)
    return path, r


def blunt(t: float, peak: float, nose: float = 0.12, tail: float = 0.03) -> float:
    """A fish-body radius: thin at the tail, full through the body, rounding off at a blunt nose."""
    body_ = math.sin(math.pi * min(1.0, t * 0.62 + 0.04)) ** 0.75 if t < 0.8 else 1.0
    if t > 1 - nose:
        body_ *= math.sqrt(max(0.0, 1 - ((t - (1 - nose)) / nose) ** 2)) * 0.85 + 0.15
    return tail * peak + (1 - tail) * peak * body_


# ------------------------------------------------------------------ the animals


def anemone() -> Part:
    """Plumose anemone, in the game's faceted style: a seven-sided cream column, a flared collar and
    a crown of five lobes, each a bunch of chunky tentacle cones, peach at the root to white tips."""
    p = Part()
    cream, peach, white = hexc(0xe9dcc4), hexc(0xf2b48a), hexc(0xfbf4e8)
    ts = np.linspace(0, 1, 5)
    path = np.array([[0.008 * math.sin(t * 2.5), 0.24 * t, 0] for t in ts])
    r = np.array([0.062, 0.05, 0.044, 0.05, 0.064])
    tube(p, path, r, lambda t, j, q: cream * (0.88 + 0.1 * (j % 2)), seg=7)
    top = path[-1]
    tube(p, np.array([top - [0, 0.02, 0], top + [0, 0.025, 0]]), np.array([0.064, 0.13]),
         lambda t, j, q: peach * (0.9 + 0.1 * (j % 2)), seg=9)
    rim = top + [0, 0.025, 0]
    for lobe in range(5):
        a0 = lobe * TAU / 5 + 0.3
        for k in range(12):
            a = a0 + (k - 5.5) * 0.1
            ring = 0.03 + 0.035 * (k % 3) + 0.01 * math.sin(lobe)
            base = rim + [math.cos(a) * ring, 0.004 * (k % 3), math.sin(a) * ring]
            spread = 0.5 + 0.55 * (k % 3)
            out = np.array([math.cos(a) * spread, 1.0, math.sin(a) * spread])
            out /= np.linalg.norm(out)
            length = 0.065 + 0.02 * math.sin(k * 1.9 + lobe)
            mid = base + out * length * 0.55 + [0, 0.012, 0]
            # The tips curl outward, so each lobe reads as a soft, frilly mound.
            tip = base + out * length + np.array([math.cos(a), -0.6, math.sin(a)]) * 0.018

            def shade(t, j, q):
                return (peach * (1 - t) + white * t) * (0.9 + 0.1 * (j % 2))
            tube(p, np.array([base, mid, tip]), np.array([0.013, 0.009, 0.0015]), shade, seg=5)
    for k in range(5):
        a = k * TAU / 5
        base = rim + [math.cos(a) * 0.012, 0, math.sin(a) * 0.012]
        tip = base + [math.cos(a) * 0.02, 0.06, math.sin(a) * 0.02]
        tube(p, np.array([base, (base + tip) / 2, tip]), np.array([0.016, 0.011, 0.002]),
             lambda t, j, q: peach * (1 - t) + white * t, seg=5)
    return p


def sea_star() -> Part:
    """Sunflower sea star, faceted: a low ten-sided disc and twenty tapering five-sided arms, plum
    at the centre to orange at the tips, each arm with a pale band and a raised ridge of facets."""
    p = Part()
    plum, rose, orange, pale = hexc(0x7d3f78), hexc(0xb65a6e), hexc(0xec7d34), hexc(0xf4b36a)
    blob(p, [0, 0.024, 0], [0.12, 0.032, 0.12], lambda d, q: plum * (0.88 + 0.12 * (int(q[0] * 60) % 2)),
         seg=10, rings=3)
    for k in range(20):
        a = k * TAU / 20 + 0.07 * math.sin(k * 2.3)
        d = np.array([math.cos(a), 0, math.sin(a)])
        length = 0.17 + 0.02 * math.sin(k * 1.7)
        ts = np.linspace(0, 1, 5)
        # Arms rest on the deck, rising a little from the disc and lifting at the tip.
        path = np.array([d * (0.08 + length * t) + [0, 0.022 - 0.014 * t + 0.012 * t ** 3, 0] for t in ts])
        # Broad, soft arms with rounded tips, not spines.
        r = 0.034 * (1 - 0.55 * ts ** 1.5) * np.minimum(1, 4 * (1 - ts) + 0.25)

        def arm(t, j, q):
            base = rose * (1 - t) + orange * t if t < 0.66 else pale
            return base * (0.86 + 0.14 * (j % 2))
        tube(p, path, r, arm, seg=5, ry=r * 0.6)
    return p


def scorpionfish() -> Part:
    """Scorpionfish (weedy-scorpionfish look), faceted: a deep, side-flattened red body with pale
    spots, a tall ragged sail of a dorsal fin, big hanging fan pectorals, a ragged tail fan, a pale
    lip, a gold-ringed eye and branching tassels on the snout and brow."""
    p = Part()
    red, deep, pale, lip = hexc(0xd8361f), hexc(0x9a1f14), hexc(0xf4c9a8), hexc(0xf0b4a4)

    def skin(*a):
        q = a[-1]
        v = math.sin(q[2] * 140 + q[1] * 60) * math.sin(q[1] * 120 - q[0] * 40)
        return red * (1.06 if q[1] > 0.09 else 0.94)

    def prof(t):
        h = blunt(t, 0.085, nose=0.3, tail=0.18)
        return (h, h * 0.55)
    body(p, 0.34, prof, skin, seg=7, y=0.09, n=9)
    nose = np.array([0, 0.075, 0.17])
    # Pale spots, scattered over both flanks.
    for k in range(16):
        z = -0.12 + 0.24 * ((k * 0.618 + 0.1) % 1)
        t = (z + 0.17) / 0.34
        h = prof(t)
        y = 0.09 + h[0] * (0.65 * (2 * ((k * 0.7548 + 0.31) * 7 % 1) - 1))
        x = h[1] * math.sqrt(max(0.05, 1 - ((y - 0.09) / h[0]) ** 2)) * 0.98
        for s in (-1, 1):
            blob(p, [s * x, y, z], [0.0025, 0.007, 0.008], pale, seg=5, rings=2)
    fin(p, [nose + [0, -0.02, -0.03], nose + [0.02, -0.03, 0.0], nose + [0, -0.038, 0.012],
            nose + [-0.02, -0.03, 0.0]], lip)
    for s in (-1, 1):
        eye = np.array([s * 0.042, 0.125, 0.11])
        blob(p, eye, [0.006, 0.019, 0.019], hexc(0xe2a23a), seg=8, rings=3)
        blob(p, eye + [s * 0.004, 0, 0], [0.004, 0.012, 0.012], hexc(0x161010), seg=8, rings=3)
        # Big fan pectorals, hanging down and back, with a ragged spiny edge.
        root = np.array([s * 0.045, 0.07, 0.05])
        edge = [root + [s * (0.045 + 0.02 * math.sin(a)), -0.11 * math.cos(a) + 0.01,
                        -0.1 * math.sin(a) + 0.01] * np.array([1, 1, 1]) + (
                    [0, -0.012, -0.006] if k % 2 else [0, 0, 0]) for k, a in enumerate(np.linspace(0.05, 2.4, 11))]
        fin(p, [root] + edge, deep)
        fin(p, [[s * 0.02, 0.045, 0.06], [s * 0.04, -0.005, 0.07], [s * 0.035, 0.0, 0.03]], deep)
    # The tall, ragged dorsal sail: spine tips standing proud of the webbing, then a soft lobe.
    # Built panel by panel (spine to spine), so no fan triangles cross one another.
    zs = np.linspace(0.095, -0.07, 10)
    # Spine tips alternate high and low, a ragged crest.
    tops = [0.25 - 0.06 * (k / 9) ** 1.4 - 0.035 * (k % 2) for k in range(10)]
    def base(z):
        return 0.09 + prof((z + 0.17) / 0.34)[0] * 0.92
    for k in range(9):
        z0, z1 = zs[k], zs[k + 1]
        fin(p, [[0, base(z0), z0], [0, tops[k], z0], [0, tops[k + 1], z1], [0, base(z1), z1]], deep)
    fin(p, [[0, base(-0.07), -0.07], [0, tops[-1], -0.07], [0, 0.19, -0.1], [0, 0.16, -0.125],
            [0, base(-0.125), -0.125]], deep)
    # Tail fan and anal fin, ragged.
    tail = [[0, 0.09, -0.15]] + [[0, 0.09 + 0.075 * math.sin(a), -0.15 - 0.085 * math.cos(a) * (0.85 if k % 2 else 1)]
                                  for k, a in enumerate(np.linspace(-1.35, 1.35, 9))]
    fin(p, tail, deep)
    fin(p, [[0, 0.03, -0.04], [0, -0.03, -0.06], [0, -0.01, -0.09], [0, -0.035, -0.11], [0, 0.03, -0.12]], deep)
    # Branching tassels on the snout, chin and over the eyes.
    def tassel(base, d, n=3):
        d = np.asarray(d, float)
        tip = base + d
        tube(p, np.array([base, tip]), np.array([0.005, 0.0015]), lambda t, j, q: red * (1 - t) + pale * t, seg=4)
        for k in range(n):
            b = base + d * (0.45 + 0.2 * k)
            side = np.array([0.4 * (-1) ** k, 0.5, 0.3 * (-1) ** (k + 1)]) * np.linalg.norm(d) * 0.5
            tube(p, np.array([b, b + side]), np.array([0.003, 0.001]), lambda t, j, q: red * (1 - t) + pale * t,
                 seg=4)
    for s in (-1, 1):
        tassel(np.array([s * 0.03, 0.14, 0.115]), [s * 0.02, 0.06, 0.015])
        tassel(np.array([s * 0.015, 0.095, 0.17]), [s * 0.015, 0.035, 0.035], n=2)
        tassel(np.array([s * 0.02, 0.045, 0.15]), [s * 0.02, -0.035, 0.02], n=2)
    return p


def tiger_shark() -> Part:
    """Tiger shark, faceted like the hammerhead: a six-sided body with a broad, blunt square snout,
    grey-brown back crossed by dark tiger bars, a pale belly, swept-back blade fins, a tall first
    dorsal and a long upper tail lobe."""
    p = Part()
    back, bar, belly = hexc(0x7a7566), hexc(0x4a463c), hexc(0xd6d2c2)

    def skin(*a):
        q = a[-1]
        if q[1] < 0.42:
            return belly
        return bar if (math.sin(q[2] * 7.5 + 0.6) > 0.45 and -1.5 < q[2] < 1.2) else back

    def prof(t):
        # Slim at the tail stock, deepest behind the head, then a broad blunt snout.
        if t < 0.62:
            h = 0.06 + 0.36 * math.sin(math.pi / 2 * t / 0.62) ** 1.3
        else:
            # The head narrows into a short, broad, rounded snout, flattened top to bottom.
            u = (t - 0.62) / 0.38
            h = 0.42 * (1 - 0.18 * u ** 1.5) if u < 0.8 else 0.42 * 0.86 * math.sqrt(max(0.0, 1 - ((u - 0.8) / 0.2) ** 2)) * 0.8 + 0.42 * 0.86 * 0.2
            return (h * (0.92 - 0.3 * u), h * 1.05)
        return (h * 0.92, h * 1.05)
    body(p, 3.6, prof, skin, seg=6, y=0.5, n=16, z0=-1.9)
    fins = hexc(0x6a6556)
    for s in (-1, 1):
        blob(p, [s * 0.32, 0.56, 1.3], [0.035, 0.035, 0.035], hexc(0x141516), seg=5, rings=3)
        # Long, swept-back pectoral blades and small pelvic fins.
        fin(p, [[s * 0.3, 0.38, 0.95], [s * 1.05, 0.05, 0.35], [s * 0.98, 0.08, 0.22], [s * 0.32, 0.36, 0.5]], fins)
        fin(p, [[s * 0.16, 0.3, -0.7], [s * 0.42, 0.16, -0.95], [s * 0.16, 0.3, -0.98]], fins)
    # A tall, back-curved first dorsal, a small second dorsal and anal fin.
    fin(p, [[0, 0.82, 0.5], [0, 1.25, 0.2], [0, 1.45, -0.12], [0, 1.3, -0.08], [0, 0.82, -0.15]], fins)
    fin(p, [[0, 0.62, -0.92], [0, 0.82, -1.08], [0, 0.6, -1.14]], fins)
    fin(p, [[0, 0.32, -1.0], [0, 0.12, -1.18], [0, 0.32, -1.2]], fins)
    # The tail: a long, sharp upper lobe and a shorter lower one.
    fin(p, [[0, 0.52, -1.75], [0, 1.3, -2.45], [0, 1.22, -2.6], [0, 0.82, -2.25], [0, 0.5, -2.05],
            [0, 0.08, -2.25], [0, 0.18, -2.05], [0, 0.44, -1.82]], fins)
    return p


def batfish() -> Part:
    """Batfish (teira), faceted: a tall, flat, round-fronted silver body with two crisp black
    bands (through the eye and behind the head), very tall swept dorsal and anal fins, long
    yellow pelvic fins and a pale tail."""
    p = Part()
    silver, band, fins, yellow = hexc(0xd3d6d0), hexc(0x2a2b2f), hexc(0xb9bcb6), hexc(0xd9b84a)

    def skin(*a):
        q = a[-1]
        return silver * (1.04 if q[1] > 0.2 else 0.94)

    def prof(t):
        h = 0.02 + 0.11 * math.sin(math.pi * min(1, t * 0.9 + 0.08)) ** 0.5
        return (h, 0.012 + 0.024 * math.sin(math.pi * t) ** 0.7)
    body(p, 0.27, prof, skin, seg=6, y=0.2, n=10, z0=-0.13)
    # Two crisp black bands: thin shells a hair proud of the body, so their edges stay sharp.
    for z0, z1 in ((0.098, 0.134), (-0.018, 0.024)):
        def shell(t, z0=z0, z1=z1):
            h, w = prof((z0 + (z1 - z0) * t + 0.13) / 0.27)
            return (h * 1.02, w * 1.06)
        body(p, z1 - z0, shell, band, seg=6, y=0.2, n=3, z0=z0)
    for s in (-1, 1):
        blob(p, [s * 0.022, 0.24, 0.115], [0.005, 0.01, 0.01], hexc(0x141516), seg=6, rings=3)
        fin(p, [[s * 0.025, 0.19, 0.06], [s * 0.06, 0.17, 0.0], [s * 0.05, 0.15, 0.03]], fins)
        fin(p, [[s * 0.008, 0.11, 0.07], [s * 0.018, -0.07, 0.0], [s * 0.012, -0.06, 0.035]], yellow)
    # Tall dorsal and anal fins, swept back to sharp tips, dark-edged.
    # Their bases run along the back and belly, so fins and body read as one tall triangle.
    dark = hexc(0x6f7270)
    fin(p, [[0, 0.3, 0.07], [0, 0.38, 0.02], [0, 0.44, -0.07], [0, 0.4, -0.09], [0, 0.25, -0.1], [0, 0.31, -0.02]], dark)
    fin(p, [[0, 0.1, 0.05], [0, 0.02, 0.0], [0, -0.04, -0.07], [0, 0.0, -0.09], [0, 0.15, -0.1], [0, 0.09, -0.02]], dark)
    fin(p, [[0, 0.2, -0.12], [0, 0.27, -0.19], [0, 0.2, -0.17], [0, 0.13, -0.19]], hexc(0xe2e3dc))
    return p

def cuttlefish() -> Part:
    """Broadclub cuttlefish, faceted: a broad, flattened seven-sided mantle in warm brown with
    crisp cream patches, a wavy cream fin skirt, a short head with big gold eyes and a bundle of
    eight pointed arms."""
    p = Part()
    brown, dark, cream, arm = hexc(0x86603f), hexc(0x5a4030), hexc(0xe8d6b2), hexc(0xa47a55)

    def mantle(t):
        # Broad and flat, as a cuttlefish's mantle is.
        return (0.013 + 0.027 * math.sin(math.pi * t) ** 0.6, 0.02 + 0.075 * math.sin(math.pi * t) ** 0.5)
    body(p, 0.3, mantle, lambda *a: brown if a[-1][1] > 0.075 else brown * 1.15, seg=7, y=0.08, n=8, z0=-0.2)
    # Crisp cream saddle patches and dark flecks over the back.
    for k, (z, x, sz) in enumerate([(0.05, 0.0, 0.02), (-0.02, -0.03, 0.016), (-0.02, 0.03, 0.016),
                                    (-0.09, 0.0, 0.018), (0.0, 0.0, 0.012), (-0.14, -0.02, 0.012),
                                    (-0.14, 0.02, 0.012)]):
        h, w = mantle((z + 0.2) / 0.3)
        y = 0.08 + h * math.sqrt(max(0.0, 1 - (x / w) ** 2)) * 0.97
        blob(p, [x, y, z], [sz, 0.004, sz * 1.3], cream if k < 4 else dark, seg=6, rings=2)
    # The fin skirt: a wavy ribbon round each side, built panel by panel.
    for s in (-1, 1):
        ts = np.linspace(0.05, 0.95, 9)
        for a, b in zip(ts[:-1], ts[1:]):
            za, zb = -0.2 + 0.3 * a, -0.2 + 0.3 * b
            wa, wb = mantle(a)[1], mantle(b)[1]
            fin(p, [[s * (wa - 0.004), 0.08, za], [s * (wa + 0.028), 0.077 + 0.006 * math.sin(a * 20), za],
                    [s * (wb + 0.028), 0.077 + 0.006 * math.sin(b * 20), zb], [s * (wb - 0.004), 0.08, zb]], cream)
    blob(p, [0, 0.08, 0.125], [0.046, 0.03, 0.05], lambda *a: brown * 1.05, seg=7, rings=4)
    for s in (-1, 1):
        blob(p, [s * 0.044, 0.093, 0.13], [0.014, 0.016, 0.016], hexc(0xdcc06a), seg=6, rings=3)
        blob(p, [s * 0.054, 0.093, 0.13], [0.004, 0.006, 0.01], hexc(0x161412), seg=5, rings=3)
    for k in range(8):
        a = k * TAU / 8
        b = np.array([math.cos(a) * 0.024, 0.08 + math.sin(a) * 0.019, 0.165])
        tip = b + [math.cos(a) * 0.014, math.sin(a) * 0.01 - 0.008, 0.075 + 0.012 * (k % 2)]
        tube(p, np.array([b, (b + tip) / 2, tip]), np.array([0.009, 0.006, 0.0012]),
             lambda t, j, q: arm * (1 - 0.3 * t) + cream * 0.3 * t, seg=4)
    return p


def conger() -> Part:
    """Conger eel, faceted: a long six-sided grey body with a pale belly that thickens into a
    broad head and blunt snout, a heavy pale jaw, gold eyes, small pectorals and a continuous
    dark-edged dorsal fin running back to a pointed tail."""
    p = Part()
    grey, pale, edge = hexc(0x5d605c), hexc(0xcfccbd), hexc(0x2e312f)
    ts = np.linspace(0, 1, 14)
    path = np.array([[0.03 * math.sin(t * 6), 0.06, -0.7 + 1.29 * t] for t in ts])

    def radius(t):
        r = 0.004 + 0.046 * math.sin(t * math.pi * 0.6) ** 0.7
        # A broad, heavy head (wider than deep), then a short rounded snout.
        r *= 1 + 0.28 * math.exp(-((t - 0.84) / 0.07) ** 2)
        if t > 0.92:
            r *= 0.45 + 0.55 * math.sqrt(max(0.0, 1 - ((t - 0.92) / 0.08) ** 2))
        return r

    ts = np.concatenate([np.linspace(0, 0.9, 12), [0.94, 0.97, 0.99, 1.0]])
    path = np.array([[0.03 * math.sin(t * 6), 0.06, -0.7 + 1.29 * t] for t in ts])
    r = np.array([radius(t) for t in ts])
    wide = np.array([1.08 + 0.3 * math.exp(-((t - 0.86) / 0.08) ** 2) for t in ts])
    tube(p, path, r * wide, lambda *a: pale if a[-1][1] < 0.046 else grey, seg=6, ry=r)
    head = path[-1]
    fin(p, [head + [0, -0.03, -0.09], head + [0.032, -0.03, -0.03], head + [0, -0.036, 0.015],
            head + [-0.032, -0.03, -0.03]], pale)
    for s in (-1, 1):
        re = radius(0.88)
        eye = np.array([0.03 * math.sin(0.88 * 6) + s * re * 1.1, 0.06 + re * 0.6, -0.7 + 1.29 * 0.88])
        blob(p, eye, [0.006, 0.011, 0.011], hexc(0xcbb36a), seg=6, rings=3)
        blob(p, eye + [s * 0.004, 0, 0.001], [0.004, 0.006, 0.006], hexc(0x101212), seg=5, rings=3)
        c = path[-4] + [s * 0.045, -0.005, 0]
        fin(p, [c, c + [s * 0.05, 0.015, -0.03], c + [s * 0.045, -0.02, -0.055], c + [s * 0.005, -0.012, -0.04]],
            hexc(0x7d7f78))
    # The dorsal fin: panel by panel along the back, growing from behind the head to the tail.
    for k in range(2, len(ts) - 4):
        a, b = path[k], path[k + 1]
        ha, hb = 0.03 * min(1, (len(ts) - 4 - k) / 4), 0.03 * min(1, (len(ts) - 5 - k) / 4)
        fin(p, [a + [0, r[k] * 1.0, 0], a + [0, r[k] + max(ha, 0.006), 0], b + [0, r[k + 1] + max(hb, 0.006), 0],
                b + [0, r[k + 1] * 1.0, 0]], edge)
    return p


def mantis() -> Part:
    """Peacock mantis shrimp, faceted: a body of crisp alternating green segments, a spotted
    carapace, blue eyes on stalks, chunky red-orange clubs folded under the head, orange legs and
    antennae, and a tail fan in orange and blue."""
    p = Part()
    green, deep, spot, orange, club, blue = (hexc(0x4a9a4e), hexc(0x2c6b3d), hexc(0xa6d36a), hexc(0xef8a3a),
                                             hexc(0xe0472a), hexc(0x3a72d0))
    # Eight body segments, each its own short six-sided shell, so the bands stay sharp.
    for k in range(8):
        z0 = -0.095 + k * 0.021
        r0 = 0.012 + 0.011 * math.sin((k / 8) * math.pi * 0.9 + 0.2)
        r1 = 0.012 + 0.011 * math.sin(((k + 1) / 8) * math.pi * 0.9 + 0.2)
        col = green if k % 2 == 0 else deep
        tube(p, np.array([[0, 0.022, z0], [0, 0.023, z0 + 0.023]]), np.array([r0, r1]),
             lambda t, j, q, c=col: c * (0.85 if q[1] < 0.016 else 1.0), seg=6, ry=np.array([r0, r1]) * 0.72)
    carapace = np.array([0, 0.027, 0.085])
    blob(p, carapace, [0.022, 0.017, 0.026], green, seg=7, rings=4)
    for x, z in ((-0.01, 0.08), (0.01, 0.09), (0.0, 0.07), (-0.012, 0.095), (0.012, 0.075)):
        blob(p, [x, 0.043, z], [0.0035, 0.0015, 0.0035], spot, seg=5, rings=2)
    for s in (-1, 1):
        tube(p, np.array([[s * 0.006, 0.035, 0.105], [s * 0.012, 0.052, 0.118]]), 0.0028, green, seg=4)
        blob(p, [s * 0.013, 0.056, 0.12], [0.0065, 0.0065, 0.0065], hexc(0x3e9ad8), seg=6, rings=3)
        blob(p, [s * 0.015, 0.057, 0.125], [0.003, 0.003, 0.003], hexc(0x1d2440), seg=5, rings=2)
        # The club: a stout arm and a chunky red-orange hammer folded under the head.
        a = np.array([s * 0.014, 0.018, 0.1])
        b = a + [s * 0.012, 0.008, 0.014]
        tube(p, np.array([a, b]), 0.0045, deep, seg=5)
        # Folded: the hammer tucks forward and down beside the head, not hanging below it.
        tube(p, np.array([b, b + [s * 0.002, -0.011, 0.018]]), np.array([0.0065, 0.0055]), club, seg=5)
        for k in range(4):
            z = 0.05 - k * 0.016
            tube(p, np.array([[s * 0.018, 0.016, z], [s * 0.028, 0.006, z + 0.004], [s * 0.032, 0.0, z]]),
                 np.array([0.0025, 0.002, 0.001]), orange, seg=4)
        tube(p, np.array([[s * 0.01, 0.03, 0.105], [s * 0.03, 0.045, 0.14], [s * 0.045, 0.04, 0.16]]),
             np.array([0.0018, 0.0012, 0.0005]), hexc(0xee7a52), seg=4)
        fin(p, [[s * 0.008, 0.03, 0.11], [s * 0.026, 0.036, 0.13], [s * 0.016, 0.03, 0.135]], orange)
    # Tail fan: orange centre plate, blue outer blades.
    fin(p, [[0, 0.02, -0.095], [-0.012, 0.017, -0.135], [0.012, 0.017, -0.135]], orange)
    for s in (-1, 1):
        fin(p, [[s * 0.006, 0.02, -0.095], [s * 0.034, 0.015, -0.122], [s * 0.016, 0.016, -0.137]], blue)
    return p


def ribbontail() -> Part:
    """Bluespotted ribbontail ray, faceted: a domed disc with a rounded snout, pointed wing tips that
    droop at the edges, a raised head ridge with bulging eyes, crisp electric-blue spots on olive
    tan, a pale belly, small pelvic lobes, and a long whip tail with blue side stripes."""
    p = Part()
    tan, dark, belly, blue = hexc(0xa8874a), hexc(0x8f7240), hexc(0xe8e1d0), hexc(0x2f9cf0)
    rng = np.random.default_rng(11)
    # Outline radius by angle from the snout (+Z): rounded front, pointed wing tips, short rear.
    ctrl_a = np.radians([0, 35, 70, 98, 125, 155, 180])
    ctrl_r = np.array([0.108, 0.114, 0.128, 0.158, 0.092, 0.07, 0.064])

    def outline(ang):
        ang = abs((ang + math.pi) % TAU - math.pi)
        return float(np.interp(ang, ctrl_a, ctrl_r))

    def top(f, ang):
        """Back height at fraction f of the way to the rim: domed, a head ridge, drooping edges."""
        head = 0.012 * math.exp(-((f - 0.45) / 0.2) ** 2) * max(0.0, math.cos(ang)) ** 2
        return 0.006 + 0.026 * (1 - f ** 1.4) + head

    fr = [0.0, 0.3, 0.55, 0.78, 1.0]
    na = 20
    angs = [k / na * TAU for k in range(na)]

    def surf(height, colour, lift, flip):
        pts, cols = [], []
        for i, f in enumerate(fr):
            for ang in (angs if i else [0.0]):
                r = outline(ang) * f
                jit = rng.uniform(-0.0012, 0.0012) if 0 < i < len(fr) - 1 else 0.0
                pts.append([r * math.sin(ang), height(f, ang) + jit * lift, r * math.cos(ang)])
                cols.append(colour(f, ang))
        faces = []
        for k in range(na):
            faces.append((0, 1 + k, 1 + (k + 1) % na))
        for i in range(1, len(fr) - 1):
            b0, b1 = 1 + (i - 1) * na, 1 + i * na
            for k in range(na):
                k1 = (k + 1) % na
                faces += [(b0 + k, b1 + k, b1 + k1), (b0 + k, b1 + k1, b0 + k1)]
        if flip:
            faces = [(x, z, y) for x, y, z in faces]
        p.add(np.array(pts), faces, np.zeros((len(pts), 2)), np.array(cols))

    surf(top, lambda f, ang: dark if f > 0.9 else tan, 1.0, True)
    surf(lambda f, ang: 0.0058 - 0.003 * (1 - f) ** 2, lambda f, ang: belly, 0.0, False)

    def back(x, z):
        ang = math.atan2(x, z)
        f = math.hypot(x, z) / outline(ang)
        return f, ang, top(min(f, 1.0), ang)

    for x in np.arange(-0.12, 0.121, 0.03):
        for z in np.arange(-0.07, 0.111, 0.03):
            x1, z1 = x + rng.uniform(-0.008, 0.008), z + rng.uniform(-0.008, 0.008)
            f, ang, y = back(x1, z1)
            if f > 0.85 or (abs(x1) < 0.04 and 0.02 < z1 < 0.08):
                continue
            r = rng.uniform(0.0055, 0.0085)
            blob(p, [x1, y + 0.0016, z1], [r, 0.0012, r], blue, seg=6, rings=2)
    for s in (-1, 1):
        _, _, y = back(s * 0.025, 0.05)
        blob(p, [s * 0.025, y + 0.001, 0.05], [0.011, 0.008, 0.012], tan, seg=7, rings=4)
        blob(p, [s * 0.031, y + 0.005, 0.055], [0.005, 0.0045, 0.0055], hexc(0x141414), seg=6, rings=3)
        # Pelvic lobes tucked beside the tail root.
        fin(p, [[s * 0.02, 0.008, -0.06], [s * 0.045, 0.006, -0.08], [s * 0.022, 0.007, -0.095]], tan)
    ts = np.linspace(0, 1, 8)
    path = np.array([[0.0, 0.011 + 0.004 * t, -0.06 - 0.29 * t] for t in ts])
    rad = 0.012 * (1 - 0.92 * ts ** 0.8)
    tube(p, path, rad, tan, seg=5, ry=rad * 0.8)
    for s in (-1, 1):
        tube(p, path[1:6] + [[s * r * 0.9, 0.001, 0] for r in rad[1:6]], rad[1:6] * 0.3, blue, seg=4)
    fin(p, [[0, 0.01, -0.17], [0, 0.0, -0.21], [0, 0.009, -0.28]], blue)
    return p


def remora() -> Part:
    """Remora, faceted: a slender six-sided grey body with a pale belly, a crisp dark side stripe
    edged in pale, a flat head carrying the oval ridged sucking disc, a jutting lower jaw, long
    matching dorsal and anal fins and a forked tail."""
    p = Part()
    back, belly, stripe, edge, finc = hexc(0x51585a), hexc(0xb9bebb), hexc(0x1f2224), hexc(0xd6dad6), hexc(0x464c4e)
    ts = np.linspace(0, 1, 12)

    def prof(t):
        return blunt(t, 0.026, nose=0.16), blunt(t, 0.03, nose=0.16)

    path, r = body(p, 0.42, prof, lambda t, j, q: belly if q[1] < 0.026 else back, seg=6, y=0.03, n=12, z0=-0.21)
    # The stripe: thin strips just proud of each flank, dark with a pale edge above and below.
    for sd in (-1, 1):
        for dy, w, col in ((0.0, 0.0035, stripe), (0.0055, 0.0018, edge), (-0.0055, 0.0018, edge)):
            idx = range(1, 11)
            taper = np.array([math.sin(math.pi * (i - 0.5) / 10) ** 0.5 for i in idx])
            pts = np.array([[sd * (r[i, 1] * 0.97 + 0.0006), 0.03 + dy * t_, path[i, 2]] for i, t_ in zip(idx, taper)])
            tube(p, pts, np.full(len(pts), 0.0006), col, seg=4, ry=w * taper)
    # The flat oval sucking disc on the head, with crisp dark ridge bars across it.
    blob(p, [0, 0.052, 0.12], [0.019, 0.005, 0.058], hexc(0x6a6f6d), seg=8, rings=3)
    for k in range(10):
        z = 0.075 + k * 0.0095
        w = 0.016 * math.sqrt(max(0.0, 1 - ((z - 0.12) / 0.058) ** 2))
        tube(p, np.array([[-w, 0.0558, z], [w, 0.0558, z]]), 0.0012, stripe, seg=4, ry=0.0007)
    for sd in (-1, 1):
        blob(p, [sd * 0.019, 0.038, 0.165], [0.006, 0.0065, 0.0065], hexc(0xc9c7b8), seg=6, rings=3)
        blob(p, [sd * 0.023, 0.038, 0.167], [0.0032, 0.0038, 0.0038], hexc(0x111313), seg=5, rings=2)
        fin(p, [[sd * 0.024, 0.026, 0.085], [sd * 0.05, 0.016, 0.05], [sd * 0.028, 0.02, 0.06]], finc)
        fin(p, [[sd * 0.012, 0.008, 0.07], [sd * 0.02, -0.004, 0.045], [sd * 0.012, 0.007, 0.05]], finc)
    blob(p, [0, 0.022, 0.19], [0.013, 0.006, 0.022], belly, seg=6, rings=3)  # jutting lower jaw
    # Long, matching second dorsal and anal fins, built panel by panel.
    for sign, y0 in ((1, 0.052), (-1, 0.008)):
        zs = np.linspace(-0.02, -0.15, 6)
        hs = [0.006, 0.02, 0.022, 0.018, 0.012, 0.004]
        for i in range(5):
            fin(p, [[0, y0, zs[i]], [0, y0 + sign * hs[i], zs[i] - 0.008], [0, y0 + sign * hs[i + 1],
                    zs[i + 1] - 0.008], [0, y0, zs[i + 1]]], finc)
    fin(p, [[0, 0.03, -0.195], [0, 0.072, -0.255], [0, 0.034, -0.225], [0, 0.03, -0.215],
            [0, 0.026, -0.225], [0, -0.012, -0.255]], hexc(0x3d4244))
    return p


# ------------------------------------------------------------------ poses (deformations)


def wave(pos, side, amount, length):
    """A lateral body wave, growing towards the tail (z negative is the tail)."""
    z = pos[:, 2] / (length / 2)
    out = pos.copy()
    out[:, 0] += side * amount * (np.sin(z * 1.6) * 0.6 + 0.4 * z * z * np.sign(-z))
    return out


def flap(pos, side, amount, half):
    out = pos.copy()
    out[:, 1] += side * amount * (np.abs(pos[:, 0]) / half) ** 1.6
    return out


def ripple(pos, side, amount, inner):
    out = pos.copy()
    edge = np.clip((np.abs(pos[:, 0]) - inner) / 0.04, 0, 1)
    out[:, 1] += side * amount * edge * np.sin(pos[:, 2] * 40)
    return out


def sway(pos, side, amount, height):
    out = pos.copy()
    out[:, 0] += side * amount * (pos[:, 1] / height) ** 2
    return out


def curl(pos, side, amount):
    out = pos.copy()
    r = np.hypot(pos[:, 0], pos[:, 2])
    a = np.arctan2(pos[:, 2], pos[:, 0])
    out[:, 1] += amount * np.clip(r - 0.08, 0, None) * np.sin(a * 2 + side) * 2
    return out


def shift(pos, d):
    return pos + np.asarray(d, float)


def scale_from(pos, y0, k):
    out = pos.copy()
    above = pos[:, 1] > y0
    out[above, 1] = y0 + (pos[above, 1] - y0) * k
    out[above, 0] *= 0.6 + 0.4 * k
    out[above, 2] *= 0.6 + 0.4 * k
    return out


SPECIES = [
    ('Plumose_Anemone', anemone, 0.8, {
        'Stroke_Left': lambda q: sway(q, 1, 0.035, 0.42), 'Stroke_Right': lambda q: sway(q, -1, 0.035, 0.42),
        'Retract': lambda q: scale_from(q, 0.06, 0.45)}),
    ('Sunflower_Sea_Star', sea_star, 0.7, {
        'Stroke_Left': lambda q: curl(q, 1, 0.12), 'Stroke_Right': lambda q: curl(q, -1, 0.12)}),
    ('Scorpionfish', scorpionfish, 0.75, {
        'Stroke_Left': lambda q: wave(q, 1, 0.012, 0.42), 'Stroke_Right': lambda q: wave(q, -1, 0.012, 0.42),
        'Flare': lambda q: np.where((np.abs(q[:, :1]) > 0.05) & (q[:, 1:2] > 0.0), q * [1.25, 1.0, 1.0], q)}),
    ('Tiger_Shark', tiger_shark, 0.6, {
        'Stroke_Left': lambda q: wave(q, 1, 0.16, 4.8), 'Stroke_Right': lambda q: wave(q, -1, 0.16, 4.8)}),
    ('Batfish', batfish, 0.55, {
        'Stroke_Left': lambda q: wave(q, 1, 0.012, 0.36), 'Stroke_Right': lambda q: wave(q, -1, 0.012, 0.36)}),
    ('Broadclub_Cuttlefish', cuttlefish, 0.6, {
        'Stroke_Left': lambda q: ripple(q, 1, 0.008, 0.06), 'Stroke_Right': lambda q: ripple(q, -1, 0.008, 0.06)}),
    ('Conger_Eel', conger, 0.7, {
        'Stroke_Left': lambda q: wave(q, 1, 0.05, 1.4), 'Stroke_Right': lambda q: wave(q, -1, 0.05, 1.4),
        'Retreat': lambda q: shift(q, [0, 0, -0.35])}),
    ('Peacock_Mantis_Shrimp', mantis, 0.55, {
        'Stroke_Left': lambda q: wave(q, 1, 0.006, 0.26), 'Stroke_Right': lambda q: wave(q, -1, 0.006, 0.26),
        'Strike': lambda q: np.where(q[:, 2:3] > 0.1, q + [0, 0.01, 0.03], q),
        'Retreat': lambda q: shift(q, [0, -0.03, -0.1])}),
    ('Bluespotted_Ribbontail_Ray', ribbontail, 0.65, {
        'Stroke_Left': lambda q: flap(q, 1, 0.03, 0.12), 'Stroke_Right': lambda q: flap(q, -1, 0.03, 0.12),
        'Settle': lambda q: shift(q * [1, 0.85, 1], [0, -0.004, 0])}),
    ('Remora', remora, 0.55, {
        'Stroke_Left': lambda q: wave(q, 1, 0.012, 0.5), 'Stroke_Right': lambda q: wave(q, -1, 0.012, 0.5)}),
]


# Redesigned in the game's faceted low-poly style (flat shaded, few bold facets).
FACETED = {'Plumose_Anemone', 'Sunflower_Sea_Star', 'Scorpionfish', 'Tiger_Shark', 'Batfish', 'Broadclub_Cuttlefish', 'Conger_Eel', 'Peacock_Mantis_Shrimp', 'Bluespotted_Ribbontail_Ray', 'Remora'}


def build() -> None:
    import bpy  # noqa: PLC0415
    import bmesh  # noqa: PLC0415, I001

    ca.reset_scene()
    root = ca.create_root('WreckExtras_Root', 'library')
    for i, (name, builder, rough, keys) in enumerate(SPECIES):
        pos, faces, uvs, cols, _ = welded(builder())
        obj = ca.mesh_from_arrays(name, pos, faces, uvs, cols, vertex_material(name + '_Skin', rough), root,
                                    smooth=name not in FACETED)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        obj.shape_key_add(name='Basis', from_mix=False)
        for key, pose in keys.items():
            moved = np.asarray(pose(pos), float)
            assert moved.shape == pos.shape, name
            # No pose may push below the resting body: seated animals never sink into sand.
            moved[:, 1] = np.maximum(moved[:, 1], pos[:, 1].min())
            sk = obj.shape_key_add(name=key, from_mix=False)
            sk.value = 0
            for v, q in zip(sk.data, ca.to_blender(moved)):
                v.co = q
        obj.location = ca.to_blender(np.array([i * 0.8, 0, 0]))
        print(name, len(pos), 'vertices', len(faces), 'triangles')
    bpy.context.view_layer.update()
    ca.save_blend(HERE / 'wreck-extras.blend')
    allowed = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    settings = {k: v for k, v in ca.EXPORT_SETTINGS.items() if k in allowed}
    bpy.ops.export_scene.gltf(filepath=str(ca.ROOT / 'public/assets/models/creatures/wreck-extras.glb'),
                              export_animations=False, export_morph_normal=False, **settings)


if __name__ == '__main__':
    build()
