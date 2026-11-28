"""Cozy Diver faceted low-poly toolkit for Blender (the official creature style).

    import sys; sys.path.insert(0, 'tools/art/lowpoly'); import lowpoly as lp

Every model is designed, not decimated: a body lofted through a few deliberate cross-sections
(each ring a station where anatomy or a colour boundary changes), joined to closed, tapered fins
and flippers built from designed outlines. Faces are flat-shaded and coloured in clean regions
(one colour per face, chosen from the species palette by anatomy), so the facets read clearly
under the game's lights, as in the reference whale, penguin, dolphin and seal.

Coordinates are the runtime's large-creature space, normalised: head towards +X, +Y up, +Z to the
animal's left; the body spans x from -0.5 to 0.5 before `scale_to` sizes it in metres.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

# ------------------------------------------------------------------ pure construction (no bpy)


@dataclass
class Builder:
    """Vertices, faces and per-face colours for one closed, flat-shaded model."""

    verts: list[np.ndarray] = field(default_factory=list)
    faces: list[tuple[int, ...]] = field(default_factory=list)
    face_parts: list[str] = field(default_factory=list)

    def v(self, p) -> int:
        self.verts.append(np.asarray(p, float))
        return len(self.verts) - 1

    def f(self, idx, part: str) -> None:
        self.faces.append(tuple(idx))
        self.face_parts.append(part)


@dataclass
class Section:
    """A body cross-section at x: half-heights above/below its centre line, half-width,
    the centre line's height and an optional squareness (0 round .. 1 boxy)."""

    x: float
    top: float
    bottom: float
    width: float
    y: float = 0.0
    square: float = 0.0


def ring(s: Section, sides: int) -> list[np.ndarray]:
    pts = []
    for j in range(sides):
        a = 2 * math.pi * j / sides
        c, sn = math.cos(a), math.sin(a)
        # Superellipse-ish: squareness pushes the facets outwards towards a rounded box.
        k = 1 + s.square * 0.35 * abs(math.sin(2 * a))
        h = s.top if c >= 0 else s.bottom
        pts.append(np.array([s.x, s.y + h * c * k, s.width * sn * k]))
    return pts


def loft(b: Builder, sections: list[Section], sides: int, part: str,
         nose: tuple[float, float] | None = None, tail: tuple[float, float] | None = None) -> list[list[int]]:
    """One continuous body through `sections` (head first, +X to -X). `nose`/`tail` are (x, y) tip
    points closing the ends; otherwise the end rings are capped flat."""
    rings = [[b.v(p) for p in ring(s, sides)] for s in sections]
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(sides):
            a, c = r0[j], r0[(j + 1) % sides]
            d, e = r1[j], r1[(j + 1) % sides]
            b.f((a, d, e, c), part)
    for end, tip, reverse in ((rings[0], nose, False), (rings[-1], tail, True)):
        if tip is None:
            b.f(tuple(reversed(end)) if not reverse else tuple(end), part)
            continue
        t = b.v([tip[0], tip[1], 0.0])
        for j in range(sides):
            a, c = end[j], end[(j + 1) % sides]
            b.f((t, c, a) if not reverse else (t, a, c), part)
    return rings


def fin(b: Builder, outline, thickness: float, part: str, root: int = 2, tip_thickness: float = 0.12) -> None:
    """A closed, tapered fin from a designed outline (3D points in order). The first `root` and last
    `root` points are its root (full thickness, sunk into the body); the rest thin towards the edge."""
    pts = [np.asarray(p, float) for p in outline]
    n = len(pts)
    c = sum(pts) / n
    normal = np.zeros(3)
    for i in range(n):
        p, q = pts[i] - c, pts[(i + 1) % n] - c
        normal += np.cross(p, q)
    normal /= max(1e-9, np.linalg.norm(normal))
    weights = [1.0 if (i < root or i >= n - root) else tip_thickness for i in range(n)]
    top = [b.v(p + normal * thickness * w) for p, w in zip(pts, weights)]
    bot = [b.v(p - normal * thickness * w) for p, w in zip(pts, weights)]
    ct, cb = b.v(c + normal * thickness * 0.7), b.v(c - normal * thickness * 0.7)
    for i in range(n):
        j = (i + 1) % n
        b.f((ct, top[i], top[j]), part)
        b.f((cb, bot[j], bot[i]), part)
        b.f((top[i], bot[i], bot[j], top[j]), part)


def mirror_z(points):
    return [(p[0], p[1], -p[2]) for p in points]


def hexc(c: str) -> tuple[float, float, float]:
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))


def srgb_to_linear(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# ------------------------------------------------------------------ Blender (bpy)


def build_object(name: str, b: Builder, colour_of, scale_to: float, parent, material):
    """A flat-shaded mesh object from `b`, its faces coloured by `colour_of(part, centre, normal)`,
    scaled so its largest dimension is `scale_to` metres. Returns (object, game-space positions)."""
    import bmesh  # noqa: PLC0415
    import bpy  # noqa: PLC0415

    pos = np.array(b.verts)
    lo, hi = pos.min(0), pos.max(0)
    k = scale_to / float(np.max(hi - lo))
    game = pos * k
    blender = np.stack([game[:, 0], -game[:, 2], game[:, 1]], 1)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in blender], [], b.faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = False
    uv = mesh.uv_layers.new(name='UVMap')
    col = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for poly in mesh.polygons:
        c = np.array(poly.center)
        n = np.array(poly.normal)
        centre = np.array([c[0], c[2], -c[1]]) / k
        normal = np.array([n[0], n[2], -n[1]])
        rgb = srgb_to_linear(hexc(colour_of(b.face_parts[poly.index], centre, normal)))
        for li in poly.loop_indices:
            col.data[li].color = (*rgb, 1.0)
            uv.data[li].uv = (0.5, 0.5)
    mesh.color_attributes.active_color = col
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.data.materials.append(material)
    return obj, game


def material(name: str, roughness: float = 0.85):
    import bpy  # noqa: PLC0415

    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes.get('Principled BSDF')
    vc = nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    links.new(vc.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Metallic'].default_value = 0.0
    return m


def add_morph(obj, name: str, moved_game: np.ndarray) -> None:
    """A shape key from moved game-space positions (same order as the mesh's vertices)."""
    if not obj.data.shape_keys:
        obj.shape_key_add(name='Basis', from_mix=False)
    key = obj.shape_key_add(name=name, from_mix=False)
    key.value = 0.0
    bl = np.stack([moved_game[:, 0], -moved_game[:, 2], moved_game[:, 1]], 1)
    for i, v in enumerate(key.data):
        v.co = bl[i]


def export(path, root_names: list[str]) -> None:
    """The standard GLB export, without morph normals (flat shading derives face normals from
    the deformed positions; the shared download budget)."""
    import bpy  # noqa: PLC0415

    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_yup=True, export_extras=True,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False,
        export_morph_normal=False,
    )
