"""Pass 027B: the soft stylized low-poly rock library, authored in Blender.

    python3 tools/art/lowpoly/rocks/rock_library.py

Every rock family is a designed shape, not a random hull. A family is a set of broad surface
planes (its weathered faces) placed in designed ranges, combined with a *soft* minimum so the
planes meet in rounded, worn edges instead of knife edges. Families add their own structure on
top: horizontal bedding grooves (layered stone and shelves), several lobes (low mounds), a taper
(pillars), a bored opening (arch). Every rock sits on a flattened, slightly embedded base.

Each variant is shaped on a dense sphere in Blender, relaxed lightly, then decimated
(silhouette-preserving collapse) to a near and a far tier from the same source, so both tiers
are the same stone. The per-vertex tone (`vt`, 0 deep .. 100 sunlit) is a smooth field of
facing, height and groove depth: broad natural regions, never per-triangle noise. Runtime
colours it with a world's palette and shades it smoothly (src/environment/shared/RockLibrary.ts).

Writes `src/environment/shared/rockMeshes.ts` and the editable Blender source
`tools/art/lowpoly/sources/rock-library.blend` (one object per family variant and tier).
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]

# Family order matches ROCK_FAMILIES in src/environment/RockGeometry.ts (0-6), then the library's
# own forms. Each family has `VARIANTS` designed variants.
FAMILIES = [
    'rounded',  # 0 rounded weathered boulder (broad, irregular rounded mass)
    'layered',  # 1 layered weathered stone
    'chiselled',  # 2 the old 'angular fractured' family: tall rounded boulder with broad planes
    'boulder',  # 3 asymmetric oval / large flattened weathered stone
    'shelf',  # 4 flat stone shelf / ledge
    'pillar',  # 5 tall formation
    'pebble',  # 6 small stones
    'mound',  # 7 low rock mound (coral foundation)
    'arch',  # 8 natural arch
    'wall',  # 9 cave wall section (one-sided relief)
]
VARIANTS = 4
# Triangle budgets (near, far) per family, after the brief's provisional ranges.
BUDGET = {
    'rounded': (360, 120),
    'layered': (1100, 360),
    'chiselled': (380, 130),
    'boulder': (420, 140),
    'shelf': (420, 150),
    'pillar': (460, 160),
    'pebble': (84, 40),
    'mound': (900, 300),
    'arch': (1100, 380),
    'wall': (1200, 420),
}


def rng(seed: int):
    state = [seed & 0xFFFFFFFF]

    def r() -> float:
        state[0] = (state[0] * 1664525 + 1013904223) & 0xFFFFFFFF
        return state[0] / 4294967296

    return r


def soft_min(values: np.ndarray, k: float) -> np.ndarray:
    """Smooth minimum over axis 0 (log-sum-exp): planes meet in rounded edges of width ~1/k."""
    m = values.min(axis=0)
    return m - np.log(np.exp(-k * (values - m)).sum(axis=0)) / k


def soft_max(values: np.ndarray, k: float) -> np.ndarray:
    return -soft_min(-values, k)


def plane_radius(u: np.ndarray, planes, k: float, base: float = 0.55) -> np.ndarray:
    """Distance along unit directions `u` (N,3) to a soft polyhedron of planes (n, h), on a base."""
    rows = []
    for n, h in [*planes, (np.array([0.0, -1.0, 0.0]), base)]:
        dn = u @ n
        rows.append(np.where(dn > 0.05, h / np.maximum(dn, 0.05), h / 0.05))
    return soft_min(np.array(rows), k)


def unit(v) -> np.ndarray:
    v = np.asarray(v, dtype=float)
    return v / np.linalg.norm(v)


def ring_planes(r, count: int, tilt_lo: float, tilt_hi: float, h_lo: float, h_hi: float, start=None):
    """Designed side faces: `count` planes around the stone, evenly spaced with jitter."""
    start = r() * math.tau if start is None else start
    out = []
    for i in range(count):
        a = start + i * math.tau / count + (r() - 0.5) * (math.tau / count) * 0.45
        t = tilt_lo + (tilt_hi - tilt_lo) * r()
        n = unit([math.cos(a) * math.cos(t), math.sin(t), math.sin(a) * math.cos(t)])
        out.append((n, h_lo + (h_hi - h_lo) * r()))
    return out


def shape(family: str, variant: int, u: np.ndarray):
    """Positions (N,3) of the designed stone along unit directions `u`, and its groove depth (N,)."""
    r = rng(70100 + FAMILIES.index(family) * 977 + variant * 131)
    groove = np.zeros(len(u))
    scale = np.array([1.0, 1.0, 1.0])
    k = 9.0
    if family in ('rounded', 'boulder', 'chiselled', 'pebble'):
        # Proportions per variant: broad low, tall rounded, asymmetric oval, flattened, irregular.
        props = {
            'rounded': [(1.0, 0.72, 0.9), (0.9, 0.95, 0.85), (1.15, 0.7, 0.8), (1.0, 0.82, 1.0)],
            'boulder': [(1.2, 0.62, 0.85), (1.3, 0.5, 1.0), (1.0, 0.75, 0.7), (1.15, 0.68, 0.95)],
            'chiselled': [(0.85, 1.0, 0.8), (0.9, 1.1, 0.75), (0.8, 0.95, 0.9), (0.95, 1.05, 0.8)],
            'pebble': [(1.0, 0.6, 0.85), (1.1, 0.45, 0.8), (0.9, 0.7, 0.9), (1.0, 0.55, 1.0)],
        }[family][variant]
        scale = np.array(props)
        sides = {'rounded': 7, 'boulder': 7, 'chiselled': 6, 'pebble': 5}[family]
        planes = [(unit([(r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4]), 0.86 + 0.08 * r())]
        planes += ring_planes(r, sides, 0.0, 0.35, 0.86, 0.98)
        planes += ring_planes(r, 4, 0.5, 0.85, 0.84, 0.95)  # shoulders
        planes += ring_planes(r, sides, -0.45, -0.2, 0.9, 1.0)  # lower faces
        k = {'rounded': 16.0, 'boulder': 18.0, 'chiselled': 24.0, 'pebble': 12.0}[family]
        rad = plane_radius(u, planes, k)
    elif family == 'layered':
        scale = np.array([(1.15, 0.8, 0.9), (1.0, 1.0, 0.85), (1.25, 0.6, 0.95), (1.1, 0.85, 0.8)][variant])
        planes = [(unit([0.1 * (r() - 0.5), 1, 0.1 * (r() - 0.5)]), 0.9)]
        planes += ring_planes(r, 6, -0.1, 0.25, 0.86, 0.98)
        planes += ring_planes(r, 4, -0.5, -0.25, 0.92, 1.0)
        rad = plane_radius(u, planes, 20.0)
    elif family == 'shelf':
        scale = np.array([(1.3, 0.42, 1.0), (1.45, 0.36, 0.9), (1.2, 0.48, 1.1), (1.5, 0.4, 0.85)][variant])
        planes = [(unit([0.12 * (r() - 0.5), 1, 0.12 * (r() - 0.5)]), 0.92)]
        planes += ring_planes(r, 7, -0.15, 0.2, 0.88, 1.0)
        planes += [(unit([0, -1, 0]), 0.95)]
        rad = plane_radius(u, planes, 20.0)
    elif family == 'pillar':
        scale = np.array([(0.62, 1.6, 0.58), (0.55, 1.8, 0.62), (0.7, 1.45, 0.6), (0.6, 1.7, 0.55)][variant])
        planes = [(unit([(r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5]), 0.82)]
        planes += ring_planes(r, 7, -0.1, 0.3, 0.84, 1.0)
        planes += ring_planes(r, 4, 0.4, 0.8, 0.76, 0.9)
        rad = plane_radius(u, planes, 14.0)
    elif family == 'mound':
        scale = np.array([(1.5, 0.55, 1.2), (1.35, 0.62, 1.35), (1.7, 0.5, 1.1), (1.45, 0.58, 1.25)][variant])
        planes = [(unit([0, 1, 0]), 0.95)]
        planes += ring_planes(r, 7, 0.05, 0.4, 0.9, 1.0)
        planes += ring_planes(r, 5, -0.35, -0.1, 0.95, 1.0)
        base = plane_radius(u, planes, 14.0)
        # Lobes: three or four rounded masses fused into one formation (soft maximum).
        lobes = [base]
        for i in range(3 + variant % 2):
            a = r() * math.tau
            c = np.array([math.cos(a) * 0.7, 0.1 * r() - 0.05, math.sin(a) * 0.7])
            rr = 0.5 + 0.12 * r()
            # A soft-planed lobe: its own small polyhedron around centre c, seen from the origin.
            lp = [(n, h * rr + n @ c) for n, h in ring_planes(r, 6, -0.1, 0.5, 0.9, 1.0)]
            lp.append((unit([0, 1, 0]), 0.95 * rr + c[1]))
            lobes.append(plane_radius(u, lp, 16.0))
        rad = soft_max(np.array(lobes), 12.0)
    else:
        raise ValueError(family)
    # Gentle, low-frequency weathering (a few percent; never the main shape).
    x, y, z = u[:, 0], u[:, 1], u[:, 2]
    ph = r() * math.tau
    rad = rad * (1 + 0.025 * np.sin(x * 2.3 + z * 1.7 + ph) * np.sin(y * 2.1 - x * 1.3 + ph * 0.7))
    p = u * rad[:, None] * scale[None, :]
    if family in ('layered', 'shelf'):
        # Bedding: soft grooves between irregular horizontal layers (thickness varies with variant).
        layers = (3 + variant % 2) if family == 'layered' else 2
        top, bot = p[:, 1].max(), p[:, 1].min()
        wav = 0.14 * np.sin(p[:, 0] * 1.3 + ph) + 0.09 * np.sin(p[:, 2] * 1.9 - ph) + 0.05 * p[:, 0]
        f = (p[:, 1] - bot + wav) / (top - bot) * layers
        g = np.exp(-((f - np.round(f)) / 0.22) ** 2) * (np.abs(f - layers) > 0.5) * (f > 0.5)
        side = np.clip(1 - np.abs(u[:, 1]) * 1.6, 0, 1)
        depth = 0.08 if family == 'layered' else 0.05
        # Each layer weathers back a different amount (a soft step between layers).
        steps = np.array([0.0] + [(0.15 if family == 'layered' else 0.07) * (r() - 0.3) for _ in range(layers + 1)])
        li = np.clip(np.floor(f), 0, layers).astype(int)
        frac = f - np.floor(f)
        blend = np.clip((frac - 0.8) / 0.2, 0, 1)
        inset = steps[li] * (1 - blend) + steps[np.minimum(li + 1, layers)] * blend
        horiz = p[:, [0, 2]]
        norm = np.linalg.norm(horiz, axis=1, keepdims=True) + 1e-9
        p[:, [0, 2]] -= horiz / norm * ((g * depth + inset) * side)[:, None]
        groove = g * side
    if family == 'pillar':
        # Taper toward the top, broad anchored foot, a slight lean.
        t = (p[:, 1] - p[:, 1].min()) / (p[:, 1].max() - p[:, 1].min())
        squeeze = 1.1 - 0.28 * t + 0.06 * np.sin(t * 7 + ph)
        p[:, 0] *= squeeze
        p[:, 2] *= squeeze
        p[:, 0] += (r() - 0.5) * 0.25 * t * t
    # Seat: flatten the base (a soft floor) so it rests on the sand.
    height = p[:, 1].max() - p[:, 1].min()
    floor = p[:, 1].min() + 0.02 * height
    p[:, 1] = np.where(p[:, 1] < floor, floor - 0.04 * (floor - p[:, 1]), p[:, 1])
    # Base at y 0 (a sliver embedded below), footprint centred: callers place rocks on the ground.
    p[:, 1] -= floor
    p[:, 0] -= 0.5 * (p[:, 0].max() + p[:, 0].min())
    p[:, 2] -= 0.5 * (p[:, 2].max() + p[:, 2].min())
    return p, groove


def arch_shape(variant: int):
    """A natural arch: a thick, weathered band swept over a rounded opening, broad at its feet."""
    r = rng(88100 + variant * 53)
    span, rise = (2.2, 1.6, 1.9, 2.0)[variant], (1.5, 1.2, 1.35, 1.45)[variant]
    seg_u, seg_v = 48, 18
    verts, groove = [], []
    for i in range(seg_u + 1):
        s = i / seg_u
        a = math.pi * s
        # Asymmetric curve: one shoulder a little higher and thicker.
        cx = -math.cos(a) * span / 2
        cy = math.sin(a) ** 0.75 * rise * (1 + 0.08 * math.sin(a * 2 + variant))
        foot = 1 + 0.55 * (1 - math.sin(a)) ** 2
        thick = (0.62 + 0.08 * math.sin(s * 9 + variant)) * foot * (1.1 if s < 0.5 else 0.95)
        depth = (0.8 + 0.06 * math.cos(s * 7)) * foot
        tx, ty = math.sin(a) * span / 2, math.cos(a) * rise
        tl = math.hypot(tx, ty)
        tx, ty = tx / tl, ty / tl
        nx, ny = -ty, tx  # in-plane normal (outward of the curve)
        for j in range(seg_v):
            b = j / seg_v * math.tau
            # Soft-planed cross-section: a rounded octagon.
            c, d = math.cos(b), math.sin(b)
            rr = 1 / max(abs(c) ** 4 + abs(d) ** 4, 1e-6) ** (1 / 4)
            # Rocky segments: the band swells and pinches like fused weathered blocks.
            block = 0.5 + 0.5 * math.tanh(3 * math.sin(s * 13 + variant * 1.7))
            rr *= (0.9 + 0.16 * block) * (1 + 0.06 * math.sin(b * 3 + s * 11))
            off_n, off_z = c * rr * thick * 0.5, d * rr * depth * 0.5
            verts.append((cx + nx * off_n, cy + ny * off_n, off_z))
            groove.append(max(0.0, -c) * 0.4)
    faces = []
    for i in range(seg_u):
        for j in range(seg_v):
            a = i * seg_v + j
            b = i * seg_v + (j + 1) % seg_v
            c = (i + 1) * seg_v + (j + 1) % seg_v
            d = (i + 1) * seg_v + j
            faces += [(a, b, c), (a, c, d)]
    p = np.array(verts)
    p[:, 1] -= p[:, 1].min()
    p[:, 1] = np.maximum(p[:, 1], 0.0)
    return p, faces, np.array(groove)


def wall_shape(variant: int):
    """A cave wall section: a broad relief of soft planes and rounded bulges, open behind."""
    r = rng(91100 + variant * 71)
    nu, nv = 40, 28
    w, h = 4.0, 2.8
    bulges = [(r() * w - w / 2, r() * h, 0.9 + 0.5 * r(), 0.5 + 0.3 * r()) for _ in range(5)]
    planes = [(unit([(r() - 0.5) * 1.6, (r() - 0.5) * 1.2, 1]), 0.0) for _ in range(8)]
    verts, groove = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            x, y = i / nu * w - w / 2, j / nv * h
            vals = []
            for bx, by, br, bh in bulges:
                d2 = ((x - bx) ** 2 + (y - by) ** 2) / (br * br)
                vals.append(bh * math.exp(-d2))
            bulge = max(vals) if vals else 0
            # Broad planes: the relief is softly capped by tilted faces (flat weathered planes).
            caps = [0.62 - (n[0] * x + n[1] * (y - h / 2)) * 0.22 for n, _ in planes]
            cap = -math.log(sum(math.exp(-14 * c) for c in caps)) / 14
            z = -math.log(math.exp(-14 * bulge) + math.exp(-14 * cap)) / 14 + 0.03 * math.sin(x * 2.1 + y * 1.3 + variant)
            # Horizontal bedding, softly grooved.
            f = (y + 0.08 * math.sin(x * 1.3)) * 2.2
            g = math.exp(-((f - round(f)) / 0.12) ** 2)
            z -= 0.05 * g
            verts.append((x, y, z))
            groove.append(g * 0.6)
    faces = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            faces += [(a, a + 1, a + nu + 2), (a, a + nu + 2, a + nu + 1)]
    return np.array(verts), faces, np.array(groove)


def tone(p: np.ndarray, normals: np.ndarray, groove: np.ndarray, seed: int) -> np.ndarray:
    """Smooth tone field 0..1: sunlit tops lighter, undersides and grooves darker, broad patches."""
    y = p[:, 1]
    h = (y - y.min()) / max(1e-6, y.max() - y.min())
    up = np.clip(normals[:, 1], -1, 1)
    ph = seed * 0.37
    patch = 0.5 + 0.5 * np.sin(p[:, 0] * 1.1 + p[:, 2] * 0.8 + ph) * np.sin(p[:, 2] * 1.3 - p[:, 0] * 0.5 + ph)
    t = 0.5 + 0.24 * up + 0.16 * h + 0.14 * (patch - 0.5) - 0.4 * groove
    return np.clip(t, 0, 1)


def build_model(family: str, variant: int, detail: int):
    import bmesh  # noqa: PLC0415
    import bpy  # noqa: PLC0415

    if family in ('arch', 'wall'):
        p, faces, groove = (arch_shape if family == 'arch' else wall_shape)(variant)
        p[:, 0] -= 0.5 * (p[:, 0].max() + p[:, 0].min())
        p[:, 2] -= 0.5 * (p[:, 2].max() + p[:, 2].min())
    else:
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
        u = np.array([v.co[:] for v in bm.verts])
        # Blender sphere (z up) -> our y-up directions.
        u = u[:, [0, 2, 1]] * np.array([1, 1, -1])
        u /= np.linalg.norm(u, axis=1, keepdims=True)
        faces = [tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
        p, groove = shape(family, variant, u)
    # Into Blender (z up): relax lightly, then decimate to the tier's budget.
    name = f'{family}_{variant}_{detail}'
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in p], [], faces)
    mesh.update()
    # Groove depth rides along as a vertex attribute so it survives decimation.
    attr = mesh.attributes.new('groove', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', [float(g) for g in groove])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    smooth = obj.modifiers.new('relax', 'LAPLACIANSMOOTH')
    smooth.iterations = 1
    smooth.lambda_factor = 0.15
    smooth.use_volume_preserve = True
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    target = BUDGET[family][0 if detail == 1 else 1]
    dec = obj.modifiers.new('budget', 'DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.use_collapse_triangulate = True
    dec.ratio = min(1.0, target / max(1, len(mesh.polygons)))
    bpy.ops.object.modifier_apply(modifier=dec.name)
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.calc_loop_triangles()
    co = np.array([(v.co[0], v.co[2], -v.co[1]) for v in mesh.vertices])
    gr = np.zeros(len(mesh.vertices))
    mesh.attributes['groove'].data.foreach_get('value', gr)
    tris = [tuple(t.vertices) for t in mesh.loop_triangles]
    # Smooth vertex normals (area-weighted) for the tone field.
    nrm = np.zeros_like(co)
    for a, b, c in tris:
        n = np.cross(co[b] - co[a], co[c] - co[a])
        nrm[[a, b, c]] += n
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
    t = tone(co, nrm, gr, FAMILIES.index(family) * 10 + variant)
    return co, tris, t, obj


def compact(co, tris, t) -> dict:
    return {
        'v': [int(round(x * 1000)) for p in co for x in p],
        'f': [i for tri in tris for i in tri],
        'vt': [int(round(x * 100)) for x in t],
    }


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    out, report = {}, []
    for fi, family in enumerate(FAMILIES):
        for variant in range(VARIANTS):
            for detail in (1, 0):
                co, tris, t, obj = build_model(family, variant, detail)
                key = f'{family}_{variant}_{detail}'
                out[key] = compact(co, tris, t)
                obj.location = (variant * 5.0, fi * 5.0, -detail * 5.0)
                report.append(f'{key}: {len(tris)} triangles')
                print(report[-1])
    (HERE.parent / 'sources').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE.parent / 'sources' / 'rock-library.blend'), compress=True)
    target = ROOT / 'src/environment/shared/rockMeshes.ts'
    lines = [
        '// Generated by tools/art/lowpoly/rocks/rock_library.py from its Blender source',
        '// (tools/art/lowpoly/sources/rock-library.blend). Do not edit by hand.',
        "import type { CompactMesh } from './compactMesh';",
        '',
        '/** Rock models `${family}_${variant}_${detail}` (detail 1 near, 0 far). */',
        'export const ROCK_MESHES: Readonly<Record<string, CompactMesh>> = {',
    ]
    for name, d in out.items():
        lines.append(f'  {name}: {json.dumps(d, separators=(",", ":"))},')
    lines.append('};')
    lines.append(f'/** Designed variants per rock family. */\nexport const ROCK_VARIANTS = {VARIANTS};')
    target.write_text('\n'.join(lines) + '\n')
    (HERE.parent / 'sources' / 'rock-library-report.txt').write_text('\n'.join(report) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    build()
