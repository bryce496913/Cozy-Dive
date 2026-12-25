"""The shared coral library's exporter (Astra A08; Pass 027A's Blender designs came before).

    python3 tools/art/lowpoly/coral_library.py

Needs numpy; with Blender's `bpy` installed it also writes the editable source
`tools/art/lowpoly/sources/coral-library.blend` (one object per design and tier).

Writes `src/environment/shared/coralMeshes.ts`. The designs are in `coral_designs.py`: every family
has three silhouette slots and two designs per slot, near and far. The slots' boxes and footprints
are read from `src/environment/shared/coralSeats.ts`, which froze what the reefs were laid out with,
so redrawing a design never moves a colony. Every triangle carries a TONE (0 = deep interior or
groove, 1 = growth tip) that the runtime maps through a palette chosen independently of the shape.
"""
from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from coral_designs import DESIGNS, design, seat  # noqa: E402
from mesh_orient import orient_faces  # noqa: E402  (Pass 027D: consistent winding)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SHAPES = 3


def seats():
    """The frozen slots: box and footprint centre (mm) per `family_slot`, from the near tier."""
    text = (ROOT / 'src/environment/shared/coralSeats.ts').read_text()
    out = {}
    for name, box, foot in re.findall(r'(\w+_\d)_1: \{\s*box: \[([^\]]*)\],\s*f: \[([^\]]*)\]', text):
        f = np.array([float(x) for x in foot.split(',') if x.strip()]).reshape(-1, 3)
        out[name] = ([float(x) for x in box.split(',') if x.strip()], (f[:, 0].mean(), f[:, 2].mean()))
    return out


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


def blender_source(models) -> None:
    try:
        import bpy  # noqa: PLC0415
    except ImportError:
        print('bpy is not installed: the .blend source was not rewritten')
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n, (name, (v, f)) in enumerate(models.items()):
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x, -z, y) for x, y, z in v / 1000], [], [tuple(map(int, t)) for t in f])
        obj = bpy.data.objects.new(name, me)
        obj.location = (n % 12 * 2.0, n // 12 * 2.4, 0)
        bpy.context.collection.objects.link(obj)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / 'coral-library.blend'), compress=True)


def build() -> None:
    slots, out, report, models = seats(), {}, [], {}
    for family in FAMILIES:
        for shape in range(SHAPES):
            box, base = slots[f'{family}_{shape}']
            for which in range(DESIGNS):
                for detail in (1, 0):
                    v, f, tone = design(family, shape, which, detail)
                    # Mounds fill their footprint already; stalks are rooted over it.
                    v = seat(v, box, None if family in ('massive', 'brain') else base)
                    key = f'{family}_{shape}{"ab"[which]}_{detail}'
                    out[key] = compact_tone(v / 1000, f, tone)
                    models[key] = (v, f)
                    report.append(f'{key}: {len(f)} triangles')
    cups, crowns = sun_coral()
    out['sunCoralCups'], out['sunCoralPolyps'] = cups, crowns
    blender_source(models)
    target = ROOT / 'src/environment/shared/coralMeshes.ts'
    lines = [
        '// Generated by tools/art/lowpoly/coral_library.py. Do not edit by hand.',
        "import type { CompactMesh } from './compactMesh';",
        "export type { CompactMesh } from './compactMesh';",
        '',
        '/** Corals `${family}_${shape}${design}_${detail}` (design a or b; 1 near, 0 far) and the sun coral. */',
        'export const CORAL_MESHES: Readonly<Record<string, CompactMesh>> = {',
    ]
    for name, d in out.items():
        lines.append(f'  {name}: {json.dumps(d, separators=(",", ":"))},')
    lines.append('};')
    lines.append(f'/** Silhouette slots per coral family (what placement knows). */\nexport const CORAL_SHAPES = {SHAPES};')
    lines.append(f'/** Designs that can fill a slot (what is drawn). */\nexport const CORAL_DESIGNS = {DESIGNS};')
    target.write_text('\n'.join(lines) + '\n')
    (HERE / 'sources' / 'coral-library-report.txt').write_text('\n'.join(report) + '\n')
    print('\n'.join(report))
    print('wrote', target, target.stat().st_size)


if __name__ == '__main__':
    build()
