"""Pass 027B: re-author the shipped rock formations as soft stylized low-poly stone in Blender.

    python3 tools/art/lowpoly/rocks/soften_rocks.py <dump-dir> <out-dir>

Reads the meshes dumped by dump_rocks.mjs (the Pass 024 formations: the tank's rocks and habitat
massifs, the reef ridge and bommie, the outer reef rocks, the kelp and cave geology). Pass 024
collapsed each one to a fixed facet budget and coloured every facet in a block, which drew them as
broken triangles. Here every formation keeps its accepted silhouette (its colliders are separate
nodes and are not touched; dens, perches and coral anchors stay where they are) but is rebuilt as
weathered stone:

1. voxel-remeshed to fuse the decimated shards into one clean surface;
2. relaxed with volume preserved, so sharp ridges and spikes round into worn edges while the broad
   planes and the overall mass stay;
3. decimated with silhouette-preserving collapse to its designed budget, with every distance level
   decimated from the same relaxed source (the far stone is the near stone, simpler);
4. shaded smoothly (per-vertex normals exported) and coloured with a smooth tone field in the
   world's restrained stone palette: sunlit tops lighter, undersides and hollows darker, a few
   broad natural patches; never per-triangle colour.

Writes one JSON per rock and level for `swap_rocks.mjs --smooth`, and saves the editable Blender
source as tools/art/lowpoly/sources/rocks-soft.blend.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy  # noqa: I001 - bpy must load before bmesh
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
src, out = Path(sys.argv[-2]), Path(sys.argv[-1])
out.mkdir(parents=True, exist_ok=True)

# Stone palettes (dark .. light), after the brief: tropical tank and reef, kelp, cave.
PALETTES = {
    'tank': ['#6f6a5c', '#857f6e', '#9a9482', '#ada793', '#bcb5a0'],
    'outer': ['#6a6d62', '#7e8173', '#929485', '#a3a493', '#b2b19e'],
    'kelp': ['#4e5956', '#5c6865', '#6c776f', '#7f887a', '#8f9586'],
    'cave': ['#5f605a', '#71726b', '#84847c', '#95948a', '#a5a398'],
}
# Restrained sunlit algae / silt tint for tops (blended, never a block).
TOPS = {'tank': '#9a9a78', 'outer': '#8f9573', 'kelp': '#6f7752', 'cave': None}


def palette_for(name: str) -> str:
    if name.startswith('Kelp'):
        return 'kelp'
    if name.startswith('Cave'):
        return 'cave'
    if name.startswith('OuterRock'):
        return 'outer'
    return 'tank'


def budget(name: str, triangles: int) -> int:
    """Near-level triangle budget (the brief's provisional ranges, sized by the formation)."""
    if name.startswith('Rock_'):
        return 700
    if name == 'Reef_Ridge':
        return 4500
    if name == 'Reef_Bommie':
        return 900
    if name.startswith('Habitat_Rock'):
        return max(1200, min(9000, triangles))
    if name.startswith('OuterRock'):
        return 700
    if name.startswith('CavePillar'):
        return 800
    return 520


def hexc(c: str) -> np.ndarray:
    c = c.lstrip('#')
    return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def linear(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def ramp(stops, t: np.ndarray) -> np.ndarray:
    cols = np.array([hexc(s) for s in stops])
    x = np.clip(t, 0, 1) * (len(stops) - 1)
    i = np.minimum(len(stops) - 2, np.floor(x).astype(int))
    f = (x - i)[:, None]
    return cols[i] * (1 - f) + cols[i + 1] * f


# The tank rocks' accepted envelopes (Pass 014): every visible level stays inside them.
_baseline = json.loads((ROOT / 'tools/art/pass014/baseline.json').read_text())
HULLS = {}
try:
    from scipy.spatial import ConvexHull

    for k, t in enumerate(_baseline['majorTemplates']):
        HULLS[f'Rock_{k}'] = ConvexHull(np.array(t['points'])).equations
except ImportError:  # pragma: no cover - the toolchain ships scipy
    pass


def keep_inside(co: np.ndarray, name: str) -> np.ndarray:
    """Project any vertex (glTF y-up) outside the rock's accepted hull back onto it."""
    eq = HULLS.get(name.split('_LOD')[0])
    if eq is None:
        return co
    co = co.copy()
    for i in range(len(co)):
        p = co[i]
        for _ in range(24):
            d = eq[:, :3] @ p + eq[:, 3]
            worst = int(np.argmax(d))
            # 3 mm inside: room for export rounding and Draco quantisation.
            if d[worst] <= -2.5e-3:
                break
            p = p - eq[worst, :3] * (d[worst] + 3e-3)
        co[i] = p
    return co


# Creature homes carved into a formation (glTF y-up world space): the moray's den tunnel in the
# west massif (src/creatures/MorayBehavior.ts MORAY_DEN; its mouth and axis from the tank layout).
# Softening must never close them: any vertex inside the tunnel is pushed back to its wall.
DENS = {
    'Habitat_Rock_WestMassif': {
        'mouth': np.array([-7.904711866585236, 1.05, -8.294794691191745]),
        'axis': np.array([1.0, 0.0, 0.0]),
        # The open span: the body's tunnel (depth 0.8, its last 0.15 m is the pocket's back wall)
        # and the water the head swims into (head out 0.3, plus 0.2).
        'radius': 0.3,
        'from': -0.8 + 0.15,
        'to': 0.3 + 0.2,
    },
}


def keep_dens_open(co: np.ndarray, name: str) -> np.ndarray:
    den = DENS.get(name.split('_LOD')[0])
    if den is None:
        return co
    co = co.copy()
    d = co - den['mouth']
    along = d @ den['axis']
    radial = d - along[:, None] * den['axis'][None, :]
    r = np.linalg.norm(radial, axis=1)
    wall = den['radius'] * 0.82
    inside = (along > den['from']) & (along < den['to']) & (r < wall)
    up = np.array([0.0, 1.0, 0.0])
    for i in np.nonzero(inside)[0]:
        direction = radial[i] / r[i] if r[i] > 1e-6 else up
        co[i] = den['mouth'] + along[i] * den['axis'] + direction * wall
    return co


def tolerance(name: str, size: float) -> float:
    """How far softening may move the surface: habitat massifs and the reef carry coral, perches,
    dens and anchors, so they stay within 3 cm of the accepted formation; free rocks within 5%."""
    if name.startswith('Habitat') or name.startswith('Reef_'):
        return 0.03
    return 0.05 * size


def bound_to(obj, accepted: BVHTree, tol: float, name: str = '') -> None:
    """Pull every vertex back to within `tol` of the accepted surface (Blender space). Around a
    creature home the accepted surface is kept exactly (its tuned clearance and concealment)."""
    den = DENS.get(name.split('_LOD')[0])
    mouth = None
    if den is not None:
        m = den['mouth']
        mouth = (m[0], -m[2], m[1])  # glTF y-up -> Blender z-up
    for v in obj.data.vertices:
        hit, _, _, dist = accepted.find_nearest(v.co)
        limit = tol
        if mouth is not None and (v.co - Vector(mouth)).length < 1.1:
            limit = 0.002
        if hit is not None and dist > limit:
            v.co = hit + (v.co - hit) * (limit / dist)
    obj.data.update()


def apply(obj, mod) -> None:
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def soften(obj, name: str) -> None:
    dims = obj.dimensions
    size = max(dims)
    habitat = name.startswith('Habitat') or name.startswith('Reef_')
    if name.split('_LOD')[0] in DENS:
        # A formation with a creature home keeps its own topology (a voxel remesh can thin a den's
        # walls): subdivide once for room to round, then relax around the pinned home.
        sub = obj.modifiers.new('room', 'SUBSURF')
        sub.subdivision_type = 'SIMPLE'
        sub.levels = 1
        apply(obj, sub)
    else:
        # Fuse the Pass 024 facets (saved unwelded, with T-junctions) into one clean surface: fine
        # enough for the habitat's channels and overhangs.
        rem = obj.modifiers.new('fuse', 'REMESH')
        rem.mode = 'VOXEL'
        rem.voxel_size = size / (140 if habitat else 70)
        rem.adaptivity = 0
        apply(obj, rem)
    pinned = pin_homes(obj, name)
    relax = obj.modifiers.new('weather', 'LAPLACIANSMOOTH')
    if pinned:
        relax.vertex_group = pinned
    relax.iterations = 4 if habitat else 10
    relax.lambda_factor = 0.6
    relax.use_volume_preserve = True
    relax.use_normalized = True
    apply(obj, relax)
    tri = obj.modifiers.new('triangles', 'TRIANGULATE')
    apply(obj, tri)


def pin_homes(obj, name: str) -> str | None:
    """A vertex group 'weather' (0 around a creature home, 1 elsewhere, blended over 0.4 m): the
    relax and decimation leave a den's tuned walls exactly as accepted."""
    den = DENS.get(name.split('_LOD')[0])
    if den is None:
        return None
    m = den['mouth']
    mouth = Vector((m[0], -m[2], m[1]))  # glTF y-up -> Blender z-up
    group = obj.vertex_groups.get('weather') or obj.vertex_groups.new(name='weather')
    for v in obj.data.vertices:
        d = (v.co - mouth).length
        group.add([v.index], min(1.0, max(0.0, (d - 1.1) / 0.4)), 'REPLACE')
    return group.name


def decimate(obj, target: int) -> None:
    faces = len(obj.data.polygons)
    mod = obj.modifiers.new('budget', 'DECIMATE')
    if obj.vertex_groups.get('weather'):
        mod.vertex_group = 'weather'
        mod.vertex_group_factor = 1.0
    mod.decimate_type = 'COLLAPSE'
    mod.use_collapse_triangulate = True
    mod.ratio = min(1.0, target / max(1, faces))
    apply(obj, mod)


def export(obj, env: str, name: str) -> dict:
    mesh = obj.data
    mesh.calc_loop_triangles()
    co = np.array([(v.co[0], v.co[2], -v.co[1]) for v in mesh.vertices])
    co = keep_inside(co, name)
    co = keep_dens_open(co, name)
    tris = np.array([tuple(t.vertices) for t in mesh.loop_triangles])
    nrm = np.zeros_like(co)
    fn = np.cross(co[tris[:, 1]] - co[tris[:, 0]], co[tris[:, 2]] - co[tris[:, 0]])
    for k in range(3):
        np.add.at(nrm, tris[:, k], fn)
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
    # Hollows: how far a vertex sits below the mean of its neighbours, along its normal.
    nsum = np.zeros_like(co)
    cnt = np.zeros(len(co))
    for a, b in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
        np.add.at(nsum, tris[:, a], co[tris[:, b]])
        np.add.at(cnt, tris[:, a], 1)
    mean = nsum / np.maximum(cnt, 1)[:, None]
    size = np.ptp(co, axis=0).max()
    hollow = np.clip(((mean - co) * nrm).sum(axis=1) / (size * 0.01 + 1e-9), 0, 1)
    y = co[:, 1]
    h = (y - y.min()) / max(1e-6, np.ptp(y))
    up = nrm[:, 1]
    x, z = co[:, 0] / size, co[:, 2] / size
    patch = 0.5 + 0.5 * np.sin(x * 5.1 + z * 3.3 + len(name)) * np.sin(z * 4.3 - x * 2.2)
    t = 0.46 + 0.22 * up + 0.16 * h + 0.12 * (patch - 0.5) - 0.12 * hollow
    # Smooth the field over each vertex's neighbours: broad tonal regions, no spots.
    for _ in range(4):
        acc = np.zeros(len(co))
        np.add.at(acc, tris[:, 0], t[tris[:, 1]] + t[tris[:, 2]])
        np.add.at(acc, tris[:, 1], t[tris[:, 0]] + t[tris[:, 2]])
        np.add.at(acc, tris[:, 2], t[tris[:, 0]] + t[tris[:, 1]])
        t = 0.5 * t + 0.5 * acc / np.maximum(cnt, 1)
    rgb = ramp(PALETTES[env], t)
    top = TOPS[env]
    if top:
        w = np.clip((up - 0.55) / 0.35, 0, 1) * (0.25 + 0.35 * patch)
        rgb = rgb * (1 - w[:, None]) + hexc(top)[None, :] * w[:, None]
    lin = linear(rgb)
    return {
        'v': [int(round(c * 1000)) for c in co.flatten()],
        'f': [int(i) for i in tris.flatten()],
        'n': [int(round(c * 1000)) for c in nrm.flatten()],
        'col': [int(round(c * 255)) for c in lin.flatten()],
    }


bpy.ops.wm.read_factory_settings(use_empty=True)
index = json.loads((src / 'index.json').read_text())
report = []
for i, row in enumerate(index):
    name = row['name']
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
    # 1 mm: Draco-quantised seams in the dumped formations.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
    bm.to_mesh(mesh)
    bm.free()
    env = palette_for(name)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    accepted = BVHTree.FromBMesh(bm)
    bm.free()
    size = max(obj.dimensions)
    soften(obj, name)
    bound_to(obj, accepted, tolerance(name, size), name)
    near = budget(name, row['triangles'])
    source = obj.copy()
    source.data = obj.data.copy()
    decimate(obj, near)
    bound_to(obj, accepted, tolerance(name, size), name)
    for p in obj.data.polygons:
        p.use_smooth = True
    rows = {name: export(obj, env, name)}
    for k, (lod_name, _) in enumerate(row['lods']):
        copy = source.copy()
        copy.data = source.data.copy()
        copy.name = lod_name
        bpy.context.collection.objects.link(copy)
        decimate(copy, max(160, round(near * (0.5 if k == 0 else 0.28))))
        bound_to(copy, accepted, tolerance(name, size) * (1.5 + k), name)
        for p in copy.data.polygons:
            p.use_smooth = True
        rows[lod_name] = export(copy, env, lod_name)
        copy.location.y = 30 * (k + 1)
    bpy.data.objects.remove(source, do_unlink=True)
    obj.location.x = (i % 8) * 14
    obj.location.y = (i // 8) * 14 - 200
    for key, value in rows.items():
        (out / f'{key}.json').write_text(json.dumps(value, separators=(',', ':')))
    report.append(f"{name}: {row['triangles']} -> {[len(v['f']) // 3 for v in rows.values()]}")
    print(report[-1], flush=True)
(HERE.parent / 'sources').mkdir(exist_ok=True)
# Keep only the finished stones (near and distance levels), not the relaxed working copies.
bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=str(HERE.parent / 'sources' / 'rocks-soft.blend'), compress=True)
(out / 'report.txt').write_text('\n'.join(report))
