"""QA renders (three-quarter, side, front, top) of every mesh in a library source.

    python3 tools/art/lowpoly/qa_library.py <library.blend> <out-dir>
"""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

src, out = Path(sys.argv[-2]), Path(sys.argv[-1])
bpy.ops.wm.open_mainfile(filepath=str(src))
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 12
sc.render.resolution_x, sc.render.resolution_y = 480, 320
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.25, 0.45, 0.6, 1)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.5
sun.rotation_euler = (0.7, 0.2, 0.6)
sc.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    for m in meshes:
        m.hide_render = m is not o
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    centre = sum(bb, Vector()) / 8
    size = max((max(v[i] for v in bb) - min(v[i] for v in bb)) for i in range(3))
    cam.data.clip_start = size * 0.01
    for name, d in {'three-quarter': Vector((0.9, -0.9, 0.5)), 'side': Vector((1.0, 0.0, 0.08)),
                    'front': Vector((0.0, -1.0, 0.1)), 'top': Vector((0.02, 0.0, 1.0))}.items():
        cam.location = centre + d.normalized() * size * 2.0
        cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = str(out / f'{o.name}-{name}.png')
        bpy.ops.render.render(write_still=True)
