"""Creature remake: the sea angel (ice) and the psychedelic frogfish (cave), authored in Blender
in the faceted low-poly style and swapped into their shipped libraries.

    python3 tools/art/lowpoly/remake_minis.py

The libraries (`ice-minis.glb`, `cave-minis.glb`) keep every other animal; only these nodes are
replaced (tools/art/lowpoly/swap_node.mjs), with the node names, sizes, orientation and morph
targets their runtimes read:

* `Clione_Antarctica`: upright (body along +Y, wings across X, face towards +Z), y 0.012..0.127,
  `Stroke_Left` / `Stroke_Right` (the wings sweep up and down: IceMiniAnimation.ts).
* `Psychedelic_Frogfish`: the new tank frogfish (frogfish_variants.py), head towards +Z on y = 0,
  0.218 m long, `Stroke_Left` / `Stroke_Right`, `Step` and `Hop` (CaveMiniAnimation.ts).

Source: tools/art/lowpoly/sources/remade-minis.blend.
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
from frogfish_variants import frogfish_variant  # noqa: E402
from lowpoly import Section as S  # noqa: E402

ROOT = HERE.parents[2]
MODELS = ROOT / 'public/assets/models/creatures'


def sea_angel(pose: str):
    """Clione: a translucent, tapering body with the orange gut showing through, a round head with
    two horn-like cephalic tentacles and orange buccal cones, and two wing-like parapodia."""
    b = lp.Builder()
    # Authored along x (tail -x .. head +x), turned upright below.
    lp.loft(b, [S(-0.5, 0.03, 0.03, 0.03), S(-0.36, 0.1, 0.1, 0.11), S(-0.12, 0.15, 0.14, 0.16), S(0.08, 0.13, 0.12, 0.14),
                S(0.2, 0.08, 0.08, 0.09), S(0.27, 0.1, 0.1, 0.11), S(0.37, 0.12, 0.12, 0.13), S(0.46, 0.08, 0.08, 0.09)],
            10, 'body', tail=None, nose=(0.5, 0.0))
    # Two horn-like cephalic tentacles from the crown, angled apart.
    for z in (1, -1):
        lp.cone(b, (0.44, 0.02, z * 0.05), (0.62, 0.03, z * 0.16), 0.025, 5, 'horn')
    # The orange buccal cones showing through the head, and the gut through the body.
    lp.gem(b, (0.36, 0.08, 0.0), (0.06, 0.04, 0.09), 'buccal', 6, 3)
    lp.gem(b, (-0.12, 0.09, 0.0), (0.2, 0.06, 0.09), 'gut', 7, 3)
    # Two wing-like parapodia at the neck, reaching out and a little up.
    s = {'left': 1.0, 'right': -1.0}.get(pose, 0.0)
    for z in (1, -1):
        lift = s * 0.14
        lp.fin(b, [(0.24, 0.0, z * 0.1), (0.3, 0.0 + lift * 0.6, z * 0.3), (0.26, 0.0 + lift, z * 0.48),
                   (0.18, 0.0 + lift, z * 0.5), (0.13, 0.0 + lift * 0.5, z * 0.3), (0.16, 0.0, z * 0.1)],
               0.02, 'wing', root=1)
    # Upright: body axis x -> +y, depth y -> +z (face), width z -> x.
    b.verts = [np.array([p[2], p[0], p[1]]) for p in b.verts]
    pts = np.array(b.verts)
    lo, hi = pts.min(0), pts.max(0)
    k = 0.115 / (hi[1] - lo[1])
    b.verts = [np.array([(p[0] - (lo[0] + hi[0]) / 2) * k, (p[1] - lo[1]) * k + 0.012, p[2] * k]) for p in pts]
    clear, rim, gut, tip = '#dfeaf0', '#c7d9e4', '#e07a52', '#d3553a'

    def colour(part, c, n):
        if part in ('gut', 'buccal'):
            return gut
        if part == 'horn':
            return rim
        if part == 'wing':
            return clear if n[2] >= 0 else rim
        if c[1] < 0.022:
            return tip  # the tail tip
        return clear if n[2] > -0.2 else rim

    return b, colour


MINIS = [
    ('Clione_Antarctica', 'ice-minis', sea_angel, [('Stroke_Left', 'left'), ('Stroke_Right', 'right')]),
    ('Psychedelic_Frogfish', 'cave-minis', lambda pose: frogfish_variant('psy', pose, 0.218),
     [('Stroke_Left', 'left'), ('Stroke_Right', 'right'), ('Step', 'step'), ('Hop', 'hop')]),
]


def extent(b: lp.Builder) -> float:
    p = np.array(b.verts)
    return float(np.max(p.max(0) - p.min(0)))


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('RemadeMinis_Root', None)
    bpy.context.collection.objects.link(root)
    for i, (node, _, builder, poses) in enumerate(MINIS):
        b, colour = builder('rest')
        # Keep the authored size: build_object scales the largest dimension to `extent`.
        obj, _ = lp.build_object(node, b, colour, extent(b), root, lp.material(f'{node}_LowPoly', 0.8))
        for key, pose in poses:
            moved, _ = builder(pose)
            assert len(moved.verts) == len(b.verts), (node, pose)
            lp.add_morph(obj, key, np.array(moved.verts))
        # Authored in place (its own frame): the library node keeps its own transform.
        print(f'{node}: {len(b.faces)} faces')
        _ = i
    (HERE / 'sources').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'remade-minis.blend'), compress=True)
    out = HERE / 'sources' / 'remade-minis.glb'
    lp.export(out, ['RemadeMinis_Root'])
    for node, library, _, _ in MINIS:
        subprocess.run(['node', str(HERE / 'swap_node.mjs'), str(out), str(MODELS / f'{library}.glb'), node],
                       check=True, cwd=ROOT)
    out.unlink()


if __name__ == '__main__':
    build()
