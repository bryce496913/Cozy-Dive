"""Pass 022 (Blender rebuild): the faceted low-poly coral library.

    python3 tools/art/lowpoly/coral_library.py

Writes `src/environment/shared/coralMeshes.ts` (unindexed flat-shaded triangles with a linear colour
per corner) and the source `tools/art/lowpoly/sources/coral-library.blend`.

Six families, each with four deterministic variants and two detail tiers that share one growth form:

- branching: an encrusting base, tapered primaries that divide into tapered twigs, rounded tips;
- massive: a broad, flattened-based mound of a few large lobes;
- brain: a domed mound with winding ridges and grooves as raised colour bands;
- plate: tiered, overlapping horizontal plates with organic outlines, thick at the root and thin
  at the edge, on an encrusting foot;
- fan: a gorgonian fan in one plane: a branching skeleton with fused cross-links;
- soft: a leather coral: a short thick stalk crowned with clustered, tapering finger lobes.

Every shape keeps the envelope of the coral it replaces (base at y = 0, centred footprint, the
family's height), so placements, collisions and habitat anchors stay valid.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lowpoly as lp  # noqa: E402

ROOT = HERE.parents[2]
VARIANTS = 4
# Family heights (the replaced library's envelopes) and the widest footprint allowed.
HEIGHT = {'branching': 1.08, 'massive': 0.83, 'brain': 0.83, 'plate': 0.8, 'fan': 0.94, 'soft': 0.93}
MAX_HALF_WIDTH = 0.85

PALETTE = {
    'branching': {'base': '#8f5a4a', 'branch': '#d9826d', 'tip': '#f1d3b8'},
    'massive': {'low': '#a98a62', 'high': '#c9ab7f', 'top': '#d8c094'},
    'brain': {'ridge': '#d9b77c', 'groove': '#8e7448', 'base': '#7f6a47'},
    'plate': {'top': '#a07a98', 'rim': '#dcc2d2', 'under': '#7a5d72', 'foot': '#8a7466'},
    'fan': {'trunk': '#7c3550', 'branch': '#b04f6c', 'twig': '#cf7590'},
    'soft': {'stalk': '#c9b98e', 'finger': '#b8a774', 'tip': '#ddd09c'},
}


def rng(family: str, variant: int):
    return np.random.default_rng(sum(map(ord, family)) * 7919 + variant * 104729)


def normalise(b: lp.Builder, family: str) -> None:
    """Base at y = 0, centred footprint, the family's height; footprint capped."""
    p = np.array(b.verts)
    lo, hi = p.min(0), p.max(0)
    p[:, 0] -= (lo[0] + hi[0]) / 2
    p[:, 2] -= (lo[2] + hi[2]) / 2
    p[:, 1] -= lo[1]
    k = HEIGHT[family] / (hi[1] - lo[1])
    half = max(np.abs(p[:, 0]).max(), np.abs(p[:, 2]).max()) * k
    if half > MAX_HALF_WIDTH:
        k *= MAX_HALF_WIDTH / half
    b.verts = list(p * k)


# ====================================================================== shared pieces


def mound(b, part, rings, sides, radius, height, lobes, rnd, ridge=None, flat=0.12):
    """A closed, flattened-based dome; `lobes` [(angle, strength)] bulge its outline, `ridge(a, t)`
    lifts the surface (for brain grooves)."""
    ring_ids = []
    for i in range(rings + 1):
        t = i / rings  # 0 at the base rim .. 1 at the crown
        r = radius * math.sin((1 - t) * math.pi * 0.5 + 0.0001) ** 0.7
        y = height * (math.sin(t * math.pi * 0.5) ** 0.9) * (1 - flat) + height * flat * t
        row = []
        for j in range(sides):
            a = j / sides * math.tau + (0.5 / sides * math.tau if i % 2 else 0)
            bulge = 1 + sum(s * math.cos(a - la) ** 2 * (1 if math.cos(a - la) > 0 else 0) for la, s in lobes)
            lift = ridge(a, t) if ridge else 0.0
            rr = r * bulge * (1 + lift)
            row.append(b.v((math.cos(a) * rr, y * (1 + 0.5 * lift) + rnd.uniform(-0.004, 0.004), math.sin(a) * rr)))
        ring_ids.append(row)
    for i in range(rings):
        lo, hi = ring_ids[i], ring_ids[i + 1]
        for j in range(sides):
            k = (j + 1) % sides
            if i % 2 == 0:
                b.f([lo[j], lo[k], hi[j]], part)
                b.f([lo[k], hi[k], hi[j]], part)
            else:
                b.f([lo[j], lo[k], hi[k]], part)
                b.f([lo[j], hi[k], hi[j]], part)
    crown = b.v((0.0, height * 1.0, 0.0))
    top = ring_ids[-1]
    for j in range(sides):
        b.f([top[j], top[(j + 1) % sides], crown], part)
    base = b.v((0.0, 0.0, 0.0))
    for j in range(sides):
        b.f([ring_ids[0][(j + 1) % sides], ring_ids[0][j], base], part + '_base')


