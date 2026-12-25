"""The shipwreck's tiger shark and batfish, rebuilt (docs/astra/large-creatures/tiger-shark.md).

    python tools/art/lowpoly/wreck_swimmers.py

Both live in `wreck-extras.glb`, so the large-creature passes missed them. Each keeps its node, size,
place and strokes; only those two meshes in the library are replaced. Needs Blender's Python module.
Afterwards update the file's row in `public/assets/manifest.json`.
"""
from __future__ import annotations

import math
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lowpoly as lp  # noqa: E402
from anatomy import SMALL, Hull, blade, patch, ribbon  # noqa: E402
from mini_parts import rayfan  # noqa: E402
from sharks_rays import (  # noqa: E402
    EYE, LOWER, UPPER, eyes, gills, lobe, mouth, nostrils, paired, painter, shark_stroke, tail_fin, upright)

ROOT = HERE.parents[2]
LIBRARY = ROOT / 'public/assets/models/creatures/wreck-extras.glb'

# Tall, with a sloping front and a deep notch at the back: neither a sickle nor a triangle.
DORSAL = ((0, 0, 1.0), (0.08, 0.07, 1.26), (0.16, 0.15, 1.0), (0.42, 0.38, 0.88), (0.7, 0.61, 0.9), (0.91, 0.82, 1.0), (1.0, 0.98, 1.07))
PECTORAL = ((0, 0, 1.0), (0.1, 0.08, 1.14), (0.32, 0.3, 1.02), (0.6, 0.62, 1.1), (0.85, 0.98, 1.24), (1.0, 1.26, 1.36))


def tiger_shark():
    """A blunt, square-snouted heavyweight in front, tapering to a slim tail with a very long upper
    lobe; dark bars down the flanks that fade into spots near the head."""
    b = lp.Builder()
    keys = [(0.482, 0.024, 0.02, 0.047, 0.0, 92), (0.455, 0.04, 0.032, 0.066, 0.0, 95), (0.4, 0.06, 0.049, 0.083, 0.0, 97),
            (0.32, 0.081, 0.068, 0.095, 0.0, 95), (0.22, 0.096, 0.082, 0.102, 0.0, 94), (0.11, 0.097, 0.084, 0.1, 0.0, 96),
            (0.0, 0.084, 0.07, 0.084, 0.0, 94), (-0.12, 0.061, 0.049, 0.059, 0.0, 92), (-0.22, 0.041, 0.032, 0.037, 0.0, 92),
            (-0.32, 0.025, 0.02, 0.023, 0.003, 92), (-0.375, 0.019, 0.015, 0.014, 0.008, 92)]
    xs = (0.482, 0.468, 0.446, 0.416, 0.38, 0.34, 0.295, 0.245, 0.185, 0.12, 0.05, -0.02, -0.09, -0.155, -0.215, -0.27, -0.325, -0.375)
    h = Hull(b, keys, xs, (0.489, 0.001), (-0.42, 0.014))
    eyes(b, h, 0.415, 3.7, 0.0105, 0.4)
    nostrils(b, h, 0.466, 5.9, length=0.008)
    mouth(b, h, 0.372, 0.436, 5.7, 0.0055)
    for s in (1, -1):  # the long furrow at each corner of its mouth
        ribbon(b, h, [(0.37, s * 5.7, 0, 0), (0.392, s * 5.35, 0.002, 0), (0.412, s * 5.25, 0, 0)], 'mouth')
    gills(b, h, 0.3, 0.0165, 3.1, 5.1, 0.003)
    # Bars: widest high on the flank, narrowing as they come down, each a little different.
    for k, (x, w, low) in enumerate(((0.19, 0.0085, 3.5), (0.145, 0.0105, 4.1), (0.095, 0.011, 3.7), (0.048, 0.0115, 4.2), (0.0, 0.011, 3.8), (-0.046, 0.0115, 4.2),
                                     (-0.092, 0.0105, 3.8), (-0.137, 0.01, 4.1), (-0.18, 0.009, 3.7), (-0.225, 0.0085, 4.0), (-0.27, 0.0075, 3.6), (-0.313, 0.0065, 3.9))):
        lean = 0.007 if k % 2 else -0.004
        for s in (1, -1):
            ribbon(b, h, [(x, s * 0.35, 0, 0), (x + lean * 0.2, s * 1.2, w * 0.8, 0), (x + lean * 0.6, s * 2.2, w, 0),
                          (x + lean, s * 3.1, w * 0.6, 0), (x + lean * 0.4, s * low, 0, 0)], 'bar', lift=0.0028, sink=-0.0008)
    for x, r in ((0.35, 2.3), (0.318, 1.3), (0.275, 2.2), (0.237, 1.2), (0.225, 2.7)):
        for s in (1, -1):
            patch(b, h, x, s * r, 0.0095, 0.32, 'bar', 6, 0.0028, 0.4, -0.0006)
    upright(b, 'dorsal', 0.165, 0.08, 0.16, 0.142, DORSAL, thickness=0.016)
    upright(b, 'dorsal2', -0.205, 0.036, 0.055, 0.042, SMALL, thickness=0.007)
    upright(b, 'anal', -0.215, -0.026, 0.052, 0.044, SMALL, thickness=0.007, down=True)
    paired(b, 'pectoral', (0.225, -0.046, 0.066), 0.125, 0.186, PECTORAL, drop=0.3, thickness=0.014)
    paired(b, 'pelvic', (-0.085, -0.04, 0.03), 0.068, 0.06, SMALL, drop=0.6, thickness=0.008)
    tail_fin(b, lobe(UPPER, 1.08), lobe(LOWER, 0.95))
    for x, y in ((-0.405, 0.027), (-0.439, 0.064), (-0.472, 0.111)):  # spots run on into the tail
        for s in (1, -1):
            lp.gem(b, (x, y, s * 0.0045), (0.0085, 0.0125, 0.0028), 'bar', 6, 2)
    # Its low keels, one along each side of the tail stock.
    for s in (1, -1):
        ribbon(b, h, [(-0.28, s * 4.2, 0, 0), (-0.33, s * 4.2, 0, 0.45), (-0.372, s * 4.2, 0, 0)], 'back', lift=0.005)
    return b, painter({'back': '#77786a', 'belly': '#e3dfcf', 'bar': '#43443b', 'eye': EYE, 'socket': '#b3b09d', 'gill': '#3d4038',
                       'mouth': '#5d594d'}), shark_stroke


