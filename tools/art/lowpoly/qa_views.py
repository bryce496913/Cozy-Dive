"""Four QA views (three-quarter, side, front, top) of a low-poly source, per the style's QA list.

    python3 tools/art/lowpoly/qa_views.py <name.blend> <out-dir>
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
sc.cycles.samples = 16
sc.render.resolution_x, sc.render.resolution_y = 720, 480
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.25, 0.45, 0.6, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.5
sun.rotation_euler = (0.7, 0.2, 0.6)
sc.collection.objects.link(sun)
body = bpy.data.objects['Body']
lod = bpy.data.objects.get('Body_LOD1')
if lod:
    lod.hide_render = True
bb = [body.matrix_world @ Vector(c) for c in body.bound_box]
centre = sum(bb, Vector()) / 8
size = max((max(v[i] for v in bb) - min(v[i] for v in bb)) for i in range(3))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 50
# Game +X (head) is Blender +X; game +Z (left) is Blender -Y; up is +Z.
views = {
    'three-quarter': Vector((0.9, -0.9, 0.45)),
    'side': Vector((0.0, -1.0, 0.05)),
    'front': Vector((1.0, 0.0, 0.08)),
    'top': Vector((0.0, -0.02, 1.0)),
}
for name, d in views.items():
    cam.location = centre + d.normalized() * size * 1.9
    cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = str(out / f'{src.stem}-{name}.png')
    bpy.ops.render.render(write_still=True)