def branch(b, start, direction, length, r0, r1, sides, part, rnd, bend=0.25, segments=3):
    """A tapered branch along a gently bending path; returns its points."""
    d = np.asarray(direction, float)
    d /= np.linalg.norm(d)
    side = np.cross(d, [0, 1, 0])
    if np.linalg.norm(side) < 1e-3:
        side = np.array([1.0, 0, 0])
    side /= np.linalg.norm(side)
    pts = [np.asarray(start, float)]
    for s in range(1, segments + 1):
        t = s / segments
        sway = side * math.sin(t * math.pi) * bend * length * rnd.uniform(-1, 1) * 0.5
        pts.append(np.asarray(start, float) + d * length * t + sway + np.array([0, 0.08 * length * t * t, 0]))
    radii = [r0 + (r1 - r0) * (s / segments) for s in range(segments + 1)]
    lp.tube(b, pts, radii, sides, part)
    return pts


# ====================================================================== families


def branching(variant, detail):
    rnd = rng('branching', variant)
    b = lp.Builder()
    sides = 6 if detail else 4
    mound(b, 'base', 2, 9 if detail else 6, 0.42, 0.16, [(rnd.uniform(0, math.tau), 0.25)], rnd)
    primaries = 5 + variant % 3
    for i in range(primaries):
        a = i / primaries * math.tau + rnd.uniform(-0.35, 0.35)
        out = rnd.uniform(0.45, 0.85)
        d = (math.cos(a) * out, 1.0, math.sin(a) * out)
        start = (math.cos(a) * 0.12, 0.1, math.sin(a) * 0.12)
        length = rnd.uniform(0.45, 0.62)
        pts = branch(b, start, d, length, 0.085, 0.055, sides, 'branch', rnd)
        tip = pts[-1]
        # Each primary divides into two or three tapering twigs, splayed upward and outward.
        twigs = 2
        for k in range(twigs):
            ta = a + (k - (twigs - 1) / 2) * rnd.uniform(0.55, 0.85)
            td = (math.cos(ta) * out * 0.9, 1.0 + rnd.uniform(-0.2, 0.25), math.sin(ta) * out * 0.9)
            tl = rnd.uniform(0.28, 0.42) * (1 if detail else 0.95)
            tp = branch(b, tip - np.array([0, 0.03, 0]), td, tl, 0.052, 0.03, sides, 'branch', rnd, segments=2)
            lp.gem(b, tp[-1], (0.034, 0.03, 0.034), 'tip', 5 if detail else 4, 2)

    def colour(part, c, n):
        if part.startswith('base'):
            return PALETTE['branching']['base']
        if part == 'tip':
            return PALETTE['branching']['tip']
        return PALETTE['branching']['branch'] if c[1] > 0.22 else PALETTE['branching']['base']

    return b, colour


def massive(variant, detail):
    rnd = rng('massive', variant)
    b = lp.Builder()
    # A boulder colony: one broad mound with three or four smaller lobes fused round and over it,
    # so the silhouette is irregular and knobbly, never a single dome.
    mound(b, 'mound', 4 if detail else 3, 11 if detail else 7, 0.6, 0.62,
          [(rnd.uniform(0, math.tau), 0.18)], rnd)
    lobes = 3 + variant % 2
    for i in range(lobes):
        a = i / lobes * math.tau + rnd.uniform(-0.4, 0.4)
        r = rnd.uniform(0.28, 0.4)
        h = rnd.uniform(0.45, 0.8)
        d = rnd.uniform(0.32, 0.5)
        start = len(b.verts)
        mound(b, 'mound', 3 if detail else 2, 8 if detail else 6, r, h, [], rnd)
        for k in range(start, len(b.verts)):
            b.verts[k] = b.verts[k] + np.array([math.cos(a) * d, 0.0, math.sin(a) * d])
    pal = PALETTE['massive']

    def colour(part, c, n):
        if part.endswith('_base'):
            return pal['low']
        return pal['top'] if c[1] > 0.55 else pal['high'] if c[1] > 0.2 else pal['low']

    return b, colour