def batfish():
    """A tall silver disc with a steep face, two black bands, swept dorsal and anal fins taller than
    its body, trailing yellow pelvic fins and a pale fan tail. Authored in metres, head towards +X."""
    b = lp.Builder()
    y0 = 0.2
    # Stations stand on the bands' edges, so each band is a clean ring of facets.
    keys = [(0.13, 0.022, 0.026, 0.009, y0 - 0.012, 122), (0.118, 0.05, 0.05, 0.016, y0 - 0.006, 122), (0.098, 0.084, 0.078, 0.024, y0, 124),
            (0.065, 0.111, 0.106, 0.032, y0, 124), (0.024, 0.121, 0.118, 0.036, y0, 124), (-0.018, 0.113, 0.111, 0.034, y0, 124),
            (-0.06, 0.085, 0.084, 0.026, y0, 124), (-0.095, 0.046, 0.046, 0.015, y0, 124), (-0.122, 0.025, 0.025, 0.007, y0, 124)]
    xs = (0.13, 0.118, 0.098, 0.082, 0.062, 0.042, 0.024, 0.004, -0.018, -0.042, -0.068, -0.095, -0.122)
    h = Hull(b, keys, xs, (0.139, y0 - 0.014), (-0.128, y0), rows=8, split=5)
    for s in (1, -1):
        patch(b, h, 0.1, s * 3.3, 0.0105, 0.44, 'iris', 8, 0.0022, sink=0.0004)
        patch(b, h, 0.1, s * 3.3, 0.0065, 0.27, 'eye', 6, 0.0038, sink=-0.0012)
        ribbon(b, h, [(0.133, s * 5.0, 0, 0), (0.126, s * 5.2, 0.0012, 0), (0.12, s * 5.5, 0, 0)], 'mouth', lift=0.0012, sink=0.0003)
        ribbon(b, h, [(0.062, s * 2.9, 0, 0), (0.056, s * 4.0, 0.0011, 0), (0.06, s * 5.0, 0.0011, 0), (0.07, s * 5.8, 0, 0)], 'gill', lift=0.001, sink=0.0003)
        # Small pectoral fans, and the long pelvic fins trailing below.
        rayfan(b, 'pectoral', ((0.036, 0.205, s * 0.034), (0.034, 0.184, s * 0.034)),
               [(0.006, 0.222, s * 0.05), (-0.008, 0.2, s * 0.058), (0.0, 0.176, s * 0.052)], (0, 0.6, 1), 0.0018, 0.88)
        blade(b, [((0.076, 0.105, s * 0.007), (0.05, 0.095, s * 0.007)), ((0.058, 0.055, s * 0.013), (0.03, 0.053, s * 0.013)),
                  ((0.036, 0.0, s * 0.017), (0.012, 0.004, s * 0.017)), ((0.01, -0.052, s * 0.018), (-0.002, -0.046, s * 0.018)),
                  ((-0.004, -0.069, s * 0.018), (-0.008, -0.066, s * 0.018))], (0, 0, 1), 0.0026, 'pelvic', 3)
    # Dorsal and anal: rooted along the whole back and belly, swept to a trailing point.
    rows = [((0.068, 0.095), (-0.1, 0.03)), ((0.05, 0.133), (-0.112, 0.062)), ((0.018, 0.17), (-0.108, 0.098)), ((-0.02, 0.202), (-0.1, 0.14)),
            ((-0.058, 0.226), (-0.102, 0.188)), ((-0.094, 0.24), (-0.106, 0.23))]
    for up, part in ((1, 'dorsal'), (-1, 'anal')):
        blade(b, [((a[0], y0 + up * a[1], 0), (c[0], y0 + up * c[1], 0)) for a, c in rows], (0, 0, 1), 0.007, part, 3)
    rayfan(b, 'tail', ((-0.115, y0 + 0.021, 0), (-0.115, y0 - 0.021, 0)),
           [(-0.182, y0 + 0.066, 0), (-0.186, y0 + 0.034, 0), (-0.178, y0, 0), (-0.186, y0 - 0.034, 0), (-0.182, y0 - 0.066, 0)], (0, 0.78, 1), 0.003, 0.97)
    silver, black, grey, yellow = '#d5d8d2', '#2a2b2f', '#a9ada8', '#e0b93f'

    def colour(part, c, n):
        name, _, detail = part.partition(':')
        if name == 'body':
            if 0.082 < c[0] < 0.118 or -0.018 < c[0] < 0.024:
                return black
            return silver if detail == 'back' else '#e6e7e0'
        if name in ('dorsal', 'anal'):
            return '#5d6062' if detail else grey
        if name == 'tail':
            return '#4a4c4f' if detail[0] == '1' else '#e4e3d6'
        return {'pelvic': '#b98f28' if detail else yellow, 'pectoral': '#c9cbc2', 'iris': '#e3c65a', 'eye': '#0c0d0f', 'gill': '#8f9490', 'mouth': '#7c807d'}[name]

    def stroke(p, sign):
        rear = np.clip((0.06 - p[:, 0]) / 0.24, 0.0, 1.0)
        out = p.copy()
        out[:, 2] += sign * 0.026 * rear * rear
        # The tall fins' tips lag a little behind the body.
        out[:, 2] -= sign * 0.006 * np.clip((np.abs(p[:, 1] - y0) - 0.12) / 0.12, 0.0, 1.0)
        return out

    return b, colour, stroke


