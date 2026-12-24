"""Low-poly style benchmarks authored in Blender: humpback whale, emperor penguin, harbour seal and
blacktip reef shark, after the official reference whale, penguin, seal and shark.

    python3 tools/art/lowpoly/benchmark_creatures.py      (Blender 5.1 Python module)

Each writes tools/art/lowpoly/sources/<name>.blend and replaces its shipping GLB in
public/assets/models/creatures/, keeping the runtime contract exactly: the named root, `Body` and
`Body_LOD1` (one shared mesh), `Stroke_Left` / `Stroke_Right`, head towards +X, +Y up, the
largest dimension equal to the species' target. Strokes follow the animal's propulsion: the whale's
flukes beat up and down, the shark's tail sweeps side to side, the penguin rows with its flippers,
the seal sculls with its paired hind flippers.
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lowpoly as lp  # noqa: E402
from lowpoly import Section as S  # noqa: E402
from dolphin_gull import bottlenose_dolphin, western_gull  # noqa: E402
from divers import adelie, emperor, green_turtle, ocean_sunfish  # noqa: E402
from otter_bear import polar_bear, sea_otter  # noqa: E402
from seals import harbour_seal, leopard_seal, sea_lion, weddell, weddell_pup  # noqa: E402
from sharks_rays import (  # noqa: E402
    bat_ray, blacktip, eagle_ray, great_hammerhead, great_white, leopard, manta_ray, nurse, scalloped_hammerhead, whale_shark, whitetip)
from whales import humpback, killer_whale, minke  # noqa: E402

ROOT = HERE.parents[2]
OUT = ROOT / 'public/assets/models/creatures'


def clamp01(v):
    return np.clip(v, 0.0, 1.0)


# ====================================================================== pass B5


def pufferfish():
    """A guineafowl-style puffer: round body, beak, big eyes, small fins, spines lying flat. Its
    extra `Puff` morph swells the body round and stands every spine out."""
    b = lp.Builder()
    body = [S(0.33, 0.03, 0.03, 0.035, -0.01), S(0.29, 0.08, 0.07, 0.085, 0.0), S(0.2, 0.13, 0.12, 0.13, 0.0),
            S(0.08, 0.15, 0.14, 0.145, 0.0), S(-0.05, 0.14, 0.13, 0.13, 0.0), S(-0.17, 0.1, 0.09, 0.09, 0.0),
            S(-0.26, 0.055, 0.05, 0.045, 0.0), S(-0.31, 0.035, 0.03, 0.025, 0.0)]
    lp.loft(b, body, 10, 'body', nose=(0.35, -0.01), tail=(-0.32, 0.0))
    # The beak: two small pale plates at the snout.
    lp.gem(b, (0.34, -0.012, 0.0), (0.022, 0.016, 0.026), 'beak', sides=5, rings=2)
    for side in (1, -1):
        lp.gem(b, (0.21, 0.055, side * 0.1), (0.032, 0.032, 0.022), 'eyering', sides=6, rings=2)
        lp.gem(b, (0.222, 0.058, side * 0.118), (0.018, 0.018, 0.01), 'eye', sides=5, rings=2)
        pec = [(0.12, 0.0, side * 0.13), (0.09, 0.05, side * 0.2), (0.06, 0.03, side * 0.22),
               (0.05, -0.04, side * 0.2), (0.09, -0.03, side * 0.13)]
        lp.fin(b, pec, 0.008, 'fin', root=1)
    # Dorsal and anal fins set far back, and a rounded tail.
    lp.fin(b, [(-0.12, 0.09, 0), (-0.15, 0.17, 0), (-0.2, 0.17, 0), (-0.22, 0.07, 0)], 0.008, 'fin', root=1)
    lp.fin(b, [(-0.12, -0.08, 0), (-0.15, -0.16, 0), (-0.2, -0.16, 0), (-0.22, -0.06, 0)], 0.008, 'fin', root=1)
    lp.fin(b, [(-0.3, 0.02, 0), (-0.38, 0.09, 0), (-0.44, 0.07, 0), (-0.46, 0.0, 0), (-0.44, -0.07, 0),
               (-0.38, -0.09, 0), (-0.3, -0.02, 0)], 0.008, 'tail', root=1)
    # Spines: short cones lying back along the body (tips recorded for the Puff morph).
    tips = []
    for x in (0.18, 0.1, 0.02, -0.06, -0.14):
        r = 0.135 if abs(x - 0.06) < 0.1 else 0.115
        for k in range(10):
            a = (k + 0.5 * (int(x * 50) % 2)) / 10 * 2 * math.pi
            if abs(math.sin(a)) < 0.25 and x > 0.12:
                continue
            base = np.array([x, math.sin(a) * r * 0.95, math.cos(a) * r])
            out = base - np.array([x, 0, 0])
            out /= np.linalg.norm(out)
            tip = base + out * 0.008 + np.array([-0.03, 0, 0])
            lp.cone(b, base, tip, 0.011, 3, 'spine')
            tips.append((len(b.verts) - 1, out))
    spot, back, belly, beak, ring, eye, fin = '#3a3226', '#b99a52', '#efe6cf', '#e9dcc0', '#7fae84', '#121417', '#c8ae6a'

    def colour(part, c, n):
        if part == 'beak':
            return beak
        if part == 'eye':
            return eye
        if part == 'eyering':
            return ring
        if part in ('fin', 'tail'):
            return fin
        if part == 'spine':
            return spot if c[1] > -0.02 else belly
        if c[1] < -0.05:
            return belly
        # Dark spots scattered over the back, by facet.
        if (int((c[0] + 1) * 37) + int((c[2] + 1) * 29) + int((c[1] + 1) * 23)) % 5 == 0:
            return spot
        return back

    def stroke(p, sign):
        rear = clamp01((-p[:, 0] - 0.12) / 0.34)
        out = p.copy()
        out[:, 2] += sign * 0.09 * rear * rear
        return out

    def puff(p):
        centre = np.array([0.03, 0.0, 0.0])
        out = centre + (p - centre) * np.array([0.95, 1.75, 1.75])
        for i, d in tips:
            out[i] += d * 0.1 + np.array([0.035, 0, 0])
        return out

    return b, colour, stroke, puff


SPECIES = [
    # file, root node, target largest dimension (m), builder
    ('humpback-whale', 'Humpback_Root', 3.05, humpback),
    ('emperor-penguin', 'EmperorPenguin_Root', 1.28, emperor),
    ('harbour-seal', 'Seal_Root', 1.72, harbour_seal),
    ('reef-shark', 'Shark_Root', 2.9, blacktip),
    # Pass B3
    ('weddell-seal', 'WeddellSeal_Root', 2.8, weddell),
    ('weddell-seal-pup', 'WeddellSealPup_Root', 1.45, weddell_pup),
    ('adelie-penguin', 'AdeliePenguin_Root', 0.78, adelie),
    ('polar-bear', 'PolarBear_Root', 2.65, polar_bear),
    # Creature remake
    ('western-gull', 'Gull_Root', 1.48, western_gull),
    ('sea-otter', 'Otter_Root', 1.3, sea_otter),
    ('eagle-ray', 'Ray_Root', 4.35, eagle_ray),
    ('manta-ray', 'Manta_Root', 4.8, manta_ray),
    ('bat-ray', 'BatRay_Root', 3.7, bat_ray),
    # Pass B4
    ('great-white-shark', 'GreatWhite_Root', 3.05, great_white),
    ('whitetip-shark', 'Whitetip_Root', 2.9, whitetip),
    ('leopard-shark', 'LeopardShark_Root', 1.65, leopard),
    ('nurse-shark', 'NurseShark_Root', 2.65, nurse),
    ('hammerhead', 'Hammerhead_Root', 3.05, great_hammerhead),
    ('scalloped-hammerhead', 'ScallopedHammerhead_Root', 3.05, scalloped_hammerhead),
    ('whale-shark', 'WhaleShark_Root', 3.05, whale_shark),
    # Pass B5
    ('sea-turtle', 'Turtle_Root', 2.15, green_turtle),
    ('ocean-sunfish', 'Sunfish_Root', 1.85, ocean_sunfish),
    ('sea-lion', 'SeaLion_Root', 2.25, sea_lion),
    ('leopard-seal', 'LeopardSeal_Root', 3.1, leopard_seal),
    ('minke-whale', 'Minke_Root', 3.05, minke),
    ('killer-whale', 'Orca_Root', 3.05, killer_whale),
    # The outer reef's pufferfish (its extra Puff morph inflates it)
    ('pufferfish', 'Puffer_Root', 0.45, pufferfish),
    # Wreck dolphin pod
    ('bottlenose-dolphin', 'Dolphin_Root', 2.5, bottlenose_dolphin),
]


def build(only: list[str] | None = None) -> None:
    import bpy  # noqa: PLC0415

    for file, root_name, target, builder in SPECIES:
        if only and file not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        root = bpy.data.objects.new(root_name, None)
        bpy.context.collection.objects.link(root)
        built = builder()
        b, colour, stroke = built[:3]
        mat = lp.material(f'{root_name.split("_")[0]}_LowPoly')
        body, game = lp.build_object('Body', b, colour, target, root, mat)
        pos = np.array(b.verts)
        k = target / float(np.max(pos.max(0) - pos.min(0)))
        lp.add_morph(body, 'Stroke_Left', stroke(pos, 1) * k)
        lp.add_morph(body, 'Stroke_Right', stroke(pos, -1) * k)
        if len(built) > 3:
            lp.add_morph(body, 'Puff', built[3](pos) * k)
        # The distance level is the same designed mesh (it is already light): same silhouette.
        lod = bpy.data.objects.new('Body_LOD1', body.data)
        bpy.context.collection.objects.link(lod)
        lod.parent = root
        (HERE / 'sources').mkdir(exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'sources' / f'{file}.blend'), compress=True)
        lp.export(OUT / f'{file}.glb', [root_name])
        print(f'{file}: {len(b.verts)} vertices, {len(b.faces)} faces')


if __name__ == '__main__':
    build(sys.argv[1:] or None)