def brain(variant, detail):
    rnd = rng('brain', variant)
    b = lp.Builder()
    k1, k2, ph = 4 + variant % 3, 3 + (variant + 1) % 3, rnd.uniform(0, math.tau)

    def meander(a, t):
        # Winding ridges: bands that wind round the dome, each wandering up and down as it goes.
        return 0.035 * math.sin(t * (13 + variant) + 0.9 * math.sin(a * k1 + ph) + 0.5 * math.sin(a * k2))

    lobes = [(rnd.uniform(0, math.tau), 0.12)]
    mound(b, 'dome', 12 if detail else 7, 22 if detail else 14, 0.74, 0.78, lobes, rnd, ridge=meander, flat=0.2)
    pal = PALETTE['brain']

    def colour(part, c, n):
        if part.endswith('_base'):
            return pal['base']
        if c[1] < 0.06:
            return pal['base']
        a = math.atan2(c[2], c[0])
        t = min(1.0, c[1] / 0.78)
        return pal['ridge'] if meander(a, t) > 0 else pal['groove']

    return b, colour


def plate(variant, detail):
    rnd = rng('plate', variant)
    b = lp.Builder()
    tiers = 3
    # The plates whorl out of one broad, lumpy encrusting core that rises to the top tier, so every
    # plate is attached (no floating shelves) and the colony stands on a broad base, not a stalk.
    mound(b, 'foot', 3, 8 if detail else 6, 0.34, 0.2 + (tiers - 1) * 0.19 + 0.06,
          [(rnd.uniform(0, math.tau), 0.2), (rnd.uniform(0, math.tau), 0.15)], rnd, flat=0.4)
    sides = 16 if detail else 10
    for tier in range(tiers):
        reach = 0.75 - tier * rnd.uniform(0.08, 0.14)
        lift = 0.2 + tier * 0.19
        oa = tier * 2.3 + rnd.uniform(0, 1.0)
        off = np.array([math.cos(oa) * 0.16, 0.0, math.sin(oa) * 0.16])
        cup = rnd.uniform(0.07, 0.13)
        phase = rnd.uniform(0, math.tau)
        centre_top = b.v(off + [0, lift + 0.045, 0])
        centre_bot = b.v(off + [0, lift - 0.02, 0])
        mid_t, mid_b, edge = [], [], []
        for j in range(sides):
            a = j / sides * math.tau
            r = reach * (0.82 + 0.16 * math.sin(a * 3 + phase) + 0.08 * math.sin(a * 5 + phase * 2))
            ca, sa = math.cos(a), math.sin(a)
            mid_t.append(b.v(off + [ca * r * 0.5, lift + 0.035 + cup * 0.25, sa * r * 0.5]))
            mid_b.append(b.v(off + [ca * r * 0.5, lift - 0.012 + cup * 0.25, sa * r * 0.5]))
            # Each shelf tilts up on its outer side, the way plates grow towards the light.
            tilt = 0.09 * (ca * math.cos(oa) + sa * math.sin(oa))
            edge.append(b.v(off + [ca * r, lift + cup + tilt + 0.02 * math.sin(a * 4 + phase), sa * r]))
        for j in range(sides):
            k = (j + 1) % sides
            b.f([centre_top, mid_t[k], mid_t[j]], 'top')
            b.f([mid_t[j], mid_t[k], edge[k], edge[j]], 'top_outer')
            b.f([centre_bot, mid_b[j], mid_b[k]], 'under')
            b.f([mid_b[k], mid_b[j], edge[j], edge[k]], 'under')
    pal = PALETTE['plate']

    def colour(part, c, n):
        if part.startswith('foot'):
            return pal['foot']
        if part == 'under':
            return pal['under']
        return pal['rim'] if part == 'top_outer' else pal['top']

    return b, colour