def place_tiger(p):
    """From the shared unit shark to the library's own size and height above its origin."""
    k = 4.18
    return p * k + np.array([-0.402, 0.5, 0.0])


# node, design, placement
SWIMMERS = [('Tiger_Shark', tiger_shark, place_tiger), ('Batfish', batfish, lambda p: p)]


def to_z(p):
    """Head from +X to +Z."""
    return np.stack([-p[:, 2], p[:, 1], p[:, 0]], 1)


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('WreckSwimmers_Root', None)
    bpy.context.collection.objects.link(root)
    for node, design, place in SWIMMERS:
        b, colour, stroke = design()
        rest = np.array(b.verts, float)
        b.verts = list(to_z(place(rest)))
        # Colours are chosen in the design's own frame, so each face is looked up by its number.
        faces = iter(range(len(b.faces)))
        middles = [rest[list(f)].mean(0) for f in b.faces]

        def painted(part, c, n, colour=colour, faces=faces, middles=middles):
            return colour(part, middles[next(faces)], np.array([n[2], n[1], -n[0]]))

        size = float(np.max(np.ptp(np.array(b.verts), axis=0)))
        obj, _ = lp.build_object(node, b, painted, size, root, lp.material(f'{node}_LowPoly', 0.8))
        for key, sign in (('Stroke_Left', 1), ('Stroke_Right', -1)):
            lp.add_morph(obj, key, to_z(place(stroke(rest, sign))))
        print(f'{node}: {len(b.faces)} faces')
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'wreck-swimmers.blend'), compress=True)
    out = HERE / 'sources' / 'wreck-swimmers.glb'
    lp.export(out, ['WreckSwimmers_Root'])
    subprocess.run(['node', str(HERE / 'swap_node.mjs'), str(out), str(LIBRARY), *[s[0] for s in SWIMMERS]], check=True, cwd=ROOT)
    out.unlink()


if __name__ == '__main__':
    build()
