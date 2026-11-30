"""Pass 028 (polish): rebuild the aquarium West Massif's surface in Blender (fixes D-04).

The massif's west end, where the composed rocks R21, R9 and R25 interpenetrate, exported as
folded, crumpled shards (795 edges folded beyond 160°, 175 open edges). Local smoothing cannot
untangle intersecting shells, so the whole formation is rebuilt:

  1. voxel remesh (a single watertight surface: the shells' union, no internal flaps);
  2. planar + collapse decimation back to the original's budget (the faceted low-poly read);
  3. colour (RGB and the weathering alpha) and UVs transferred from the original surface;
  4. smooth (soft-rock) normals.

Run with Blender's Python module (`pip install bpy`) or inside Blender:

    python tools/art/pass028/remesh_west_massif.py in.json out.json

`in.json` comes from `node tools/art/pass028/west_massif_io.mjs export`, and `out.json` goes back
through `... import`. The result keeps the massif's silhouette (voxel 3.5 cm), its den mouth and
its colours; colonies, plants and habitats re-attach to it at load through the shared system.
"""
import json
import sys

import bpy
import numpy as np

VOXEL = 0.035
# The moray's den (Aquarium.anchoredLife.moray.den, MORAY_DEN): mouth, axis +x, swim radius 0.3.
# The remesh would partly close its narrow tunnel, so it is carved back out (a little inside the
# swim radius, so the walls stay close round the body, as the habitat test requires).
DEN_MOUTH = (-7.9047, 1.05, -8.2948)
DEN_RADIUS = 0.27
DEN_FROM, DEN_TO = -0.75, 0.6
TARGET_TRIS = 6300
LOD2_TRIS = 4200


def load(path):
    d = json.load(open(path))
    p = np.array(d['POSITION']['data'], float).reshape(-1, 3)
    c = np.array(d['COLOR_0']['data'], float).reshape(-1, 4)
    uv = np.array(d['TEXCOORD_0']['data'], float).reshape(-1, 2)
    idx = np.array(d['indices'], int).reshape(-1, 3)
    return p, c, uv, idx


def build(name, p, c, uv, idx):
    # glTF is Y-up; Blender's coordinates are used as-is (axis-agnostic operations only).
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(p.tolist(), [], idx.tolist())
    mesh.update()
    col = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', c.astype(np.float32).ravel())
    layer = mesh.uv_layers.new(name='UV')
    loops = np.array([lv for poly in mesh.polygons for lv in poly.vertices])
    layer.data.foreach_set('uv', uv[loops].astype(np.float32).ravel())
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def apply(obj, mod):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def rebuilt(source, tris, label):
    obj = source.copy()
    obj.data = source.data.copy()
    obj.name = label
    bpy.context.scene.collection.objects.link(obj)
    r = obj.modifiers.new('remesh', 'REMESH')
    r.mode = 'VOXEL'
    r.voxel_size = VOXEL
    r.adaptivity = 0
    apply(obj, r)
    import math  # noqa: PLC0415

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16,
        radius=DEN_RADIUS,
        depth=DEN_TO - DEN_FROM,
        location=(DEN_MOUTH[0] + (DEN_FROM + DEN_TO) / 2, DEN_MOUTH[1], DEN_MOUTH[2]),
        rotation=(0, math.pi / 2, 0),
    )
    cutter = bpy.context.active_object
    b = obj.modifiers.new('den', 'BOOLEAN')
    b.operation = 'DIFFERENCE'
    b.object = cutter
    b.solver = 'EXACT'
    apply(obj, b)
    bpy.data.objects.remove(cutter, do_unlink=True)
    d = obj.modifiers.new('decimate', 'DECIMATE')
    d.decimate_type = 'COLLAPSE'
    d.ratio = min(1.0, tris / max(1, len(obj.data.polygons) * 2))
    d.use_collapse_triangulate = True
    apply(obj, d)
    t = obj.modifiers.new('tri', 'TRIANGULATE')
    apply(obj, t)
    # Colour (with the weathering alpha) and UVs from the original surface.
    obj.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    obj.data.uv_layers.new(name='UV')
    x = obj.modifiers.new('transfer', 'DATA_TRANSFER')
    x.object = source
    x.use_vert_data = True
    x.data_types_verts = {'COLOR_VERTEX'}
    x.vert_mapping = 'POLYINTERP_NEAREST'
    x.use_loop_data = True
    x.data_types_loops = {'UV'}
    x.loop_mapping = 'POLYINTERP_NEAREST'
    apply(obj, x)
    return obj


def export(obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    # Smooth (soft-rock) normals: area-weighted vertex normals of the rebuilt surface.
    vn = np.zeros((len(mesh.vertices), 3))
    mesh.vertices.foreach_get('normal', vn.ravel())
    col = np.zeros((len(mesh.vertices), 4), np.float32)
    mesh.color_attributes['Col'].data.foreach_get('color', col.ravel())
    uvs = np.zeros((len(mesh.loops), 2), np.float32)
    mesh.uv_layers['UV'].data.foreach_get('uv', uvs.ravel())
    pos, nrm, c, uv = [], [], [], []
    for tri in mesh.loop_triangles:
        for v, l in zip(tri.vertices, tri.loops):
            pos += list(mesh.vertices[v].co)
            nrm += list(vn[v])
            c += [float(max(0.0, min(1.0, x))) for x in col[v]]
            uv += [float(x) for x in uvs[l]]
    return {
        'POSITION': pos,
        'NORMAL': nrm,
        'COLOR_0': c,
        'TEXCOORD_0': uv,
        'indices': list(range(len(pos) // 3)),
    }


def folds(obj):
    import bmesh  # noqa: PLC0415  (only importable once bpy is loaded)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    folded = sum(
        1
        for e in bm.edges
        if len(e.link_faces) == 2
        and e.link_faces[0].normal.dot(e.link_faces[1].normal) < -0.94
    )
    open_edges = sum(1 for e in bm.edges if len(e.link_faces) == 1)
    out = (len(bm.faces), folded, open_edges)
    bm.free()
    return out


def main(src_path, out_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p, c, uv, idx = load(src_path)
    source = build('WestMassif_source', p, c, uv, idx)
    print('source faces/folded/open', folds(source))
    near = rebuilt(source, TARGET_TRIS, 'WestMassif')
    far = rebuilt(source, LOD2_TRIS, 'WestMassif_LOD2')
    print('rebuilt faces/folded/open', folds(near), folds(far))
    json.dump({'lod0': export(near), 'lod2': export(far)}, open(out_path, 'w'))


if __name__ == '__main__':
    main(*sys.argv[-2:])
