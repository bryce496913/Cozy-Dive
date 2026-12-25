"""The sea otter and the polar bear, each with its own body plan (large-creature overhaul, pass 5).
Built by benchmark_creatures.py; size, reach and stroke are those of the earlier models."""
from __future__ import annotations

import numpy as np

import lowpoly as lp
from anatomy import Hull, limb, patch, paw
from seals import face
from sharks_rays import painter
from whales import trace


def sea_otter():
    """Made to be seen on its back: a pale broad head with a big nose and whiskers, forepaws folded
    on the chest, hind feet like flippers and a flat strap of a tail."""
    b = lp.Builder()
    keys = [(0.482, 0.017, 0.019, 0.026, -0.004, 100), (0.466, 0.028, 0.03, 0.04, -0.003, 100), (0.442, 0.036, 0.037, 0.048, 0.0, 100),
            (0.41, 0.049, 0.043, 0.056, 0.002, 102), (0.37, 0.054, 0.046, 0.06, 0.001, 104), (0.33, 0.051, 0.046, 0.056, 0.0, 106),
            (0.285, 0.047, 0.047, 0.052, 0.0, 106), (0.22, 0.051, 0.055, 0.06, 0.0, 106), (0.13, 0.058, 0.066, 0.069, 0.0, 106), (0.03, 0.061, 0.071, 0.073, 0.0, 106),
            (-0.07, 0.059, 0.067, 0.071, 0.0, 106), (-0.16, 0.05, 0.055, 0.061, 0.0, 104), (-0.235, 0.036, 0.038, 0.047, 0.0, 100), (-0.3, 0.022, 0.022, 0.034, 0.002, 95),
            (-0.37, 0.016, 0.015, 0.029, 0.004, 90), (-0.45, 0.012, 0.011, 0.023, 0.006, 90), (-0.505, 0.007, 0.007, 0.013, 0.007, 90)]
    xs = (0.482, 0.468, 0.448, 0.424, 0.396, 0.365, 0.332, 0.295, 0.25, 0.195, 0.13, 0.06, -0.01, -0.08, -0.145, -0.2, -0.25, -0.3, -0.36, -0.43, -0.505)
    h = Hull(b, keys, xs, (0.49, -0.004), (-0.53, 0.008), rows=9, split=5)
    face(b, h, eye=(0.434, 2.75), r=0.0085, dr=0.44, pads=(0.466, 4.8, 0.0155, 1.15, 0.0085),
         mouth=[(0.482, 6.8, 0), (0.464, 6.5, 0.2), (0.438, 6.1, 0.17), (0.418, 5.6, 0)], nose=0.48, whiskers=0.036)
    for s in (1, -1):
        lp.gem(b, (0.372, 0.036, s * 0.05), (0.008, 0.013, 0.01), 'ear', 6, 3)
        # Short arms bent up so that the mittens meet on the chest.
        limb(b, [(0.232, -0.02, s * 0.044, 0.024, 0.02), (0.205, -0.058, s * 0.056, 0.02, 0.017), (0.206, -0.077, s * 0.052, 0.016, 0.015),
                 (0.226, -0.084, s * 0.038, 0.013, 0.013), (0.246, -0.084, s * 0.027, 0.011, 0.012)], 'arm', 8)
        lp.gem(b, (0.258, -0.083, s * 0.022), (0.02, 0.0135, 0.014), 'paw', 7, 3)
        limb(b, [(-0.15, -0.012, s * 0.032, 0.036, 0.024), (-0.2, -0.028, s * 0.044, 0.028, 0.02), (-0.245, -0.036, s * 0.051, 0.018, 0.017), (-0.285, -0.039, s * 0.053, 0.009, 0.015)], 'arm', 8)
    # Webbed hind feet, the outer toe longest.
    paw(b, 'paw', ((-0.268, -0.037, 0.038), (-0.268, -0.041, 0.066)),
        [(-0.366, -0.036, 0.022), (-0.386, -0.039, 0.036), (-0.402, -0.043, 0.052), (-0.412, -0.047, 0.069), (-0.41, -0.051, 0.084)], 0.0085, web=0.9)

    def extra(name, detail, c, n):
        if name == 'body':
            # The pale head runs down into a bib on the chest.
            along = c[0] - 1.5 * c[1]
            if along > 0.31:
                return '#d8c8a8' if detail == 'back' else '#e2d5bc'
            if along > 0.235:
                return '#a88f6e'
            return '#5f493a' if detail == 'back' else '#735a48'

    def stroke(p, sign):
        # Swimming: the rear body and tail undulate up and down.
        rear = np.clip((-p[:, 0] + 0.05) / 0.58, 0, 1)
        out = p.copy()
        out[:, 1] += sign * 0.13 * rear * rear
        return out

    return b, painter({'back': '#5f493a', 'belly': '#735a48', 'ear': '#8d7357', 'arm': '#5f493a', 'paw': '#3f3029', 'socket': '#e2d5bc', 'pad': '#ece2cd', 'whisker': '#ece2cd',
                       'mouth': '#3f3029', 'nose': '#17161a', 'eye': '#17161a', 'glint': '#eef4f6'}, extra=extra), stroke


