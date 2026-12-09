"""Pass 027A: the redesigned coral library, authored in Blender.

    python3 tools/art/lowpoly/coral_library.py

Writes `src/environment/shared/coralMeshes.ts` and the editable Blender source
`tools/art/lowpoly/sources/coral-library.blend` (one object per family, shape and detail level).

Modelling (each family uses the Blender tool that suits its growth form):

- staghorn, cauliflower, finger leather, sea fan: a designed growth *skeleton* (vertices and edges
  with per-vertex radii) grown into ONE continuous mesh by the Skin modifier, softened with one
  Subdivision level, then collapse-decimated into deliberate facets. Branches grow out of their
  parents: no capped tubes pushed together.
- boulder (massive) and lobed soft coral: Metaball masses (fused irregular lobes), decimated.
- brain: a dome whose surface is displaced along designed meandering ridge paths, so ridges and
  channels exist in the geometry; decimated.
- plates (table, shelf, lettuce) and the mushroom leather coral's cap: thin solid surfaces with
  irregular outlines, cupping, curled and folded edges, tapered towards the rim.
- tube sponges: tubes with real recessed openings and readable rims on a shared base.

Every triangle carries a TONE (0 = deep interior/groove, 1 = growth tip). The runtime maps tones
through a palette chosen independently of the shape, so shape and colour vary separately. Near and
far levels decimate the same model, so they share one silhouette.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mesh_orient import orient_faces  # noqa: E402  (Pass 027D: consistent winding)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SHAPES = 3
# Family heights (the envelopes placements and colliders were tuned to) and widest footprint.
HEIGHT = {'branching': 1.08, 'cauliflower': 0.7, 'massive': 0.83, 'brain': 0.83, 'plate': 0.8,
          'sponge': 0.95, 'soft': 0.93, 'fan': 0.94}
MAX_HALF_WIDTH = 0.85
# Facet budgets (near level); the far level keeps 45 % of the near facets.
BUDGET = {'branching': 1500, 'cauliflower': 900, 'massive': 760, 'brain': 1000, 'plate': 640,
          'sponge': 760, 'soft': 640, 'fan': 1000}


def rng(family: str, shape: int):
    return np.random.default_rng(sum(map(ord, family)) * 7919 + shape * 104729 + 27)


# ====================================================================== Blender helpers


def _link(obj):
    import bpy  # noqa: PLC0415

    bpy.context.collection.objects.link(obj)
    return obj


def skin_object(name, points, edges, radii, root=0, subdivide=1):
    """A continuous mesh grown over a skeleton (Blender z-up points)."""
    import bpy  # noqa: PLC0415

    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in points], [tuple(e) for e in edges], [])
    me.update()
    obj = _link(bpy.data.objects.new(name, me))
    obj.modifiers.new('skin', 'SKIN')
    sv = me.skin_vertices[0].data
    for i, r in enumerate(radii):
        sv[i].radius = (r, r)
    sv[root].use_root = True
    if subdivide:
        obj.modifiers.new('soften', 'SUBSURF').levels = subdivide
    return realise(obj, name)


def meta_object(name, balls, resolution=0.06, threshold=0.6):
    import bpy  # noqa: PLC0415

    mb = bpy.data.metaballs.new(name)
    mb.resolution = resolution
    mb.threshold = threshold
    obj = _link(bpy.data.objects.new(name + '_meta', mb))
    for co, r, scale in balls:
        e = mb.elements.new()
        e.co = co
        e.radius = r
        if scale is not None:
            e.type = 'ELLIPSOID'
            e.size_x, e.size_y, e.size_z = scale
    return realise(obj, name)


def mesh_object(name, verts, faces):
    import bpy  # noqa: PLC0415

    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    return _link(bpy.data.objects.new(name, me))


def realise(obj, name):
    """Apply modifiers / convert to a plain mesh object."""
    import bpy  # noqa: PLC0415

    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    out = _link(bpy.data.objects.new(name, me))
    bpy.data.objects.remove(obj)
    return out


def decimate(obj, target):
    import bpy  # noqa: PLC0415

    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if tris <= target:
        return
    mod = obj.modifiers.new('facets', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = target / tris
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def triangles(obj):
    """Game-space (y-up) positions and triangles of a Blender object."""
    me = obj.data
    me.calc_loop_triangles()
    v = np.array([(p.co.x, p.co.z, -p.co.y) for p in me.vertices])
    f = np.array([tuple(t.vertices) for t in me.loop_triangles], dtype=int)
    return v, f


# ====================================================================== skeleton growth


class Skeleton:
    def __init__(self):
        self.p: list[np.ndarray] = []
        self.r: list[float] = []
        self.e: list[tuple[int, int]] = []
        self.tips: list[int] = []

    def add(self, p, r, parent=None):
        self.p.append(np.asarray(p, float))
        self.r.append(float(r))
        i = len(self.p) - 1
        if parent is not None:
            self.e.append((parent, i))
        return i

    def limb(self, start, direction, length, r0, r1, rnd, segments=3, curl=0.18, rise=0.25):
        """A gently bending tapered limb from vertex `start`; returns its vertex ids."""
        d = np.asarray(direction, float)
        d /= np.linalg.norm(d)
        ids = [start]
        p = self.p[start].copy()
        side = np.cross(d, [0, 0, 1.0])
        if np.linalg.norm(side) < 1e-3:
            side = np.array([1.0, 0, 0])
        side /= np.linalg.norm(side)
        bend = rnd.uniform(-curl, curl)
        for s in range(1, segments + 1):
            t = s / segments
            # Bend sideways and curve upward as it grows (corals grow towards the light).
            d = d + side * bend / segments + np.array([0, 0, rise / segments])
            d /= np.linalg.norm(d)
            p = p + d * length / segments
            ids.append(self.add(p, r0 + (r1 - r0) * t, ids[-1]))
        return ids


def to_blender(points):
    return [(p[0], p[1], p[2]) for p in points]


# ====================================================================== tone helpers


def tone_by_height(v, f, lo=0.22, hi=0.82, tip=0.92, tip_share=0.1, power=1.2):
    """Darker base, lighter growth; the top `tip_share` of the colony is the restrained tip tone."""
    y = v[f].mean(1)[:, 1]
    h = (y - v[:, 1].min()) / max(1e-6, v[:, 1].max() - v[:, 1].min())
    t = lo + (hi - lo) * h ** power
    return np.where(h > 1 - tip_share, tip, t)


def face_normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]


# ====================================================================== families


def staghorn(shape, rnd):
    """Acropora-like: a short trunk, primaries that keep a leading branch and throw side branches
    from along their length (sympodial growth), tapering to rounded tips. Irregular azimuths and
    lengths; strong negative space. 0 tall open, 1 broad spreading, 2 compact irregular."""
    sk = Skeleton()
    base = sk.add((0, 0, 0), 0.13)
    hub = sk.add((rnd.uniform(-0.04, 0.04), rnd.uniform(-0.04, 0.04), 0.09), 0.11, base)
    plan = [
        dict(primaries=5, elev=(0.85, 1.15), seg=0.2, segs=(3, 5), r=0.085, side=0.55, depth=2),
        dict(primaries=5, elev=(0.3, 0.6), seg=0.2, segs=(3, 4), r=0.08, side=0.6, depth=2),
        dict(primaries=6, elev=(0.75, 1.15), seg=0.13, segs=(2, 4), r=0.08, side=0.65, depth=3),
    ][shape]
    az0 = rnd.uniform(0, math.tau)
    tip_r = 0.04

    def grow(start, az, el, r, depth):
        n = int(rnd.integers(plan['segs'][0], plan['segs'][1] + 1)) - (2 - depth if depth < 2 else 0)
        n = max(2, n)
        at, cur_r = start, r
        for k in range(n):
            # The leader bends a little and climbs towards the light.
            az += rnd.uniform(-0.18, 0.18)
            el = min(1.45, el + rnd.uniform(0.0, 0.18) + (0.12 if shape == 1 else 0.0))
            length = plan['seg'] * rnd.uniform(0.8, 1.2)
            d = np.array([math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)])
            cur_r = max(tip_r, cur_r * 0.88)
            nxt = sk.add(sk.p[at] + d * length, cur_r, at)
            # Side branches leave from along the leader, alternating sides, not only at its end.
            if depth > 0 and k < n - 1 and rnd.random() < plan['side']:
                side = 1 if (k + depth) % 2 else -1
                grow(nxt, az + side * rnd.uniform(0.5, 0.9), max(0.35, el - rnd.uniform(0.1, 0.35)),
                     cur_r * 0.82, depth - 1)
            at = nxt
        sk.tips.append(at)

    for i in range(plan['primaries']):
        az = az0 + i / plan['primaries'] * math.tau + rnd.uniform(-0.5, 0.5)
        grow(hub, az, rnd.uniform(*plan['elev']), plan['r'], plan['depth'])
    return sk


def cauliflower(shape, rnd):
    """Pocillopora-like: a broad base with short, thick, densely forking lobed branches."""
    sk = Skeleton()
    base = sk.add((0, 0, 0), 0.16)
    hub = sk.add((0, 0, 0.12), 0.15, base)
    primaries = [7, 9, 6][shape]
    spread = [0.95, 1.2, 0.8][shape]
    for i in range(primaries):
        az = i / primaries * math.tau + rnd.uniform(-0.4, 0.4)
        elev = rnd.uniform(0.45, 1.25) if shape != 1 else rnd.uniform(0.3, 0.9)
        d = (math.cos(az) * math.cos(elev) * spread, math.sin(az) * math.cos(elev) * spread, math.sin(elev))
        ids = sk.limb(hub, d, rnd.uniform(0.16, 0.24), 0.085, 0.07, rnd, segments=2, curl=0.3, rise=0.3)
        for k in range(rnd.integers(2, 4)):
            a2 = az + rnd.uniform(-0.9, 0.9)
            e2 = min(1.4, elev + rnd.uniform(0.1, 0.5))
            d2 = (math.cos(a2) * math.cos(e2), math.sin(a2) * math.cos(e2), math.sin(e2))
            sub = sk.limb(ids[-1], d2, rnd.uniform(0.08, 0.14), 0.065, 0.06, rnd, segments=1)
            sk.tips.append(sub[-1])
    return sk


def finger_leather(shape, rnd):
    """Finger leather coral: a fleshy trunk dividing into soft, closed, rounded lobes."""
    sk = Skeleton()
    base = sk.add((0, 0, 0), 0.14)
    trunk = sk.limb(base, (rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1), 1), 0.22, 0.13, 0.11, rnd, segments=2, curl=0.1)
    for i in range(rnd.integers(5, 8)):
        az = rnd.uniform(0, math.tau)
        elev = rnd.uniform(0.7, 1.35)
        d = (math.cos(az) * math.cos(elev), math.sin(az) * math.cos(elev), math.sin(elev))
        ids = sk.limb(trunk[-1], d, rnd.uniform(0.25, 0.45), 0.085, 0.07, rnd, segments=3, curl=0.35, rise=0.3)
        sk.tips.append(ids[-1])
    return sk


def sea_fan(shape, rnd):
    """Gorgonian: a narrow holdfast, irregular primaries spreading in one plane, secondary
    branching and fused cross-links (an open net, not a binary tree)."""
    sk = Skeleton()
    base = sk.add((0, 0, 0), 0.04)
    stem = sk.limb(base, (0, 0, 1), 0.12, 0.034, 0.03, rnd, segments=1, curl=0)
    width = [1.0, 0.65, 1.15][shape]
    tilt = [0.0, 0.0, 0.35][shape]
    primaries = [6, 4, 5][shape]
    rows = []
    for i in range(primaries):
        ang = -width + 2 * width * i / (primaries - 1) + tilt + rnd.uniform(-0.12, 0.12)
        d = (math.sin(ang), rnd.uniform(-0.04, 0.04), math.cos(ang))
        length = rnd.uniform(0.6, 0.85) * ([0.9, 1.15, 0.95][shape])
        ids = sk.limb(stem[-1], d, length, 0.024, 0.012, rnd, segments=5, curl=0.25, rise=0.15)
        rows.append(ids)
        # Secondary branches leave each primary on alternating sides.
        for k, at in enumerate(ids[1:-1]):
            side = 1 if k % 2 else -1
            a2 = ang + side * rnd.uniform(0.35, 0.7)
            d2 = (math.sin(a2), rnd.uniform(-0.03, 0.03), math.cos(a2))
            sub = sk.limb(at, d2, rnd.uniform(0.12, 0.22), 0.012, 0.008, rnd, segments=2, curl=0.3, rise=0.1)
            sk.tips.append(sub[-1])
    # Fused cross-links between neighbouring primaries: the fan's net.
    for a, b in zip(rows, rows[1:]):
        for k in (2, 4):
            if k < len(a) and k < len(b) and rnd.random() < 0.7:
                pa, pb = sk.p[a[k]], sk.p[b[k]]
                if np.linalg.norm(pa - pb) < 0.35:
                    mid = sk.add((pa + pb) / 2 + np.array([0, 0, 0.02]), 0.008, a[k])
                    sk.e.append((mid, b[k]))
    return sk


def boulder(shape, rnd):
    """Massive coral: fused irregular lobes over a flattened base (Metaballs)."""
    balls = [((0, 0, 0.05), 0.62, (1.0, 0.95, 1.05))]
    lobes = [3, 5, 6][shape]
    for i in range(lobes):
        a = i / lobes * math.tau + rnd.uniform(-0.5, 0.5)
        d = rnd.uniform(0.25, 0.42) * ([1.0, 1.0, 1.25][shape])
        z = rnd.uniform(0.0, 0.18) * ([1.0, 1.0, 0.6][shape])
        balls.append(((math.cos(a) * d, math.sin(a) * d, z), rnd.uniform(0.28, 0.4), None))
    if shape == 2:  # broad encrusting boulder: low and spreading
        balls = [(c, r, s) for c, r, s in balls]
        balls[0] = ((0, 0, 0.12), 0.6, (1.3, 1.1, 0.5))
    return balls


def brain(shape, rnd, rings, sides):
    """A dome with meandering ridges and channels in the geometry.
    Ridge paths: random walks on the dome that turn smoothly, so they wind and branch."""
    paths = []
    for _ in range([7, 9, 6][shape]):
        th = rnd.uniform(0, math.tau)
        ph = rnd.uniform(0.15, 1.3)
        heading = rnd.uniform(0, math.tau)
        pts = []
        for _ in range(60):
            heading += rnd.normal(0, 0.35)
            th += math.cos(heading) * 0.06
            ph = min(1.45, max(0.08, ph + math.sin(heading) * 0.05))
            pts.append((th, ph))
        paths.append(pts)

    def ridge(th, ph):
        best = 9.0
        for pts in paths:
            for a, b in pts[::2]:
                d = math.hypot((th - a + math.pi) % math.tau - math.pi, (ph - b) * 1.4)
                best = min(best, d)
        return best

    verts, faces, heights = [], [], []
    width = [1.0, 1.08, 0.94][shape]
    for i in range(rings + 1):
        ph = (i / rings) * (math.pi / 2)  # 0 at the rim .. pi/2 at the crown
        for j in range(sides):
            th = j / sides * math.tau
            # Channels between ridges: distance to the nearest ridge path, smoothed.
            d = ridge(th, math.pi / 2 - ph)
            h = 0.045 * math.exp(-(d / 0.07) ** 2)
            r = (0.74 + h) * math.cos(ph) * width
            z = (0.7 + h) * math.sin(ph) * (1 - 0.18 * (1 - math.sin(ph)))
            verts.append((r * math.cos(th), r * math.sin(th), z))
            heights.append(h)
    for i in range(rings):
        for j in range(sides):
            a, b = i * sides + j, i * sides + (j + 1) % sides
            c, d = (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j
            faces += [(a, b, c), (a, c, d)]
    crown = len(verts)
    verts.append((0, 0, 0.7))
    heights.append(0.0)
    for j in range(sides):
        faces.append((rings * sides + j, rings * sides + (j + 1) % sides, crown))
    bottom = len(verts)
    verts.append((0, 0, 0))
    heights.append(0.0)
    for j in range(sides):
        faces.append(((j + 1) % sides, j, bottom))
    return verts, faces, np.array(heights)


def knoll_dome(shape, rnd, rings, sides):
    """Boulder coral: a hemispherical mound covered in broad rounded knolls (Porites-like),
    flattened at its attachment. Returns verts, faces in Blender space."""
    knolls = [(rnd.uniform(0, math.tau), rnd.uniform(0.15, 1.35), rnd.uniform(0.14, 0.3), rnd.uniform(0.04, 0.08))
              for _ in range(14)]
    verts, faces = [], []
    for i in range(rings + 1):
        ph = (i / rings) * (math.pi / 2)
        for j in range(sides):
            th = j / sides * math.tau
            el = math.pi / 2 - ph
            lift = 0.0
            for kt, kp, kr, kh in knolls:
                d = math.hypot((th - kt + math.pi) % math.tau - math.pi, (el - kp) * 1.3)
                lift += kh * math.exp(-(d / kr) ** 2)
            r = (0.7 + lift) * math.cos(ph) * (1 + 0.08 * math.sin(th * 2 + knolls[0][0]))
            z = (0.66 + lift) * math.sin(ph)
            verts.append((r * math.cos(th), r * math.sin(th), z))
    for i in range(rings):
        for j in range(sides):
            a, b = i * sides + j, i * sides + (j + 1) % sides
            c, d = (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j
            faces += [(a, b, c), (a, c, d)]
    crown = len(verts)
    verts.append((0, 0, verts[rings * sides][2]))
    for j in range(sides):
        faces.append((rings * sides + j, rings * sides + (j + 1) % sides, crown))
    bottom = len(verts)
    verts.append((0, 0, 0))
    for j in range(sides):
        faces.append(((j + 1) % sides, j, bottom))
    return verts, faces


def plate_surface(name, outline, cup, curl, fold, lift, tilt, thick, rings, sides, rnd):
    """One thin plate: an irregular outline, cupped and curled, optionally folded (lettuce),
    tapering from `thick` at the root to a thin rim. Returns verts, faces, per-vertex part."""
    top, bot, verts, part = [], [], [], []
    for i in range(rings + 1):
        t = i / rings
        for j in range(sides):
            a = j / sides * math.tau
            r = t * outline(a)
            z = lift + cup * t * t + curl * max(0, t - 0.7) ** 2 * 6 + fold * math.sin(a * 5 + rnd.uniform(0, 0.3)) * t ** 2
            z += tilt[0] * r * math.cos(a) + tilt[1] * r * math.sin(a)
            th = thick * (1 - 0.75 * t)
            top.append(len(verts))
            verts.append((r * math.cos(a), r * math.sin(a), z + th / 2))
            part.append(0.45 + 0.4 * t)
            bot.append(len(verts))
            verts.append((r * math.cos(a), r * math.sin(a), z - th / 2))
            part.append(0.18)
    faces = []
    for i in range(rings):
        for j in range(sides):
            k = (j + 1) % sides
            a, b, c, d = i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j
            faces += [(top[a], top[b], top[c]), (top[a], top[c], top[d])]
            faces += [(bot[a], bot[c], bot[b]), (bot[a], bot[d], bot[c])]
    o = rings * sides
    for j in range(sides):
        k = (j + 1) % sides
        faces += [(top[o + j], bot[o + j], bot[o + k]), (top[o + j], bot[o + k], top[o + k])]
    return verts, faces, part


def plates(shape, rnd, sides):
    """0 broad table, 1 layered shelves, 2 folded lettuce."""
    verts, faces, part = [], [], []

    def add(vs, fs, ps):
        off = len(verts)
        verts.extend(vs)
        faces.extend([tuple(x + off for x in f) for f in fs])
        part.extend(ps)

    def outline(scale, lobes):
        ph = [rnd.uniform(0, math.tau) for _ in range(3)]
        return lambda a: scale * (0.82 + 0.12 * math.sin(a * lobes + ph[0]) + 0.08 * math.sin(a * (lobes + 2) + ph[1]))

    if shape == 0:
        # Table coral: a broad, flat-topped, lobed plate close over a short, stout stalk that
        # flares into it (not a mushroom on a stem).
        add(*plate_surface('t', outline(0.95, 3), 0.05, 0.04, 0.0, 0.34, (0.04, -0.03), 0.07, 5, sides, rnd))
        stem = Skeleton()
        b = stem.add((0, 0, 0), 0.2)
        m = stem.add((0.02, 0, 0.2), 0.15, b)
        stem.add((0.03, 0, 0.33), 0.24, m)
        return verts, faces, part, stem
    if shape == 1:
        # Layered shelves whorling out of one core, each attached at the core and reaching out
        # in its own direction (overlapping, with gaps between tiers).
        for k in range(4):
            a = k * 2.2 + rnd.uniform(-0.4, 0.4)
            reach = rnd.uniform(0.6, 0.8)
            lobes = outline(reach, 2)
            # A half-plate: the outline only on the outward side, the root tucked into the core.
            shaped = lambda q, a=a, lobes=lobes: lobes(q) * (0.35 + 0.65 * max(0.0, math.cos(q - a)) ** 0.6)  # noqa: E731
            vs, fs, ps = plate_surface('s', shaped, 0.04, 0.06, 0.0, 0.12 + k * 0.13,
                                       (0.1 * math.cos(a), 0.1 * math.sin(a)), 0.05, 4, sides, rnd)
            add(vs, fs, ps)
        # A broad, low encrusting core the shelves grow from (a base, not a stalk).
        core = Skeleton()
        b = core.add((0, 0, 0), 0.36)
        # Tall and thick enough to reach every shelf root (the top shelves floated before).
        core.limb(b, (0, 0, 1), 0.68, 0.3, 0.2, rnd, segments=2, curl=0.1)
        return verts, faces, part, core
    # Lettuce: one ruffled cup, its rim folded up and down in broad frills.
    ph = rnd.uniform(0, math.tau)
    rings, n = 6, sides * 2
    top, bot = [], []
    for i in range(rings + 1):
        t = i / rings
        for j in range(n):
            q = j / n * math.tau
            r = 0.12 + t * 0.6 * (0.85 + 0.15 * math.sin(q * 3 + ph))
            z = 0.12 + t * 0.45 + 0.16 * t ** 2 * math.sin(q * 6 + ph)
            th = 0.05 * (1 - 0.7 * t)
            top.append(len(verts))
            verts.append((r * math.cos(q), r * math.sin(q), z + th / 2))
            part.append(0.45 + 0.4 * t)
            bot.append(len(verts))
            verts.append((r * math.cos(q) * 0.98, r * math.sin(q) * 0.98, z - th / 2))
            part.append(0.2)
    for i in range(rings):
        for j in range(n):
            k = (j + 1) % n
            a, b, c, d = i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j
            faces += [(top[a], top[b], top[c]), (top[a], top[c], top[d])]
            faces += [(bot[a], bot[c], bot[b]), (bot[a], bot[d], bot[c])]
    o = rings * n
    for j in range(n):
        k = (j + 1) % n
        faces += [(top[o + j], bot[o + j], bot[o + k]), (top[o + j], bot[o + k], top[o + k])]
    core = Skeleton()
    b = core.add((0, 0, 0), 0.17)
    core.limb(b, (0, 0, 1), 0.16, 0.15, 0.13, rnd, segments=1, curl=0.0)
    return verts, faces, part, core


def sponges(shape, rnd, sides):
    """Tube sponges with recessed openings and readable rims: 0 barrel, 1 short fingers,
    2 tall irregular cluster. Returns verts, faces, per-face tone."""
    verts, faces, tones = [], [], []
    plan = [
        dict(n=2, h=(0.55, 0.85), w=(0.16, 0.22), lean=0.15),
        dict(n=7, h=(0.25, 0.5), w=(0.06, 0.09), lean=0.35),
        dict(n=5, h=(0.55, 1.0), w=(0.07, 0.11), lean=0.25),
    ][shape]
    for k in range(plan['n']):
        a = rnd.uniform(0, math.tau)
        rr = math.sqrt(rnd.random()) * (0.18 if shape else 0.12)
        cx, cy = math.cos(a) * rr, math.sin(a) * rr
        h, w = rnd.uniform(*plan['h']), rnd.uniform(*plan['w'])
        lean = np.array([math.cos(a), math.sin(a)]) * plan['lean'] * rnd.uniform(0.3, 1)
        rings = 5
        ring_ids = []
        for i in range(rings + 1):
            t = i / rings
            bulge = 1 + (0.35 * math.sin(t * math.pi) if shape == 0 else 0.08 * math.sin(t * math.pi * 1.5))
            r = w * bulge * (0.92 + 0.08 * t)
            c = np.array([cx, cy]) + lean * t * t * h
            ring_ids.append(len(verts))
            for j in range(sides):
                q = j / sides * math.tau + (0.3 if i % 2 else 0)
                wob = 1 + 0.06 * math.sin(q * 3 + k)
                verts.append((c[0] + math.cos(q) * r * wob, c[1] + math.sin(q) * r * wob, t * h))
        def ring(i):
            return [ring_ids[i] + j for j in range(sides)]
        for i in range(rings):
            lo, hi = ring(i), ring(i + 1)
            tone = 0.3 + 0.45 * (i / rings)
            for j in range(sides):
                m = (j + 1) % sides
                faces += [(lo[j], lo[m], hi[m]), (lo[j], hi[m], hi[j])]
                tones += [tone, tone]
        # Rim (thickness) and the recessed interior down 55 % of the tube.
        top = ring(rings)
        c = np.array([cx, cy]) + lean * h
        inner_top, inner_low = [], []
        for j in range(sides):
            q = j / sides * math.tau + (0.3 if rings % 2 else 0)
            inner_top.append(len(verts))
            verts.append((c[0] + math.cos(q) * w * 0.72, c[1] + math.sin(q) * w * 0.72, h - 0.01))
        cl = np.array([cx, cy]) + lean * 0.45 ** 2 * h
        for j in range(sides):
            q = j / sides * math.tau
            inner_low.append(len(verts))
            verts.append((cl[0] + math.cos(q) * w * 0.62, cl[1] + math.sin(q) * w * 0.62, h * 0.45))
        floor = len(verts)
        verts.append((cl[0], cl[1], h * 0.42))
        for j in range(sides):
            m = (j + 1) % sides
            faces += [(top[j], top[m], inner_top[m]), (top[j], inner_top[m], inner_top[j])]
            tones += [0.78, 0.78]
            faces += [(inner_top[j], inner_top[m], inner_low[m]), (inner_top[j], inner_low[m], inner_low[j])]
            tones += [0.08, 0.08]
            faces.append((inner_low[j], inner_low[m], floor))
            tones.append(0.02)
    return verts, faces, tones


def mushroom_cap(rnd, sides):
    """Toadstool leather coral cap: a domed, wavy-rimmed fleshy disc on a stalk."""
    ph = [rnd.uniform(0, math.tau) for _ in range(2)]
    outline = lambda a: 0.55 * (0.88 + 0.1 * math.sin(a * 3 + ph[0]) + 0.05 * math.sin(a * 5 + ph[1]))  # noqa: E731
    vs, fs, ps = plate_surface('cap', outline, -0.16, -0.06, 0.04, 0.6, (0.04, 0.02), 0.16, 5, sides, rnd)
    stalk = Skeleton()
    b = stalk.add((0, 0, 0), 0.15)
    stalk.limb(b, (0.06, 0.02, 1), 0.6, 0.13, 0.1, rnd, segments=2, curl=0.08)
    return vs, fs, ps, stalk


# ====================================================================== build one model


def build_model(family, shape, detail):
    """Returns (v, f, tone per triangle) in game space, normalised to the family envelope."""
    import bpy  # noqa: PLC0415

    rnd = rng(family, shape)
    name = f'{family}_{shape}_{detail}'
    budget = BUDGET[family] if detail else int(BUDGET[family] * 0.45)
    if family in ('branching', 'cauliflower', 'fan') or (family == 'soft' and shape == 1):
        sk = {'branching': staghorn, 'cauliflower': cauliflower, 'fan': sea_fan,
              'soft': finger_leather}[family](shape, rnd)
        obj = skin_object(name, to_blender(sk.p), sk.e, sk.r, subdivide=1 if family != 'fan' else 0)
        decimate(obj, budget)
        v, f = triangles(obj)
        tone = tone_by_height(v, f, *((0.3, 0.7, 0.88, 0.06) if family == 'cauliflower' else (0.24, 0.78, 0.9, 0.08)))
    elif family == 'massive' and shape == 0:
        vs, fs = knoll_dome(shape, rnd, 22, 44)
        obj = mesh_object(name, vs, fs)
        decimate(obj, budget)
        v, f = triangles(obj)
        n = face_normals(v, f)
        tone = 0.42 + 0.3 * np.clip(n[:, 1], 0, 1)
        tone = np.where(v[f].mean(1)[:, 1] < 0.03, 0.2, tone)
    elif family == 'massive' or (family == 'soft' and shape == 2):
        # Lobed soft coral: a fleshy column with broad, irregular lobes stacked up and out of it.
        balls = boulder(shape, rnd) if family == 'massive' else [
            ((rnd.uniform(-0.14, 0.14), rnd.uniform(-0.14, 0.14), 0.25 + 0.12 * k), rnd.uniform(0.18, 0.26),
             (1.15, 0.65, 0.55)) for k in range(6)] + [((0, 0, 0.18), 0.26, (0.8, 0.8, 1.2))]
        obj = meta_object(name, balls, resolution=0.05 if detail else 0.08)
        me = obj.data
        me.calc_normals_split() if hasattr(me, 'calc_normals_split') else None
        # Corallite relief on the massive colonies: shallow rounded knolls over the surface, so a
        # boulder coral reads as living coral, not a painted rock. Flatten the attachment base.
        for p in me.vertices:
            x, y, z = p.co
            if family == 'massive':
                bump = 0.018 * (math.sin(x * 23 + 1.3) * math.sin(y * 21) * math.sin(z * 19 + 0.7))
                p.co += p.normal * bump * min(1.0, z * 8)
            p.co.z = max(p.co.z, 0.0)
        decimate(obj, budget)
        v, f = triangles(obj)
        n = face_normals(v, f)
        tone = 0.4 + 0.3 * np.clip(n[:, 1], 0, 1) + 0.08 * np.sin(v[f].mean(1)[:, 0] * 7)
        tone = np.where(v[f].mean(1)[:, 1] < 0.03, 0.2, tone)
    elif family == 'brain':
        vs, fs, h = brain(shape, rnd, 26, 52)
        obj = mesh_object(name, vs, fs)
        decimate(obj, budget)
        v, f = triangles(obj)
        # Tone from the ridge height of each face's centre (ridges lighter, channels deeper).
        dome = np.linalg.norm(v[f].mean(1) * np.array([1, 0, 1]), axis=1)
        y = v[f].mean(1)[:, 1]
        el = np.arctan2(y, np.maximum(1e-6, dome))
        expected = 0.74 * np.cos(el) ** 2 + 0.7 * np.sin(el) ** 2
        rad = np.sqrt(dome ** 2 + y ** 2)
        tone = np.clip(0.35 + (rad - expected * 0.98) * 9, 0.2, 0.8)
        tone = np.where(y < 0.02, 0.2, tone)
    elif family == 'plate' or (family == 'soft' and shape == 0):
        if family == 'plate':
            vs, fs, part, core = plates(shape, rnd, 14 if detail else 10)
        else:
            vs, fs, part, core = mushroom_cap(rnd, 14 if detail else 10)
        surf = mesh_object(name + '_surf', vs, fs)
        stem = skin_object(name + '_stem', to_blender(core.p), core.e, core.r, subdivide=1)
        decimate(stem, 160 if detail else 80)
        sv, sf = triangles(stem)
        pv, pf = triangles(surf)
        bpy.data.objects.remove(stem)
        decimate(surf, budget - len(sf))
        pv, pf = triangles(surf)
        # Plate tone: by distance from its own centre-line (rim lighter), underside deeper.
        n = face_normals(pv, pf)
        c = pv[pf].mean(1)
        rim = np.linalg.norm(c[:, [0, 2]], axis=1)
        ptone = np.where(n[:, 1] < -0.2, 0.2, 0.45 + 0.4 * np.clip(rim / max(1e-6, rim.max()), 0, 1))
        stone = np.full(len(sf), 0.3)
        v = np.vstack([pv, sv])
        f = np.vstack([pf, sf + len(pv)])
        tone = np.concatenate([ptone, stone])
        obj = surf
    elif family == 'sponge':
        vs, fs, tones = sponges(shape, rnd, 9 if detail else 7)
        base = meta_object(name + '_base', [((0, 0, 0.02), 0.2 if shape else 0.18, (1.3, 1.3, 0.5))], resolution=0.06)
        for p in base.data.vertices:
            p.co.z = max(p.co.z, 0.0)
        decimate(base, 90 if detail else 50)
        bv, bf = triangles(base)
        bpy.data.objects.remove(base)
        obj = mesh_object(name, vs, fs)
        tv = np.array([(x, z, -y) for x, y, z in vs])
        v = np.vstack([tv, bv])
        f = np.vstack([np.array(fs), bf + len(tv)])
        tone = np.concatenate([np.array(tones), np.full(len(bf), 0.25)])
    else:
        raise ValueError(family)
    return normalise(v, f, family), f, np.clip(tone, 0, 1), obj


def normalise(v, f, family):
    v = v.copy()
    lo, hi = v.min(0), v.max(0)
    v[:, 0] -= (lo[0] + hi[0]) / 2
    v[:, 2] -= (lo[2] + hi[2]) / 2
    v[:, 1] -= lo[1]
    k = HEIGHT[family] / max(1e-6, hi[1] - lo[1])
    half = max(np.abs(v[:, 0]).max(), np.abs(v[:, 2]).max()) * k
    if half > MAX_HALF_WIDTH:
        k *= MAX_HALF_WIDTH / half
    return v * k


def compact_tone(v, f, tone) -> dict:
    """Positions in millimetres, triangles, and one tone (0..100) per triangle."""
    f = orient_faces([list(map(float, p)) for p in v], [list(map(int, t)) for t in f])
    return {
        'v': [int(round(x * 1000)) for p in v for x in p],
        'f': [int(i) for t in f for i in t],
        't': [int(round(float(x) * 100)) for x in tone],
    }


def sun_coral():
    """Sea-cave sun coral (unchanged Pass 022 shape): cups and a crown of tentacle tips, per-vertex
    colours (`vc`)."""
    rnd = np.random.default_rng(35061)
    cups = {'v': [], 'c': [], 'f': []}
    crowns = {'v': [], 'c': [], 'f': []}

    def vert(m, p, col):
        m['v'].append(np.asarray(p, float))
        m['c'].append(np.asarray(col, float))
        return len(m['v']) - 1

    hexc = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)])  # noqa: E731
    orange, deep, mouth, gold = hexc('#e0661c'), hexc('#c4561a'), hexc('#3a140a'), hexc('#ffc23a')
    for _ in range(9):
        a = rnd.uniform(0, math.tau)
        r = math.sqrt(rnd.random()) * 0.13
        h = 0.04 + rnd.random() * 0.05
        w = 0.018 + rnd.random() * 0.012
        x, z = math.cos(a) * r, math.sin(a) * r
        sides = 7
        ids = []
        for y, rr in [(0.0, w * 0.8), (h * 0.6, w * 0.92), (h, w * 1.05)]:
            ids.append([vert(cups, (x + math.cos(k / sides * math.tau) * rr, y, z + math.sin(k / sides * math.tau) * rr),
                             orange if y > 0.02 else deep) for k in range(sides)])
        for i in range(2):
            for k in range(sides):
                n = (k + 1) % sides
                cups['f'] += [(ids[i][k], ids[i][n], ids[i + 1][n]), (ids[i][k], ids[i + 1][n], ids[i + 1][k])]
        mo = vert(cups, (x, h - 0.006, z), mouth)
        for k in range(sides):
            cups['f'].append((ids[-1][k], ids[-1][(k + 1) % sides], mo))
        base = vert(cups, (x, 0.0, z), deep)
        for k in range(sides):
            cups['f'].append((ids[0][(k + 1) % sides], ids[0][k], base))
        for k in range(8):
            b = k / 8 * math.tau
            root = np.array([x + math.cos(b) * w * 0.85, h, z + math.sin(b) * w * 0.85])
            tip = root + np.array([math.cos(b) * 0.014, 0.024, math.sin(b) * 0.014])
            ring = [vert(crowns, root + np.array([math.cos(q) * 0.0045, 0, math.sin(q) * 0.0045]), gold)
                    for q in np.linspace(0, math.tau, 3, endpoint=False)]
            t = vert(crowns, tip, gold)
            for j in range(3):
                crowns['f'].append((ring[j], ring[(j + 1) % 3], t))

    def linear(c):
        return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

    out = []
    for m in (cups, crowns):
        palette, vc = {}, []
        for c in m['c']:
            q = tuple(round(float(x), 3) for x in linear(c))
            palette.setdefault(q, len(palette))
            vc.append(palette[q])
        faces = orient_faces([list(map(float, p)) for p in m['v']], [list(t) for t in m['f']])
        out.append({'v': [int(round(x * 1000)) for p in m['v'] for x in p], 'f': [i for t in faces for i in t],
                    'vc': vc, 'p': [x for c in palette for x in c]})
    return out


FAMILIES = ['branching', 'cauliflower', 'massive', 'brain', 'plate', 'sponge', 'soft', 'fan']


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    out, report = {}, []
    for fi, family in enumerate(FAMILIES):
        for shape in range(SHAPES):
            for detail in (1, 0):
                v, f, tone, obj = build_model(family, shape, detail)
                key = f'{family}_{shape}_{detail}'
                out[key] = compact_tone(v, f, tone)
                obj.name = key
                obj.location = (shape * 2.4, fi * 2.4, -detail * 2.4)
                report.append(f'{key}: {len(f)} triangles')
                print(report[-1])
    cups, crowns = sun_coral()
    out['sunCoralCups'], out['sunCoralPolyps'] = cups, crowns
    (HERE / 'sources').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'coral-library.blend'), compress=True)
    target = ROOT / 'src/environment/shared/coralMeshes.ts'
    lines = [
        '// Generated by tools/art/lowpoly/coral_library.py from its Blender source',
        '// (tools/art/lowpoly/sources/coral-library.blend). Do not edit by hand.',
        "import type { CompactMesh } from './compactMesh';",
        "export type { CompactMesh } from './compactMesh';",
        '',
        '/** Coral models `${family}_${shape}_${detail}` (detail 1 near, 0 far) and the sun coral. */',
        'export const CORAL_MESHES: Readonly<Record<string, CompactMesh>> = {',
    ]
    for name, d in out.items():
        lines.append(f'  {name}: {json.dumps(d, separators=(",", ":"))},')
    lines.append('};')
    lines.append(f'/** Distinct designed silhouettes per coral family. */\nexport const CORAL_SHAPES = {SHAPES};')
    target.write_text('\n'.join(lines) + '\n')
    (HERE / 'sources' / 'coral-library-report.txt').write_text('\n'.join(report) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    build()
