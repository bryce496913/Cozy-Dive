"""The bottlenose dolphin and the western gull, each with its own body plan (large-creature overhaul,
pass 6). Built by benchmark_creatures.py; size, reach and stroke are those of the earlier models."""
from __future__ import annotations

import numpy as np

import lowpoly as lp
from anatomy import SWEPT, Hull, blade, patch, paw, unit
from divers import eye
from sharks_rays import painter, paired, upright
from whales import flukes, trace

HOOKED = ((0, 0, 1.06), (0.16, 0.14, 0.97), (0.42, 0.34, 0.84), (0.7, 0.6, 0.86), (0.9, 0.85, 0.99), (1.0, 1.0, 1.08))


def bottlenose_dolphin():
    """A short stout beak set off from a round melon by a crease, a smiling mouth, three soft tones
    from cape to belly with a bridle from beak to eye, a hooked fin and swept notched flukes."""
    b = lp.Builder()
    keys = [(0.508, 0.009, 0.011, 0.014, -0.024, 104), (0.488, 0.0155, 0.0155, 0.021, -0.024, 104), (0.458, 0.02, 0.019, 0.026, -0.023, 104),
            (0.43, 0.024, 0.024, 0.032, -0.019, 104), (0.41, 0.046, 0.031, 0.043, -0.009, 104), (0.382, 0.063, 0.043, 0.055, -0.003, 104),
            (0.335, 0.076, 0.06, 0.067, 0.0, 104), (0.26, 0.089, 0.078, 0.08, 0.0, 106), (0.16, 0.097, 0.088, 0.087, 0.0, 109), (0.05, 0.099, 0.088, 0.086, 0.0, 112),
            (-0.06, 0.09, 0.078, 0.076, 0.0, 116), (-0.16, 0.071, 0.061, 0.058, 0.0, 122), (-0.25, 0.051, 0.044, 0.04, 0.0, 130), (-0.33, 0.035, 0.03, 0.025, 0.0, 138),
            (-0.4, 0.021, 0.018, 0.015, 0.0, 142), (-0.445, 0.013, 0.011, 0.01, 0.0, 142)]
    xs = (0.508, 0.49, 0.462, 0.432, 0.416, 0.396, 0.368, 0.33, 0.28, 0.215, 0.14, 0.06, -0.02, -0.1, -0.175, -0.24, -0.3, -0.355, -0.405, -0.445)
    h = Hull(b, keys, xs, (0.52, -0.024), (-0.475, 0.0), rows=10, split=6, cape=2)
    trace(b, h, [(0.511, 5.9, 0), (0.488, 5.75, 0.2), (0.44, 5.6, 0.2), (0.405, 5.35, 0.17), (0.386, 4.85, 0)], 'mouth')
    trace(b, h, [(0.424, 4.0, 0), (0.41, 4.0, 0.2), (0.385, 4.15, 0.17), (0.372, 4.3, 0)], 'cape', lift=0.0016, sink=0.0002)
    eye(b, h, 0.362, 4.45, 0.0075, 0.32, rim=1.6)
    patch(b, h, 0.338, 0, 0.007, 0.55, 'mouth', 6, 0.0025)
    upright(b, 'dorsal', 0.062, 0.082, 0.142, 0.128, HOOKED, thickness=0.017)
    paired(b, 'flipper', (0.235, -0.052, 0.062), 0.084, 0.132, SWEPT, drop=0.58, thickness=0.013)
    flukes(b, [(-0.002, -0.405, -0.492), (0.012, -0.407, -0.51), (0.04, -0.419, -0.518), (0.07, -0.437, -0.523), (0.1, -0.462, -0.53),
               (0.128, -0.494, -0.54), (0.145, -0.521, -0.547), (0.151, -0.538, -0.549)], 0.012)

    def stroke(p, sign):
        rear = np.clip((-p[:, 0] + 0.05) / 0.6, 0.0, 1.0)
        out = p.copy()
        out[:, 1] += sign * 0.12 * rear * rear
        return out

    return b, painter({'cape': '#7f909e', 'back': '#b7c3cc', 'belly': '#f4f3ef', 'dorsal': '#7f909e', 'fluke': '#7f909e', 'flipper': '#8d9daa', 'mouth': '#56616a',
                       'eye': '#1a1d21', 'socket': '#667784', 'glint': '#eef4f6'}, pale=()), stroke


def feather(b, part, root, tip, width, tip_from=None):
    """One flight feather: a slim blade, widest near its rounded end."""
    root, tip = np.asarray(root, float), np.asarray(tip, float)
    across = unit(np.cross((0, 1, 0), tip - root)) * width / 2
    if across[0] < 0:
        across = -across
    rows = [(0.0, 0.8), (0.62, 1.0), (0.88, 0.86), (1.0, 0.36)]
    blade(b, [(root + (tip - root) * t + across * w, root + (tip - root) * t - across * w) for t, w in rows], (0, 1, 0), 0.007, part, tip_from)


