"""Parts for the miniature creatures (docs/astra/miniatures/): rayed fins, leaf plates with spots,
and barrels. Author at a comfortable size (a decimetre or so) and `shrink` to the animal's own."""
from __future__ import annotations

import math

import numpy as np
from anatomy import _facing, unit


def shrink(b, k: float) -> None:
    b.verts = [np.asarray(p, float) * k for p in b.verts]


def rayfan(b, part, root, tips, rows, thickness, web=0.8) -> None:
    """A thin fin on rays: `root` is its two root corners, `tips` the ray ends from one edge to the
    other, `rows` the heights (0..1) its colours change at. The membrane falls short between rays,
    so the edge is scalloped. Faces are named `<part>:<row>:<cell>` for the colouring."""
    ends, (r0, r1) = [np.asarray(t, float) for t in tips], [np.asarray(r, float) for r in root]
    n, columns = len(ends), []
    normal = unit(np.cross(sum(ends) / n - (r0 + r1) / 2, r1 - r0))
    for k in range(2 * n - 1):
        base = r0 + (r1 - r0) * k / (2 * n - 2)
        ray = k % 2 == 0
        end = ends[k // 2] if ray else base + ((ends[k // 2] + ends[k // 2 + 1]) / 2 - base) * web
        edge = k in (0, 2 * n - 2)
        faces = ([], [])
        for h in rows:
            p = base + (end - base) * h
            t = 0 if edge or h >= 1 else thickness * (1 - 0.8 * h) * (1 if ray else 0.35)
            front = b.v(p + normal * t)
            faces[0].append(front)
            faces[1].append(front if t == 0 and h < 1 else b.v(p - normal * t))
        columns.append(faces)
    for k, (q, r) in enumerate(zip(columns, columns[1:])):
        for side, out in ((0, 1), (1, -1)):
            for i in range(len(rows) - 1):
                c = (q[side][i], q[side][i + 1], r[side][i + 1], r[side][i])
                name = f'{part}:{i}:{k}'
                _facing(b, (c[0], c[1], c[2]), name, normal * out)
                _facing(b, (c[0], c[2], c[3]), name, normal * out)


def leaf(b, part, centre, long, wide, thickness, sides=8, spots=(), spot_part='spot') -> None:
    """A lens-shaped plate (a paddle claw, a tail blade): `long` and `wide` are its half axes as
    vectors. Each spot is (along, across, size) in half axes and shows on both faces."""
    centre, long, wide = (np.asarray(v, float) for v in (centre, long, wide))
    normal = unit(np.cross(long, wide))
    for name, at, size, t in [(part, centre, 1.0, thickness)] + [
        (spot_part, centre + long * u + wide * v, s, thickness * max(0.0, 1 - math.hypot(u, v)) + thickness * 0.35)
        for u, v, s in spots
    ]:
        rim = [b.v(at + (long * math.cos(a) + wide * math.sin(a)) * size) for a in np.arange(sides) * 2 * math.pi / sides]
        for out in (1, -1):
            top = b.v(at + normal * t * out)
            for i in range(sides):
                _facing(b, (top, rim[i], rim[(i + 1) % sides]), name, normal * out)


def barrel(b, profile, sides, part_of, turn=0.0, shape=None) -> None:
    """A closed form round the x axis from (x, radius) stations; a radius of 0 closes an end.
    `part_of(row, side)` names each facet; `shape(side)` scales the radius round the ring."""
    rings = []
    for x, r in profile:
        if r == 0:
            rings.append([b.v((x, 0, 0))] * sides)
            continue
        ring = []
        for j in range(sides):
            a, k = turn + 2 * math.pi * j / sides, shape(j) if shape else 1.0
            ring.append(b.v((x, math.cos(a) * r * k, math.sin(a) * r * k)))
        rings.append(ring)
    for i, (q, r) in enumerate(zip(rings, rings[1:])):
        for j in range(sides):
            k = (j + 1) % sides
            corners = []
            for v in (q[j], r[j], r[k], q[k]):
                if v not in corners:
                    corners.append(v)
            b.f(tuple(corners), part_of(i, j))
