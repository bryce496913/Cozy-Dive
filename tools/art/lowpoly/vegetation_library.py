"""Pass 023: the faceted low-poly aquatic plant and anemone library, authored in Blender.

    python3 tools/art/lowpoly/vegetation_library.py

Writes `src/environment/shared/vegetationMeshes.ts` (the compact mesh encoding of the coral library)
and the source `tools/art/lowpoly/sources/vegetation-library.blend`.

Every plant is authored at unit height on its own footprint; the runtime fits each one exactly to
the bounds of the template it replaces, so distribution, footprints and fish interests stay.

- seagrass: a clustered tuft of narrow, tapered, V-folded blades arching outward, varied in height;
- seagrassShort: a lower, more arching tuft; meadowBlade: a few long, thin, ribbon-like blades;
- caulerpa: a creeping stolon with upright fronds bearing paired, upturned pinnae (a green feather);
- redAlga: a dichotomously branching flat ribbon thallus from a small holdfast, paler tips;
- halimeda: branching chains of flat, faceted kidney-shaped segments from a holdfast;
- hostAnemone: the clownfish's anemone: a pedestal column, an oral disc and a crown of tapered,
  curved tentacles of varied length with swollen tips, open in the middle for the fish;
- anemoneColumn / anemoneCrown: the kelp-forest and Antarctic anemone's organic column with its
  oral disc, and its crown of short curved tentacles (two meshes: the crown pivots).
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
from lowpoly import Section as S  # noqa: E402

ROOT = HERE.parents[2]
VARIANTS = 3


def rng(kind: str, variant: int):
    return np.random.default_rng(sum(map(ord, kind)) * 7919 + variant * 104729 + 23)


def stand_up(b, start):
    """Turn parts lofted along +x upright (+x -> +y), from vertex `start` on."""
    for i in range(start, len(b.verts)):
        p = b.verts[i]
        # A proper rotation (+90 degrees about z), not a mirror, so facet winding is kept.
        b.verts[i] = np.array([-p[1], p[0], p[2]])


def blade(b, root, angle, height, width, arch, part, segments=5, twist=0.0):
    """A narrow tapered blade with a V-folded cross-section (three ridges), arching outward."""
    rows = []
    out = np.array([math.cos(angle), 0.0, math.sin(angle)])
    side = np.array([-math.sin(angle + twist), 0.0, math.cos(angle + twist)])
    for s in range(segments + 1):
        t = s / segments
        centre = np.asarray(root, float) + np.array([0, height * t, 0]) + out * arch * height * t * t
        w = width * (1 - t) ** 0.8 * (1 if t < 1 else 0) + 1e-4
        fold = np.array([0, 0, 0]) + out * w * 0.35  # the mid-rib stands out of the blade
        rows.append([b.v(centre - side * w), b.v(centre + fold), b.v(centre + side * w)])
    for s in range(segments):
        a, c = rows[s], rows[s + 1]
        b.f([a[0], a[1], c[1], c[0]], part)
        b.f([a[1], a[2], c[2], c[1]], part)
        # The back faces close the blade so it shades from both sides.
        b.f([c[0], c[1], a[1], a[0]], part + '_back')
        b.f([c[1], c[2], a[2], a[1]], part + '_back')


def seagrass(variant, short=False):
    rnd = rng('seagrass' + ('s' if short else ''), variant)
    b = lp.Builder()
    blades = (6 if short else 9) + variant
    for i in range(blades):
        a = i / blades * math.tau + rnd.uniform(-0.4, 0.4)
        r = rnd.uniform(0.0, 0.06)
        root = (math.cos(a) * r, 0.0, math.sin(a) * r)
        h = rnd.uniform(0.45, 0.7) if short else rnd.uniform(0.55, 1.0)
        blade(b, root, a, h, rnd.uniform(0.022, 0.032), rnd.uniform(0.2, 0.5) * (1.5 if short else 1), 'blade',
              twist=rnd.uniform(-0.4, 0.4))

    def colour(part, c, n):
        if c[1] < 0.12:
            return '#3e5a2c'
        return '#8fae58' if c[1] > 0.6 else '#6c8f43'

    return b, colour


def meadow_blade(variant):
    rnd = rng('meadow', variant)
    b = lp.Builder()
    for i in range(3 + variant % 2):
        a = rnd.uniform(0, math.tau)
        blade(b, (rnd.uniform(-0.03, 0.03), 0, rnd.uniform(-0.03, 0.03)), a, rnd.uniform(0.7, 1.0), 0.03,
              rnd.uniform(0.3, 0.6), 'blade', segments=6, twist=rnd.uniform(-0.6, 0.6))
    return b, lambda part, c, n: '#4c6b33' if c[1] < 0.15 else '#7e9f4c' if c[1] < 0.6 else '#9cb766'


def caulerpa(variant):
    rnd = rng('caulerpa', variant)
    b = lp.Builder()
    # A creeping stolon along the sand.
    run = [(-0.22, 0.012, rnd.uniform(-0.05, 0.05)), (-0.07, 0.015, rnd.uniform(-0.05, 0.05)),
           (0.08, 0.012, rnd.uniform(-0.05, 0.05)), (0.22, 0.015, rnd.uniform(-0.05, 0.05))]
    lp.tube(b, run, [0.012, 0.012, 0.012, 0.01], 5, 'stolon')
    fronds = 4 + variant
    for i in range(fronds):
        t = (i + 0.5) / fronds
        base = np.array(run[0]) * (1 - t) + np.array(run[-1]) * t
        h = rnd.uniform(0.6, 1.0)
        lean = np.array([rnd.uniform(-0.12, 0.12), h, rnd.uniform(-0.1, 0.1)])
        axis = [base, base + lean * 0.5 + np.array([0, 0, 0.02]), base + lean]
        lp.tube(b, axis, [0.009, 0.007, 0.004], 4, 'axis')
        # Paired pinnae all the way up, angled upward: the feather.
        pairs = 9
        for k in range(1, pairs + 1):
            u = k / (pairs + 1)
            p = base + lean * u
            length = 0.13 * (1 - u * 0.6)
            for s in (-1, 1):
                d = np.array([s * 0.9, 0.55, 0.15 * s])
                d /= np.linalg.norm(d)
                lp.fin(b, [p, p + d * length * 0.5 + np.array([0, 0, 0.016]), p + d * length,
                           p + d * length * 0.5 - np.array([0, 0, 0.016])], 0.008, 'pinna', root=1)

    def colour(part, c, n):
        if part == 'stolon':
            return '#3f6a2a'
        if part == 'axis':
            return '#4f7d31'
        return '#7fbf45' if c[1] > 0.5 else '#62a33a'

    return b, colour


def red_alga(variant):
    rnd = rng('redalga', variant)
    b = lp.Builder()
    lp.gem(b, (0, 0.01, 0), (0.04, 0.012, 0.04), 'holdfast', 6, 2)

    def ribbon(start, angle, tilt, length, width, depth):
        d = np.array([math.cos(angle) * math.sin(tilt), math.cos(tilt), math.sin(angle) * math.sin(tilt)])
        side = np.array([-math.sin(angle), 0.0, math.cos(angle)])
        end = start + d * length
        # A flat, slightly twisted ribbon segment, thicker at its fork.
        lp.fin(b, [start - side * width, start + side * width, end + side * width * 0.75, end - side * width * 0.75],
               0.006, 'thallus' if depth < 2 else 'tip', root=1, tip_thickness=0.5)
        if depth >= 3:
            return
        for s in (-1, 1):
            ribbon(end, angle + s * rnd.uniform(0.5, 0.9), tilt + rnd.uniform(0.15, 0.35), length * 0.74,
                   width * 0.72, depth + 1)

    stems = 3 + variant % 2
    for i in range(stems):
        a = i / stems * math.tau + rnd.uniform(-0.3, 0.3)
        ribbon(np.array([0.0, 0.015, 0.0]), a, rnd.uniform(0.15, 0.3), 0.32, 0.022, 0)

    def colour(part, c, n):
        if part == 'holdfast':
            return '#5b2a2a'
        return '#d0707a' if part == 'tip' else '#9c3a44'

    return b, colour


def halimeda(variant):
    rnd = rng('halimeda', variant)
    b = lp.Builder()
    lp.gem(b, (0, 0.012, 0), (0.035, 0.014, 0.035), 'holdfast', 6, 2)

    def chain(start, angle, tilt, n, size):
        p = np.asarray(start, float)
        for k in range(n):
            d = np.array([math.cos(angle) * math.sin(tilt), math.cos(tilt), math.sin(angle) * math.sin(tilt)])
            p = p + d * size * 1.6
            # A flat kidney-shaped segment facing sideways, slightly turned.
            lp.gem(b, p, (size * 1.15, size * 0.85, size * 0.28), 'segment', 8, 3)
            tilt += rnd.uniform(-0.15, 0.25)
            if k == 1 and size > 0.03 and rnd.random() < 0.8:
                chain(p, angle + rnd.uniform(0.5, 0.9), tilt + 0.3, n - 2, size * 0.85)
            size *= 0.94

    for i in range(3 + variant % 2):
        a = i / (3 + variant % 2) * math.tau + rnd.uniform(-0.3, 0.3)
        chain((0, 0.02, 0), a, rnd.uniform(0.1, 0.4), 6, 0.045)

    def colour(part, c, n):
        if part == 'holdfast':
            return '#56603d'
        return '#a6be7b' if c[1] > 0.45 else '#86a061'

    return b, colour


def host_anemone(variant):
    """The clownfish's anemone, at the authored tissue's size (about 1.3 m across, 0.97 m high)."""
    rnd = rng('host', variant)
    b = lp.Builder()
    # Pedestal column and oral disc, lofted along x and stood up (x -> y).
    lp.loft(b, [S(0.42, 0.3, 0.3, 0.3, 0.0), S(0.22, 0.33, 0.33, 0.33, 0.0), S(0.0, 0.3, 0.3, 0.3, 0.0)], 12,
            'column')
    lp.loft(b, [S(0.5, 0.02, 0.02, 0.3, 0.0), S(0.47, 0.03, 0.03, 0.08, 0.0)], 12, 'disc', nose=(0.52, 0.0))
    stand_up(b, 0)
    tentacles = 96
    for i in range(tentacles):
        # Golden-angle spread over the disc, leaving its centre (the mouth) clear for the fish.
        r = 0.1 + 0.5 * math.sqrt((i + 0.5) / tentacles)
        a = i * 2.39996 + rnd.uniform(-0.1, 0.1)
        base = np.array([math.cos(a) * r, 0.47, math.sin(a) * r])
        out = np.array([math.cos(a), 0, math.sin(a)])
        length = rnd.uniform(0.38, 0.56) * (0.85 + 0.3 * (r / 0.6))
        lean = 0.35 + 0.9 * (r / 0.6)
        mid = base + (out * math.sin(lean * 0.6) + np.array([0, math.cos(lean * 0.6), 0])) * length * 0.55
        tip = base + (out * math.sin(lean) + np.array([0, math.cos(lean), 0])) * length
        swell = mid * 0.2 + tip * 0.8
        lp.tube(b, [base, mid, swell, tip], [0.026, 0.022, 0.028, 0.01], 4, 'tentacle')

    def colour(part, c, n):
        if part == 'column':
            return '#b8794e'
        if part == 'disc':
            return '#8c5a3c' if math.hypot(c[0], c[2]) < 0.07 else '#c99a6a'
        # Bubble tips: a magenta band at the swollen end over cream-green tentacles.
        # Only the swollen ends: the upper and outer reach of each tentacle.
        r = math.hypot(c[0], c[2])
        return '#c75a8c' if c[1] + 0.35 * r > 1.02 else '#cfd3a0'

    return b, colour


def anemone_column(variant):
    rnd = rng('acol', variant)
    b = lp.Builder()
    lp.loft(b, [S(0.092, 0.07, 0.07, 0.07, 0.0), S(0.06, 0.08, 0.08, 0.08, 0.0), S(0.0, 0.09, 0.09, 0.09, 0.0)], 10,
            'column')
    lp.loft(b, [S(0.094, 0.004, 0.004, 0.07, 0.0), S(0.09, 0.004, 0.004, 0.02, 0.0)], 10, 'disc', nose=(0.1, 0.0))
    stand_up(b, 0)
    # A gently wavy column wall: organic, not a cylinder.
    b.verts = [np.array([p[0] * (1 + 0.06 * math.sin(math.atan2(p[2], p[0]) * 5 + p[1] * 30)), p[1],
                         p[2] * (1 + 0.06 * math.sin(math.atan2(p[2], p[0]) * 5 + p[1] * 30))]) for p in b.verts]
    return b, lambda part, c, n: '#d8d4c8' if part == 'disc' else '#c4bfb2'


def anemone_crown(variant):
    rnd = rng('acrown', variant)
    b = lp.Builder()
    for ring in range(2):
        n = 16
        for i in range(n):
            a = i / n * math.tau + ring * 0.2 + rnd.uniform(-0.05, 0.05)
            r0 = 0.05 - ring * 0.02
            lean = 0.5 + ring * 0.45 + rnd.uniform(-0.1, 0.1)
            length = (0.09 - ring * 0.02) * rnd.uniform(0.85, 1.15)
            base = np.array([math.cos(a) * r0, 0.0, math.sin(a) * r0])
            out = np.array([math.cos(a), 0, math.sin(a)])
            mid = base + (out * math.sin(lean * 0.6) + np.array([0, math.cos(lean * 0.6), 0])) * length * 0.5
            bend = base + (out * math.sin(lean * 1.1) + np.array([0, math.cos(lean * 1.1), 0])) * length * 0.85
            tip = base + (out * math.sin(lean * 1.6) + np.array([0, math.cos(lean * 1.6), 0])) * length
            lp.tube(b, [base, mid, bend, tip], [0.01, 0.008, 0.006, 0.002], 4, 'tentacle')
    return b, lambda part, c, n: '#f2eee4' if c[1] > 0.05 else '#e2ddd0'


def strap_alga(variant):
    """A Laminaria-like strap alga: a short stipe from a branching holdfast, one broad, tapered,
    gently ruffled blade arching over."""
    rnd = rng('strap', variant)
    b = lp.Builder()
    for k in range(5):
        a = k / 5 * math.tau + rnd.uniform(-0.2, 0.2)
        lp.tube(b, [(0, 0.03, 0), (math.cos(a) * 0.05, 0.005, math.sin(a) * 0.05)], [0.012, 0.006], 3, 'holdfast')
    lp.tube(b, [(0, 0.0, 0), (0.0, 0.07, 0.0), (0.01, 0.13, 0.0)], [0.014, 0.012, 0.012], 5, 'stipe')
    lean = rnd.uniform(0.25, 0.45)
    rows = []
    for k in range(9):
        u = k / 8
        y = 0.13 + 0.85 * u * (1 - 0.2 * lean * u)
        x = lean * u * u * 0.55
        w = 0.11 * math.sin(min(1.0, u * 1.25 + 0.12) * math.pi) ** 0.7 + 0.004
        ruffle = 0.02 * math.sin(u * 13 + variant) * u
        rows.append([b.v((x - 0.02 * u, y, -w)), b.v((x + ruffle + 0.012, y, 0.0)), b.v((x - 0.02 * u, y, w))])
    for k in range(8):
        a, c = rows[k], rows[k + 1]
        for i in range(2):
            b.f([a[i], a[i + 1], c[i + 1], c[i]], 'blade')
            b.f([c[i], c[i + 1], a[i + 1], a[i]], 'blade')
    return b, lambda part, c, n: '#5a3f1f' if part != 'blade' else '#8a6a2c'


def bushy_alga(variant):
    """A Desmarestia-like bushy alga: a stipe forking into fine, tapering branched fronds."""
    rnd = rng('bushy', variant)
    b = lp.Builder()
    lp.gem(b, (0, 0.012, 0), (0.035, 0.014, 0.035), 'holdfast', 6, 2)

    def grow(start, angle, tilt, length, r, depth):
        d = np.array([math.cos(angle) * math.sin(tilt), math.cos(tilt), math.sin(angle) * math.sin(tilt)])
        mid = start + d * length * 0.5 + np.array([0, 0, 0.01])
        end = start + d * length
        lp.tube(b, [start, mid, end], [r, r * 0.8, r * 0.55], 4 if depth < 2 else 3, 'frond')
        if depth >= 3:
            return
        for k in range(2 + (depth == 0)):
            grow(end, angle + rnd.uniform(-1.2, 1.2), tilt + rnd.uniform(0.15, 0.4), length * 0.68, r * 0.62, depth + 1)

    grow(np.array([0.0, 0.02, 0.0]), rnd.uniform(0, math.tau), 0.05, 0.36, 0.022, 0)
    return b, lambda part, c, n: '#5a3f1f' if part == 'holdfast' else '#8a4a26'


KINDS = {
    'seagrass': lambda v: seagrass(v),
    'seagrassShort': lambda v: seagrass(v, short=True),
    'meadowBlade': meadow_blade,
    'caulerpa': caulerpa,
    'redAlga': red_alga,
    'halimeda': halimeda,
    'strapAlga': strap_alga,
    'bushyAlga': bushy_alga,
}
SINGLE = {'hostAnemone': host_anemone, 'anemoneColumn': anemone_column, 'anemoneCrown': anemone_crown}


def compact(obj) -> dict:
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
    root = bpy.data.objects.new('VegetationLibrary_Root', None)
    bpy.context.collection.objects.link(root)
    out = {}
    jobs = [(f'{k}_{v}', (lambda k=k, v=v: KINDS[k](v))) for k in KINDS for v in range(VARIANTS)]
    jobs += [(k, (lambda k=k: SINGLE[k](0))) for k in SINGLE]
    for i, (name, make) in enumerate(jobs):
        b, colour = make()
        p = np.array(b.verts)
        obj, _ = lp.build_object(name, b, colour, float(np.max(p.max(0) - p.min(0))), root,
                                 lp.material(f'{name}_LowPoly'))
        out[name] = compact(obj)
        obj.location = ((i % VARIANTS) * 1.6, (i // VARIANTS) * 1.6, 0)
        print(f'{name}: {len(out[name]["f"]) // 3} triangles')
    (HERE / 'sources').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'vegetation-library.blend'), compress=True)
    target = ROOT / 'src/environment/shared/vegetationMeshes.ts'
    lines = [
        '// Generated by tools/art/lowpoly/vegetation_library.py from its Blender source',
        '// (tools/art/lowpoly/sources/vegetation-library.blend). Do not edit by hand.',
        "import type { CompactMesh } from './coralMeshes';",
        '/** Plant kinds `${kind}_${variant}` and the anemones, in the compact coral-library encoding. */',
        'export const VEGETATION_MESHES: Readonly<Record<string, CompactMesh>> = {',
    ]
    for name, d in out.items():
        lines.append(f'  {name}: {json.dumps(d, separators=(",", ":"))},')
    lines.append('};')
    lines.append(f'export const VEGETATION_VARIANTS = {VARIANTS};')
    target.write_text('\n'.join(lines) + '\n')
    print('wrote', target)


if __name__ == '__main__':
    build()