def western_gull():
    """Long straight wings built of flight feathers, white along the trailing edge and black at the
    tips, over a neat white body: a round head, a hooked yellow bill with its red spot, a fanned
    tail and pink feet tucked beneath."""
    b = lp.Builder()
    keys = [(0.43, 0.018, 0.018, 0.02, -0.002, 96), (0.41, 0.035, 0.033, 0.034, 0.001, 96), (0.375, 0.048, 0.044, 0.044, 0.004, 96), (0.33, 0.051, 0.049, 0.047, 0.005, 96),
            (0.275, 0.051, 0.054, 0.052, 0.003, 96), (0.21, 0.065, 0.07, 0.07, 0.0, 94), (0.12, 0.084, 0.088, 0.089, 0.0, 90), (0.02, 0.092, 0.094, 0.097, 0.0, 88),
            (-0.08, 0.085, 0.086, 0.091, 0.0, 88), (-0.18, 0.066, 0.067, 0.075, 0.003, 90), (-0.27, 0.045, 0.044, 0.054, 0.007, 92), (-0.34, 0.027, 0.025, 0.036, 0.011, 94)]
    xs = (0.43, 0.414, 0.39, 0.36, 0.325, 0.285, 0.24, 0.19, 0.13, 0.06, -0.01, -0.08, -0.15, -0.22, -0.285, -0.34)
    h = Hull(b, keys, xs, (0.44, -0.002), (-0.4, 0.014), rows=8, split=4)
    bill = Hull(b, [(0.562, 0.008, 0.01, 0.006, -0.017, 90), (0.54, 0.0125, 0.016, 0.0095, -0.011, 90), (0.5, 0.0145, 0.0155, 0.012, -0.007, 90), (0.415, 0.02, 0.02, 0.018, -0.004, 90)],
                (0.562, 0.54, 0.515, 0.48, 0.415), (0.58, -0.029), (0.4, -0.004), rows=4, split=2, part='bill')
    for s in (1, -1):
        patch(b, bill, 0.532, 2.9 * s, 0.009, 0.42, 'spot', 6, 0.0016, sink=-0.0006)
    eye(b, h, 0.382, 2.75, 0.0078, 0.42, rim=1.55)
    paw(b, 'tail', ((-0.3, 0.014, -0.042), (-0.3, 0.014, 0.042)),
        [(-0.505, 0.012, -0.11), (-0.535, 0.013, -0.075), (-0.552, 0.014, -0.038), (-0.56, 0.014, 0.0), (-0.552, 0.014, 0.038), (-0.535, 0.013, 0.075), (-0.505, 0.012, 0.11)],
        0.011, web=0.95, pair=False)
    paw(b, 'foot', ((-0.24, -0.052, 0.018), (-0.24, -0.056, 0.036)), [(-0.415, -0.04, 0.012), (-0.435, -0.043, 0.032), (-0.415, -0.044, 0.052)], 0.011, web=0.9)
    arm = [((0.14, 0.036, 0.02), (-0.075, 0.032, 0.02)), ((0.152, 0.052, 0.15), (-0.055, 0.048, 0.15)), ((0.138, 0.066, 0.34), (-0.035, 0.062, 0.34)),
           ((0.146, 0.071, 0.54), (-0.01, 0.067, 0.54)), ((0.153, 0.069, 0.7), (0.015, 0.065, 0.7)), ((0.122, 0.062, 0.87), (0.03, 0.059, 0.86)),
           ((0.08, 0.055, 0.985), (0.035, 0.054, 0.975))]
    for s in (1, -1):
        side = np.array([1, 1, s])
        blade(b, [(np.multiply(p, side), np.multiply(q, side)) for p, q in arm], (0, 1, 0), 0.032, 'wing')
        for k in range(7):
            z = 0.115 + 0.092 * k
            y = float(np.interp(z, (0.02, 0.15, 0.34, 0.54, 0.7), (0.032, 0.048, 0.062, 0.067, 0.065)))
            feather(b, 'trailing', np.multiply((0.03, y + 0.0012 * (k % 2), z), side), np.multiply((-0.15 + 0.004 * k, y - 0.012 + 0.0012 * (k % 2), z + 0.02), side), 0.112)
        for k, (x, y, z) in enumerate(((-0.132, 0.05, 0.8), (-0.135, 0.046, 0.905), (-0.132, 0.042, 1.005), (-0.118, 0.038, 1.095), (-0.09, 0.034, 1.175), (-0.045, 0.03, 1.24))):
            root = (0.055, 0.062 - 0.0012 * k, 0.735 + 0.048 * k)
            feather(b, 'inner' if k < 2 else 'primary', np.multiply(root, side), np.multiply((x, y, z), side), 0.088 - 0.004 * k, 2)

    def extra(name, detail, c, n):
        if name == 'body':
            if detail == 'back' and -0.2 < c[0] < 0.17:
                return '#bcc4ce'
            return '#d9dbe1' if n[1] < -0.5 else '#f7f6f3'
        if name in ('wing', 'trailing', 'inner') and n[1] < -0.2 and detail != 'tip':
            return '#d9dbe1'

    def stroke(p, sign):
        # The wingbeat: the wings sweep up (left pose) or down (right pose), most at the tips.
        out = p.copy()
        out[:, 1] += sign * 0.55 * np.maximum(0, np.abs(p[:, 2]) - 0.08)
        return out

    return b, painter({'back': '#f7f6f3', 'belly': '#f7f6f3', 'wing': '#bcc4ce', 'trailing': '#f7f6f3', 'inner': '#bcc4ce', 'inner:tip': '#1e1e22', 'primary': '#1e1e22',
                       'primary:tip': '#f7f6f3', 'tail': '#f7f6f3', 'bill:back': '#eebd3f', 'bill:belly': '#e0a733', 'spot': '#c8412f', 'foot': '#e5a598',
                       'eye': '#1e1e22', 'socket': '#e0a733', 'glint': '#f7f6f3'}, extra=extra), stroke
