"""Creature remake: the reef's hairy frogfish and the cave's psychedelic frogfish, built from the
new tank frogfish (fish_anchored.py: FrogBody, FrogFoot, FrogJaw, FrogLure).

The tank frogfish's parts are assembled where its controller poses them (the jaw at its hinge, the
lure at its base on the snout, a foot on each side), then each species gets its own colouring and
details: the hairy frogfish its tan body with dark stripes and a coat of fine spinules, the
psychedelic frogfish its peach body with white-edged swirling bands. Each is sized to the node it
replaces (head towards +Z, resting on y = 0), with the poses its runtime plays:
`Stroke_Left` / `Stroke_Right` (a tail sweep) and, for the cave, `Step` (the feet walk forward)
and `Hop` (the body lifts off its feet).
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import fish_anchored as fa  # noqa: E402
import lowpoly as lp  # noqa: E402

JAW_HINGE = np.array([0.0, 0.31, 0.16])  # FROGFISH_JAW_HINGE (Frogfish.ts)
LURE_BASE = np.array([0.0, 0.455, 0.275])  # FROGFISH_LURE_BASE


def assembled() -> lp.Builder:
    """The tank frogfish's parts in its body frame (metres of the tank model, face towards +Z)."""
    out = lp.Builder()

    def add(b: lp.Builder, fn) -> None:
        base = len(out.verts)
        for p in b.verts:
            out.v(fn(np.asarray(p, float)))
        for face, part in zip(b.faces, b.face_parts):
            out.f(tuple(base + i for i in face), part)

    add(fa.frog_body()[0], lambda p: p)
    add(fa.frog_jaw()[0], lambda p: p + JAW_HINGE)
    add(fa.frog_lure()[0], lambda p: p + LURE_BASE)
    foot = fa.frog_foot()[0]
    add(foot, lambda p: p)
    # The right foot is the left one mirrored (as the controller does), faces turned back out.
    base = len(out.verts)
    for p in foot.verts:
        out.v(np.asarray(p, float) * [-1, 1, 1])
    for face, part in zip(foot.faces, foot.face_parts):
        out.f(tuple(base + i for i in reversed(face)), 'foot' if part in ('body', 'paddle') else part)
    # Tag the left foot's limb too (it was added as 'body').
    for k in range(len(out.faces)):
        idx = out.faces[k]
        if out.face_parts[k] == 'body' and all(out.verts[i][1] < 0.27 and abs(out.verts[i][0]) > 0.18 for i in idx):
            out.face_parts[k] = 'foot'
    return out


def vertex_parts(b: lp.Builder) -> list[set[str]]:
    parts: list[set[str]] = [set() for _ in b.verts]
    for face, part in zip(b.faces, b.face_parts):
        for i in face:
            parts[i].add(part)
    return parts


def frogfish_variant(species: str, pose: str, length: float):
    """One frogfish variant in its final size, head +Z on y = 0, in `pose`."""
    b = assembled()
    if species == 'hairy':
        # A coat of fine spinules over the upper body (deterministic).
        rng = np.random.default_rng(7)
        for _ in range(90):
            u, v = rng.uniform(0, 2 * math.pi), rng.uniform(0.15, 1.9)
            d = np.array([math.sin(v) * math.cos(u), math.cos(v), math.sin(v) * math.sin(u)])
            root = np.array([0.0, 0.33, -0.02]) + d * [0.28, 0.25, 0.32]
            if root[1] < 0.2:
                continue
            lp.cone(b, root - d * 0.01, root + d * rng.uniform(0.05, 0.1), 0.016, 4, 'spinule')
    pts = np.array(b.verts)
    lo, hi = pts.min(0), pts.max(0)
    k = length / (hi[2] - lo[2])
    centre = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    pts = (pts - centre) * k
    parts = vertex_parts(b)
    s = {'left': 1.0, 'right': -1.0}.get(pose, 0.0)
    for i, p in enumerate(pts):
        foot = 'foot' in parts[i] or 'web' in parts[i] or 'paddle' in parts[i]
        if s:
            rear = max(0.0, min(1.0, (-p[2] - 0.05 * length) / (0.45 * length)))
            p[0] += s * 0.22 * length * rear * rear
        if pose == 'step' and foot:
            p[2] += 0.12 * length * max(0.0, p[1] / (0.3 * length) + 0.3)
        if pose == 'hop' and not foot:
            p[1] += 0.12 * length
    b.verts = [np.array(p) for p in pts]

    if species == 'hairy':
        tan, stripe, pale = '#c9a55a', '#4b3218', '#e8d6a0'

        def colour(part, c, n):
            if part in ('eye', 'eye_ring', 'mouth'):
                return {'eye': '#1a140b', 'eye_ring': pale, 'mouth': stripe}[part]
            if part == 'lure':
                return '#f0d8c8'
            if part == 'spinule':
                return tan if int(c[1] * 900) % 2 else stripe
            if c[1] < 0.18 * length:
                return pale
            # Dark tiger stripes radiating back from the eyes.
            return stripe if math.sin(c[2] / length * 38 + c[1] / length * 14) > 0.45 else tan
    else:
        peach, band, edge, deep = '#f0b79a', '#c86a4a', '#fbf3ea', '#8a3f2c'

        def colour(part, c, n):
            if part in ('eye', 'eye_ring', 'mouth'):
                return {'eye': '#1d2a4a', 'eye_ring': edge, 'mouth': deep}[part]
            if part in ('lure', 'spike_o'):
                return band
            # Swirling white-edged bands, concentric about the face.
            r = math.hypot(c[0], c[1] - 0.45 * length, c[2] - 0.35 * length) / length
            w = math.sin(r * 34 + math.atan2(c[0], c[2]) * 1.5)
            return edge if abs(w) < 0.22 else band if w > 0 else peach

    return b, colour
