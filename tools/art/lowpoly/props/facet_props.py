"""Pass 025: re-author the tank decorations (reef-props.glb) as faceted low-poly props in Blender.

    python3 tools/art/lowpoly/props/facet_props.py <dump-dir> <out-dir>

Reads the meshes dumped by dump_props.mjs. Dense parts (the stone arch and statue, the bark log,
the hull planks) are collapsed in Blender to designed facet counts; small parts (bands, keyhole,
lid trim) keep their shape. Every facet is coloured in clean blocks from its material's palette by
orientation: lit tops, two side tones, shadowed undersides. The photographic wood and stone
textures are dropped by swap_rocks.mjs when it writes the result back. Colliders and the chest
lid's moving proxy are separate nodes and are not touched. Saves tools/art/lowpoly/sources/props.blend.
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

# Material palettes: (top, side, side2, shadow).
PALETTES = {
    'Wood': ('#8c6c4b', '#7b5c3f', '#6d5037', '#4c3827'),
    'Cut_Wood': ('#b58f66', '#a37e58', '#957250', '#6d543b'),
    'Dark': ('#3a3632', '#302d2a', '#2a2724', '#1f1d1b'),
    'Growth': ('#869757', '#76874e', '#6a7a46', '#505c36'),
    'Sand': ('#cdbd97', '#c0b08b', '#b4a582', '#958866'),
    'Stone': ('#b3ad9f', '#a29d91', '#958f84', '#706b63'),
    'Equipment': ('#4a585d', '#3f4c51', '#374347', '#283135'),
    'Metal': ('#a68c58', '#947b4b', '#866f43', '#5f4f30'),
}
ACCENT = {'Growth': '#b88d8a'}  # coralline pink patches on the growth


def plan(name: str, material: str, triangles: int) -> int:
    if triangles <= 700:
        return triangles
    if name == 'Arch_Stone':
        return 2400
    if name == 'Statue_Stone':
        return 1800
    if name.startswith('Shipwreck_'):
        # Thin overlapping planks: collapsing them further opens holes in the hull.
        return min(triangles, 4200)
    if material in ('Wood', 'Stone'):
        return min(triangles, 1800)
    return min(triangles, 1100)


def hexc(c: str):
    c = c.lstrip('#')
    return [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def linear(c):
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def facet_colour(material: str, centre, normal) -> list[float]:
    top, side, side2, shadow = PALETTES.get(material, PALETTES['Stone'])
    nz = normal[2]  # Blender z is up
    x, y, z = centre
    field = math.sin(x * 9.0 + y * 5.0) * math.sin(y * 7.0 - x * 3.0 + z * 6.0)
    if material in ACCENT and field > 0.6:
        return hexc(ACCENT[material])
    if nz > 0.6:
        return hexc(top)
    if nz < -0.3:
        return hexc(shadow)
    return hexc(side if math.sin(z * 14.0 + field) > -0.2 else side2)


def decimate(obj, target: int) -> None:
    faces = len(obj.data.polygons)
    if target >= faces:
        return
    mod = obj.modifiers.new('collapse', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = target / faces
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def export(obj, material: str) -> dict:
    mesh = obj.data
    mesh.calc_loop_triangles()
    verts = [[round(v.co[0] * 1000), round(v.co[2] * 1000), round(-v.co[1] * 1000)] for v in mesh.vertices]
    palette, faces, colours = [], [], []
    for tri in mesh.loop_triangles:
        a, b, c = (mesh.vertices[i].co for i in tri.vertices)
        rgb = [round(x, 3) for x in linear(facet_colour(material, (a + b + c) / 3, tri.normal))]
        faces += list(tri.vertices)
        if rgb not in palette:
            palette.append(rgb)
        colours.append(palette.index(rgb))
    return {'v': [x for v in verts for x in v], 'f': faces, 'c': colours, 'p': [x for c in palette for x in c]}


bpy.ops.wm.read_factory_settings(use_empty=True)
report = []
for i, row in enumerate(json.loads((src / 'index.json').read_text())):
    name, material = row['name'], row['material']
    data = json.loads((src / f'{name}.json').read_text())
    pos, idx = data['pos'], data['idx']
    verts = [(pos[k], -pos[k + 2], pos[k + 1]) for k in range(0, len(pos), 3)]
    faces = [tuple(idx[k:k + 3]) for k in range(0, len(idx), 3)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # Millimetre welding: the source splits vertices along UV seams.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
    bm.to_mesh(mesh)
    bm.free()
    decimate(obj, plan(name, material, row['triangles']))
    result = export(obj, material)
    (out / f'{name}.json').write_text(json.dumps(result, separators=(',', ':')))
    obj.location.x = (i % 6) * 12
    obj.location.y = (i // 6) * 12
    report.append(f"{name} ({material}): {row['triangles']} -> {len(result['f']) // 3}")
    print(report[-1])
(HERE.parent / 'sources').mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(HERE.parent / 'sources' / 'props.blend'), compress=True)
(out / 'report.txt').write_text('\n'.join(report))