def polar_bear():
    """The long-necked swimmer: a flat narrow head with a Roman nose and small round ears, high
    shoulders and higher hips, heavy legs mid-paddle and great oar-like paws with toes and claws."""
    b = lp.Builder()
    keys = [(0.503, 0.018, 0.019, 0.022, -0.012, 104), (0.478, 0.027, 0.027, 0.032, -0.009, 104), (0.448, 0.034, 0.033, 0.037, -0.004, 104),
            (0.416, 0.048, 0.041, 0.05, 0.002, 104), (0.375, 0.056, 0.047, 0.059, 0.005, 106), (0.335, 0.055, 0.051, 0.058, 0.006, 108),
            (0.285, 0.059, 0.057, 0.058, 0.006, 110), (0.225, 0.077, 0.074, 0.073, 0.002, 112), (0.15, 0.101, 0.095, 0.096, 0.0, 114), (0.06, 0.111, 0.106, 0.11, 0.0, 114),
            (-0.05, 0.104, 0.106, 0.114, 0.0, 114), (-0.16, 0.108, 0.101, 0.114, 0.0, 114), (-0.26, 0.108, 0.09, 0.107, 0.0, 112), (-0.345, 0.086, 0.072, 0.086, 0.0, 110),
            (-0.405, 0.051, 0.045, 0.052, 0.002, 108)]
    xs = (0.503, 0.484, 0.46, 0.434, 0.405, 0.372, 0.335, 0.292, 0.242, 0.185, 0.12, 0.05, -0.025, -0.1, -0.175, -0.245, -0.305, -0.36, -0.405)
    h = Hull(b, keys, xs, (0.519, -0.011), (-0.44, 0.006), rows=9, split=5)
    for s in (1, -1):
        patch(b, h, 0.432, s * 2.5, 0.0088, 0.42, 'black', 8, 0.003, sink=-0.0012)
        patch(b, h, 0.4355, s * 2.33, 0.0026, 0.13, 'glint', 4, 0.004, sink=-0.0026)
        lp.gem(b, (0.35, 0.053, s * 0.04), (0.0105, 0.018, 0.018), 'ear', 7, 3)
        lp.gem(b, (0.357, 0.057, s * 0.041), (0.0055, 0.0105, 0.0105), 'inner', 6, 3)
        for line, foot in (
                ([(0.13, 0.0, 0.05, 0.08, 0.052), (0.145 + 0.02 * s, -0.07, 0.074, 0.066, 0.046), (0.15 + 0.04 * s, -0.135, 0.083, 0.049, 0.041), (0.155 + 0.05 * s, -0.19, 0.086, 0.04, 0.037),
                  (0.17 + 0.05 * s, -0.228, 0.086, 0.037, 0.035)], 0.196 + 0.05 * s),
                ([(-0.27, 0.012, 0.05, 0.1, 0.05), (-0.265 - 0.02 * s, -0.062, 0.075, 0.083, 0.047), (-0.285 - 0.035 * s, -0.122, 0.084, 0.056, 0.042), (-0.32 - 0.05 * s, -0.178, 0.086, 0.037, 0.036),
                  (-0.315 - 0.05 * s, -0.228, 0.086, 0.036, 0.034)], -0.291 - 0.05 * s)):
            limb(b, [(x, y, z * s, r, w) for x, y, z, r, w in line], 'leg', 10)
            lp.gem(b, (foot, -0.234, 0.086 * s), (0.05, 0.022, 0.041), 'paw', 9, 3)
            for k in range(4):
                z = 0.086 + (k - 1.5) * 0.0195
                x = foot + 0.043 - 0.005 * abs(k - 1.5)
                lp.gem(b, (x, -0.239, z * s), (0.017, 0.0145, 0.0105), 'toe', 6, 3)
                lp.cone(b, (x + 0.012, -0.241, z * s), (x + 0.028, -0.25, z * s), 0.0036, 4, 'black')
    patch(b, h, 0.4995, 0, 0.0075, 2.6, 'black', 8, 0.007, sink=-0.0012)
    trace(b, h, [(0.5, 6.4, 0), (0.482, 6.3, 0.2), (0.455, 6.0, 0.17), (0.43, 5.4, 0)], 'black')
    lp.cone(b, (-0.415, 0.016, 0.0), (-0.469, 0.004, 0.0), 0.024, 6, 'body:back')

    def extra(name, detail, c, n):
        if name in ('body', 'leg') and detail != 'belly':
            return '#f1ebdc' if n[1] > 0.3 else '#cdc1a3' if n[1] < -0.3 else '#e4dac2'

    def stroke(p, sign):
        # Paddling: the front legs reach and pull (fore and aft), the hind legs trail a little.
        out = p.copy()
        low = np.maximum(0, -0.05 - p[:, 1])
        front = p[:, 0] > -0.1
        out[:, 0] += np.where(front, sign * 0.55 * low, -sign * 0.25 * low)
        return out

    return b, painter({'back': '#e4dac2', 'belly': '#cdc1a3', 'leg': '#e4dac2', 'paw': '#e4dac2', 'toe': '#f1ebdc', 'ear': '#e4dac2', 'inner': '#8f8068',
                       'black': '#17161a', 'glint': '#eef4f6'}, extra=extra), stroke