def fan(variant, detail):
    rnd = rng('fan', variant)
    b = lp.Builder()
    sides = 4 if detail else 3
    tips = []

    def grow(start, angle, length, r, depth):
        d = (math.sin(angle), math.cos(angle), 0.0)
        pts = branch(b, start, d, length, r, r * 0.7, sides, 'trunk' if depth == 0 else 'branch' if depth == 1 else 'twig',
                     rnd, bend=0.2, segments=2)
        end = pts[-1].copy()
        end[2] = 0.0
        if depth >= 3:
            tips.append(end)
            return
        n = 2
        for k in range(n):
            spread = (k - 0.5) * rnd.uniform(0.45, 0.7)
            grow(end, angle + spread, length * rnd.uniform(0.7, 0.85), r * 0.68, depth + 1)

    mound(b, 'holdfast', 1, 6, 0.12, 0.06, [], rnd)
    trunk = branch(b, (0.0, 0.04, 0.0), (0.0, 1.0, 0.0), 0.16, 0.04, 0.032, sides, 'trunk', rnd, bend=0.0, segments=1)
    base = trunk[-1].copy()
    # Four to five main branches fan out across the plane, each dividing twice.
    mains = 4 + variant % 2
    for i in range(mains):
        ang = -1.15 + 2.3 * i / (mains - 1) + rnd.uniform(-0.1, 0.1)
        grow(base, ang, 0.24, 0.026, 1)
    # Fused cross-links between neighbouring twig tips: the fan's net.
    tips.sort(key=lambda p: math.atan2(p[0], p[1]))
    for i in range(len(tips) - 1):
        p, q = tips[i], tips[i + 1]
        if np.linalg.norm(p - q) < 0.22:
            mid = (p + q) / 2 - np.array([0, 0.06, 0])
            lp.tube(b, [p - np.array([0, 0.05, 0]), mid, q - np.array([0, 0.05, 0])], [0.007, 0.006, 0.007], 3, 'twig')
    pal = PALETTE['fan']

    def colour(part, c, n):
        if part.startswith('holdfast') or part == 'trunk':
            return pal['trunk']
        return pal['twig'] if part == 'twig' else pal['branch']

    return b, colour


def soft(variant, detail):
    rnd = rng('soft', variant)
    b = lp.Builder()
    sides = 7 if detail else 5
    # A short, thick stalk.
    lp.tube(b, [(0, 0.0, 0), (0.02, 0.1, 0.0), (0.0, 0.2, 0.02)], [0.24, 0.18, 0.22], sides + 1, 'stalk')
    fingers = 9 + variant % 3 + (2 if detail else 0)
    for i in range(fingers):
        a = i / fingers * math.tau + rnd.uniform(-0.3, 0.3)
        out = rnd.uniform(0.35, 0.75)
        start = (math.cos(a) * rnd.uniform(0.04, 0.14), 0.18, math.sin(a) * rnd.uniform(0.04, 0.14))
        d = (math.cos(a) * out, 1.0, math.sin(a) * out)
        pts = branch(b, start, d, rnd.uniform(0.3, 0.55), 0.07, 0.042, sides, 'finger', rnd, bend=0.35)
        lp.gem(b, pts[-1], (0.044, 0.038, 0.044), 'tip', sides, 2)
    pal = PALETTE['soft']

    def colour(part, c, n):
        if part == 'stalk':
            return pal['stalk']
        return pal['tip'] if part == 'tip' else pal['finger']

    return b, colour


# ====================================================================== sun coral (sea cave)


def sun_coral():
    """A cluster of sun-coral cups (Tubastraea): nine short, slightly flared, closed faceted cups
    with dark mouths, and a separate crown of tentacle tips for each (the cave animates the
    crowns). Same footprint as the code-built cluster: within 0.13 m of the centre, 4 to 9 cm tall."""
    rnd = np.random.default_rng(35061)
    cups, crowns = lp.Builder(), lp.Builder()
    for _ in range(9):
        a = rnd.uniform(0, math.tau)
        r = math.sqrt(rnd.random()) * 0.13
        h = 0.04 + rnd.random() * 0.05
        w = 0.018 + rnd.random() * 0.012
        x, z = math.cos(a) * r, math.sin(a) * r
        sides = 7
        rings = [(0.0, w * 0.8), (h * 0.6, w * 0.92), (h, w * 1.05)]
        ids = []
        for y, rr in rings:
            ids.append([cups.v((x + math.cos(k / sides * math.tau) * rr, y, z + math.sin(k / sides * math.tau) * rr))
                        for k in range(sides)])
        for i in range(len(ids) - 1):
            for k in range(sides):
                n = (k + 1) % sides
                cups.f([ids[i][k], ids[i][n], ids[i + 1][n], ids[i + 1][k]], 'cup')
        mouth = cups.v((x, h - 0.006, z))
        for k in range(sides):
            cups.f([ids[-1][k], ids[-1][(k + 1) % sides], mouth], 'mouth')
        base = cups.v((x, 0.0, z))
        for k in range(sides):
            cups.f([ids[0][(k + 1) % sides], ids[0][k], base], 'cup')
        for k in range(8):
            b = k / 8 * math.tau
            root = np.array([x + math.cos(b) * w * 0.85, h, z + math.sin(b) * w * 0.85])
            tip = root + np.array([math.cos(b) * 0.014, 0.024, math.sin(b) * 0.014])
            lp.cone(crowns, root, tip, 0.0045, 3, 'tentacle')

    def cup_colour(part, c, n):
        return '#3a140a' if part == 'mouth' else '#e0661c' if c[1] > 0.02 else '#c4561a'

    return (cups, cup_colour), (crowns, lambda part, c, n: '#ffc23a')


