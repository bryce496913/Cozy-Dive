"""Pass 024: re-author the shipped rock formations as faceted low-poly rocks in Blender.

    python3 tools/art/lowpoly/rocks/facet_rocks.py <dump-dir> <out-dir>

Reads the meshes dumped by dump_rocks.mjs. Each one is collapsed in Blender to a designed facet
count that keeps its silhouette (its colliders are separate nodes and are not touched), its
distance levels are rebuilt from the new near mesh, and every facet is coloured in clean blocks by
its orientation and the environment's palette:

- sunlit tops: algae or silt;
- sides: the stone itself, in two tones;
- undersides: shadow;
- coralline patches: in a smooth low-frequency field, so they cluster instead of scattering as
  noise.

Writes one JSON per rock (and level) in the compact flat-shaded form that swap_rocks.mjs writes
back into the GLBs. Saves the Blender source as tools/art/lowpoly/sources/rocks.blend.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy
import bmesh

HERE = Path(__file__).resolve().parent
src, out = Path(sys.argv[-2]), Path(sys.argv[-1])
out.mkdir(parents=True, exist_ok=True)

# Environment palettes: (top, side, side2, shadow, coralline or None).
PALETTES = {
    'tank': ('#a7a47c', '#b9aa8d', '#aa9b80', '#8a7d68', '#c3948e'),
    'outer': ('#919a74', '#a19a88', '#938d7c', '#6f6a5f', '#b38b88'),
    'kelp': ('#6c7250', '#615f58', '#57554f', '#45433e', '#a5747a'),
    'cave': ('#9d998b', '#aba599', '#9e988b', '#77726a', None),
}


def palette_for(name: str) -> str:
    if name.startswith('Kelp'):
        return 'kelp'
    if name.startswith('Cave'):
        return 'cave'
    if name.startswith('OuterRock'):
        return 'outer'
    return 'tank'


def plan(name: str, triangles: int, lods: int) -> list[int]:
    """Designed facet counts for the near level and each distance level."""
    if name.startswith('Rock_'):
        near = 1100
    elif name == 'Reef_Ridge':
        near = 4200
    elif name == 'Reef_Bommie':
        near = 950
    elif name.startswith('Habitat_Rock'):
        near = max(900, round(triangles * 0.065))
    elif name.startswith('OuterRock'):
        near = 760
    elif name.startswith('CavePillar'):
        near = 900
    else:
        near = 520
    levels = [near]
    for k in range(lods):
        levels.append(max(120, round(near * (0.42 if k == 0 else 0.2))))
    return levels


def hexc(c: str):
    c = c.lstrip('#')
    return [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def linear(c):
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def facet_colour(env: str, centre, normal) -> list[float]:
    top, side, side2, shadow, coralline = PALETTES[env]
    ny = normal[2]  # Blender z is up
    x, y, z = centre
    field = math.sin(x * 1.3 + y * 0.7) * math.sin(y * 1.1 - x * 0.4 + z * 0.9)
    if ny > 0.62:
        if coralline and field > 0.55:
            return hexc(coralline)
        return hexc(top)
    if ny < -0.25:
        return hexc(shadow)
    # Sides in two tones banded by height, so strata read as broad planes, not noise.
    return hexc(side if math.sin(z * 2.2 + field * 0.8) > -0.2 else side2)


def decimate(obj, target: int) -> None:
    faces = len(obj.data.polygons)
    mod = obj.modifiers.new('collapse', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = min(1.0, target / max(1, faces))
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def export(obj, env: str) -> dict:
    mesh = obj.data
    mesh.calc_loop_triangles()
    verts = [[round(v.co[0] * 1000), round(v.co[2] * 1000), round(-v.co[1] * 1000)] for v in mesh.vertices]
    palette, faces, colours = [], [], []
    for tri in mesh.loop_triangles:
        a, b, c = (mesh.vertices[i].co for i in tri.vertices)
        centre = (a + b + c) / 3
        rgb = [round(x, 3) for x in linear(facet_colour(env, centre, tri.normal))]
        faces += list(tri.vertices)
        if rgb not in palette:
            palette.append(rgb)
        colours.append(palette.index(rgb))
    return {'v': [x for v in verts for x in v], 'f': faces, 'c': colours, 'p': [x for c in palette for x in c]}


# The tank rocks' accepted envelopes (Pass 014): every visible level stays inside them.
ROOT = HERE.parents[3]
_baseline = json.loads((ROOT / 'tools/art/pass014/baseline.json').read_text())
HULLS = {}
try:
    import numpy as np
    from scipy.spatial import ConvexHull

    for k, t in enumerate(_baseline['majorTemplates']):
        HULLS[f'Rock_{k}'] = ConvexHull(np.array(t['points'])).equations
except ImportError:  # pragma: no cover - the toolchain ships scipy
    pass


def keep_inside(obj, name: str) -> None:
    """Project any vertex outside the rock's accepted hull back onto it (glTF y-up frame)."""
    eq = HULLS.get(name.split('_LOD')[0])
    if eq is None:
        return
    for v in obj.data.vertices:
        p = np.array([v.co[0], v.co[2], -v.co[1]])
        for _ in range(24):
            d = eq[:, :3] @ p + eq[:, 3]
            worst = int(np.argmax(d))
            # 3 mm inside: room for the millimetre export rounding and Draco quantisation.
            if d[worst] <= -2.5e-3:
                break
            p = p - eq[worst, :3] * (d[worst] + 3e-3)
        v.co = (p[0], -p[2], p[1])


bpy.ops.wm.read_factory_settings(use_empty=True)
index = json.loads((src / 'index.json').read_text())
report = []
for i, row in enumerate(index):
    name = row['name']
    data = json.loads((src / f'{name}.json').read_text())
    pos, idx = data['pos'], data['idx']
    # glTF (y up) -> Blender (z up).
    verts = [(pos[k], -pos[k + 2], pos[k + 1]) for k in range(0, len(pos), 3)]
    faces = [tuple(idx[k:k + 3]) for k in range(0, len(idx), 3)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(mesh)
    bm.free()
    env = palette_for(name)
    levels = plan(name, row['triangles'], len(row['lods']))
    decimate(obj, levels[0])
    keep_inside(obj, name)
    out_rows = {name: export(obj, env)}
    for k, (lod_name, _) in enumerate(row['lods']):
        copy = obj.copy()
        copy.data = obj.data.copy()
        copy.name = lod_name
        bpy.context.collection.objects.link(copy)
        decimate(copy, levels[k + 1])
        keep_inside(copy, lod_name)
        out_rows[lod_name] = export(copy, env)
        copy.location.y = 30 * (k + 1)
    obj.location.x = (i % 8) * 14
    obj.location.y = (i // 8) * 14 - 200
    for key, value in out_rows.items():
        (out / f'{key}.json').write_text(json.dumps(value, separators=(',', ':')))
    report.append(f"{name}: {row['triangles']} -> {[len(v['f']) // 3 for v in out_rows.values()]}")
    print(report[-1])
(HERE.parent / 'sources').mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(HERE.parent / 'sources' / 'rocks.blend'), compress=True)
(out / 'report.txt').write_text('\n'.join(report))
