"""Pass 027D: consistent face winding for exported compact meshes (no Blender required).

Some coral shapes (branching, cauliflower, two plates, two soft corals and the fans) were exported
with faces wound against their neighbours inside one connected surface. Double-sided rendering
hides the see-through symptom, but the runtime's smooth (creased) normals average a flipped face
with its neighbours, so those vertices shade dark. `orient_faces` makes every orientable connected
surface wind one way: a closed surface outward (positive signed volume), an open one agreeing with
the majority of its original faces (the smallest change). Surfaces that cannot be oriented
(overlapping or non-manifold joins) are left exactly as authored.
"""
from __future__ import annotations


def orient_faces(v, f):
    """`v`: [[x, y, z], ...]; `f`: [[a, b, c], ...]. Returns new face list (same order)."""
    faces = [list(t) for t in f]
    edges: dict[tuple[int, int], list[int]] = {}
    for t, (a, b, c) in enumerate(faces):
        for x, y in ((a, b), (b, c), (c, a)):
            edges.setdefault((min(x, y), max(x, y)), []).append(t)

    def forward(t, a, b):
        x, y, z = faces[t]
        return (x, y) == (a, b) or (y, z) == (a, b) or (z, x) == (a, b)

    sign = [0] * len(faces)
    for seed in range(len(faces)):
        if sign[seed]:
            continue
        comp, ok, closed, stack = [seed], True, True, [seed]
        sign[seed] = 1
        while stack:
            t = stack.pop()
            x, y, z = faces[t]
            for a, b in ((x, y), (y, z), (z, x)):
                ts = edges[(min(a, b), max(a, b))]
                if len(ts) != 2:
                    closed = False
                    if len(ts) > 2:
                        ok = False
                    continue
                o = ts[1] if ts[0] == t else ts[0]
                # Neighbours must traverse the shared edge in opposite directions.
                need = -sign[t] if forward(t, a, b) == forward(o, a, b) else sign[t]
                if not sign[o]:
                    sign[o] = need
                    comp.append(o)
                    stack.append(o)
                elif sign[o] != need:
                    ok = False
        if not ok:
            for t in comp:
                sign[t] = 2  # leave as authored
            continue
        if closed:
            vol = 0.0
            for t in comp:
                p, q, r = (v[i] for i in faces[t])
                d = (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0])
                     + p[2] * (q[0] * r[1] - q[1] * r[0]))
                vol += d if sign[t] > 0 else -d
            keep = vol >= 0
        else:
            keep = sum(1 for t in comp if sign[t] > 0) * 2 >= len(comp)
        for t in comp:
            flip = (sign[t] < 0) == keep
            sign[t] = 3 if flip else 2
    return [[a, c, b] if s == 3 else [a, b, c] for (a, b, c), s in zip(faces, sign)]