FAMILIES = {'branching': branching, 'massive': massive, 'brain': brain, 'plate': plate, 'fan': fan, 'soft': soft}


def compact(obj) -> dict:
    """A flat-shaded mesh in a compact form: unique positions in millimetres (game space), triangles
    as indices, and one palette colour (linear RGB) per triangle. The runtime expands it into
    unindexed flat-shaded triangles with a colour per corner."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    col = mesh.color_attributes['Col']
    verts = [[round(v.co[0] * 1000), round(v.co[2] * 1000), round(-v.co[1] * 1000)] for v in mesh.vertices]
    palette, faces, colours = [], [], []
    for tri in mesh.loop_triangles:
        faces += list(tri.vertices)
        c = col.data[tri.loops[0]].color
        rgb = [round(c[0], 3), round(c[1], 3), round(c[2], 3)]
        if rgb not in palette:
            palette.append(rgb)
        colours.append(palette.index(rgb))
    return {'v': [x for v in verts for x in v], 'f': faces, 'c': colours, 'p': [x for c in palette for x in c]}


def build() -> None:
    import bpy  # noqa: PLC0415

    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new('CoralLibrary_Root', None)
    bpy.context.collection.objects.link(root)
    out = {}
    for fi, (family, builder) in enumerate(FAMILIES.items()):
        for variant in range(VARIANTS):
            for detail in (1, 0):
                b, colour = builder(variant, detail)
                normalise(b, family)
                name = f'{family}_{variant}_{detail}'
                p = np.array(b.verts)
                obj, _ = lp.build_object(name, b, colour, float(np.max(p.max(0) - p.min(0))), root,
                                         lp.material(f'{name}_LowPoly'))
                out[name] = compact(obj)
                obj.location = (variant * 2.2 + detail * 0.0, fi * 2.2, -detail * 2.2)
                print(f'{name}: {len(out[name]["f"]) // 3} triangles')
    for name, (b, colour) in zip(('sunCoralCups', 'sunCoralPolyps'), sun_coral()):
        p = np.array(b.verts)
        obj, _ = lp.build_object(name, b, colour, float(np.max(p.max(0) - p.min(0))), root,
                                 lp.material(f'{name}_LowPoly'))
        out[name] = compact(obj)
        obj.location = (-2.2, 0.0, 0.0)
        print(f'{name}: {len(out[name]["f"]) // 3} triangles')
    (HERE / 'sources').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'coral-library.blend'), compress=True)
    target = ROOT / 'src/environment/shared/coralMeshes.ts'
    lines = [
        '// Generated by tools/art/lowpoly/coral_library.py from its Blender source',
        '// (tools/art/lowpoly/sources/coral-library.blend). Do not edit by hand.',
        '/**',
        ' * A compact flat-shaded mesh: unique positions in millimetres (`v`), triangles as indices',
        ' * (`f`), one palette index per triangle (`c`) into linear RGB colours (`p`).',
        ' */',
        'export interface CompactMesh {',
        '  readonly v: readonly number[];',
        '  readonly f: readonly number[];',
        '  readonly c: readonly number[];',
        '  readonly p: readonly number[];',
        '}',
        '/** Coral family variants `${family}_${variant}_${detail}` (detail 1 near, 0 far), sun coral. */',
        'export const CORAL_MESHES: Readonly<Record<string, CompactMesh>> = {',
    ]
    for name, d in out.items():
        lines.append(f'  {name}: {json.dumps(d, separators=(",", ":"))},')
    lines.append('};')
    lines.append(f'export const CORAL_VARIANTS = {VARIANTS};')
    target.write_text('\n'.join(lines) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    build()
