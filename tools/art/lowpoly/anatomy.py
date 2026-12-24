"""Anatomy for the large creatures: bodies, foils and surface details that follow a designed form.

`lowpoly.py` lofts plain rings and fans fins from one centre point, which is enough for a light
benchmark. Here a body is a `Hull` whose colour boundary runs along its own edges (so countershading
is a clean drawn line), fins are `foil`s with a leading edge, a trailing edge and a thickness, a ray
is a `Disc` shaped across its span, and eyes, gill slits, mouths and markings are placed with
`patch` and `ribbon` on the surface itself, so they never float or sink.

Units are the toolkit's: head towards +X, +Y up, +Z to the animal's left.
"""
from __future__ import annotations

import math

import numpy as np


def curve(x, keys):
    """Monotone cubic through designed stations: no bulges between them. `keys` is (n, 1 + k)."""
    keys = np.asarray(sorted(map(tuple, keys)), float)
    xs, ys = keys[:, 0], keys[:, 1:]
    h = np.diff(xs)[:, None]
    d = np.diff(ys, axis=0) / h
    m = np.zeros_like(ys)
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs) - 1):
        same = d[i - 1] * d[i] > 0
        w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
        with np.errstate(divide='ignore', invalid='ignore'):
            m[i] = np.where(same, (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]), 0.0)
    x = float(np.clip(x, xs[0], xs[-1]))
    i = int(np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2))
    t, hh = (x - xs[i]) / (xs[i + 1] - xs[i]), xs[i + 1] - xs[i]
    return ((2 * t**3 - 3 * t**2 + 1) * ys[i] + (t**3 - 2 * t**2 + t) * hh * m[i]
            + (-2 * t**3 + 3 * t**2) * ys[i + 1] + (t**3 - t**2) * hh * m[i + 1])


def unit(v):
    v = np.asarray(v, float)
    return v / max(1e-12, float(np.linalg.norm(v)))


class Surface:
    """Anything details can be placed on: `at(a, b)` is a point and its outward normal."""

    def point(self, a, b):
        raise NotImplementedError

    def outward(self, p, a, b):
        raise NotImplementedError

    def at(self, a, b, da=0.004, db=0.08):
        p = self.point(a, b)
        n = unit(np.cross(self.point(a + da, b) - self.point(a - da, b), self.point(a, b + db) - self.point(a, b - db)))
        return p, n if self.outward(n, a, b) else -n


class Hull(Surface):
    """One continuous body. `keys` are stations (x, top, bottom, width, centre y, line), where
    `line` is the angle in degrees from the back (0) to the belly (180) at which the back's colour
    ends. The first `split` rows of facets lie above it, the rest below. Rows count 0 on the back to
    `rows` under the belly; a negative row is the animal's right side. The first `cape` rows are
    named `<part>:cape`, for a third tone along the spine."""

    def __init__(self, b, keys, xs, nose, tail, rows=8, split=5, part='body', shape=None, cape=0):
        self.b, self.xs, self.rows, self.split = b, list(xs), rows, split
        self.half = []
        for x in self.xs:
            top, bottom, width, cy, line = curve(x, keys)
            line = math.radians(line)
            angles = [line * r / split for r in range(split + 1)]
            angles += [line + (math.pi - line) * r / (rows - split) for r in range(1, rows - split + 1)]
            ring = []
            for r, a in enumerate(angles):
                c, s = math.cos(a), math.sin(a)
                k = shape(x, r) if shape else 1.0
                ring.append(np.array([x, cy + c * (top if c >= 0 else bottom) * k, s * width * k]))
            self.half.append(ring)
        rings = []
        for ring in self.half:
            left = [b.v(p) for p in ring]
            right = [b.v(p * [1, 1, -1]) for p in ring[1:-1]]
            rings.append((left, [left[0], *right, left[-1]]))
        for (l0, r0), (l1, r1) in zip(rings, rings[1:]):
            for r in range(rows):
                name = f'{part}:{"cape" if r < cape else "back" if r < split else "belly"}'
                b.f((l0[r], l1[r], l1[r + 1], l0[r + 1]), name)
                b.f((r0[r], r0[r + 1], r1[r + 1], r1[r]), name)
        for (left, right), tip in ((rings[0], nose), (rings[-1], tail)):
            t = b.v([tip[0], tip[1], 0.0])
            for r in range(rows):
                name = f'{part}:{"cape" if r < cape else "back" if r < split else "belly"}'
                b.f((t, left[r], left[r + 1]), name)
                b.f((t, right[r + 1], right[r]), name)

    def point(self, x, row):
        side, row = (-1 if row < 0 else 1), abs(row)
        if row > self.rows:  # past the belly's middle and up the other side
            side, row = -side, 2 * self.rows - row
        i = 0
        while i < len(self.xs) - 2 and x < self.xs[i + 1]:
            i += 1
        t = (x - self.xs[i]) / (self.xs[i + 1] - self.xs[i])
        r = int(min(row, self.rows - 1))
        f = row - r
        p = [self.half[k][r] * (1 - f) + self.half[k][r + 1] * f for k in (i, i + 1)]
        return (p[0] * (1 - t) + p[1] * t) * [1, 1, side]

    def outward(self, n, x, row):
        # The body axis runs through the middle of its ring.
        middle = (self.point(x, 0) + self.point(x, self.rows)) / 2
        return float(np.dot(n, self.point(x, row) - middle)) >= 0


class Disc(Surface):
    """A ray's body and wings as one form. `stations` across the half span are (z, leading x,
    trailing x, height, depth, y); `PROFILE` is the section from the leading to the trailing edge.
    `paint(face, i, j)` names a cell's colour, or (one, other, end) to cut it into two triangles
    so that a patch's `inner` or `outer` end slants."""

    PROFILE = ((0.0, 0.0), (0.07, 0.5), (0.22, 0.9), (0.42, 1.0), (0.62, 0.78), (0.82, 0.4), (1.0, 0.0))

    def __init__(self, b, stations, part='disc', paint=None):
        self.b, self.stations = b, [np.asarray(s, float) for s in stations]
        n = len(self.PROFILE)
        paint = paint or (lambda face, i, j: None)
        grids = {}
        for side in (1, -1):
            grid = []
            for i, s in enumerate(self.stations):
                if i == 0 and side < 0:
                    grid.append(grids[1][0])
                    continue
                rows = []
                for face in (1, -1):
                    rows.append([b.v(self._p(s, j, face) * [1, 1, side]) if face > 0 or 0 < j < n - 1 else rows[0][j]
                                 for j in range(n)])
                grid.append(rows)
            grids[side] = grid
            for i in range(len(grid) - 1):
                for face in (0, 1):
                    name = 'top' if face == 0 else 'under'
                    for j in range(n - 1):
                        a, c = grid[i][face], grid[i + 1][face]
                        painted, forward = paint(name, i, j), (face == 0) == (side < 0)
                        if isinstance(painted, tuple):
                            cut = ((a[j], a[j + 1], c[j]), (a[j + 1], c[j + 1], c[j]))
                            if painted[2] == 'inner':
                                cut = ((a[j], a[j + 1], c[j + 1]), (a[j], c[j + 1], c[j]))
                            for q, tone in zip(cut, painted):
                                b.f(q if forward else q[::-1], f'{part}:{tone or name}')
                            continue
                        q = (a[j], a[j + 1], c[j + 1], c[j])
                        b.f(q if forward else q[::-1], f'{part}:{painted or name}')
            last = grid[-1]
            b.f(tuple(last[0]) + tuple(reversed(last[1][1:-1])), f'{part}:top')

    def _p(self, s, j, face):
        u, h = self.PROFILE[j]
        return np.array([s[1] + (s[2] - s[1]) * u, s[5] + face * h * (s[3] if face > 0 else s[4]), s[0]])

    def point(self, u, z):
        """`u` runs 0..1 back over the top and 0..-1 back along the underside."""
        face, u, side, z = (1 if u >= 0 else -1), abs(u), (1 if z >= 0 else -1), abs(z)
        i = 0
        while i < len(self.stations) - 2 and z > self.stations[i + 1][0]:
            i += 1
        a, c = self.stations[i], self.stations[i + 1]
        t = min(1.0, (z - a[0]) / (c[0] - a[0]))
        j = 0
        while j < len(self.PROFILE) - 2 and u > self.PROFILE[j + 1][0]:
            j += 1
        f = min(1.0, (u - self.PROFILE[j][0]) / (self.PROFILE[j + 1][0] - self.PROFILE[j][0]))
        q = [self._p(s, j, face) * (1 - f) + self._p(s, j + 1, face) * f for s in (a, c)]
        return (q[0] * (1 - t) + q[1] * t) * [1, 1, side]

    def outward(self, n, u, _z):
        return (n[1] >= 0) == (u >= 0)

    def at(self, a, b, da=0.01, db=0.004):
        return super().at(a, b, da, db)


def _facing(b, idx, part, normal):
    p = [b.verts[i] for i in idx]
    if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), normal) < 0:
        idx = tuple(reversed(idx))
    b.outward[len(b.faces)] = np.asarray(normal, float)
    b.f(idx, part)


def patch(b, s, a, c, ra, rc, part, sides=6, lift=0.0025, turn=0.0, sink=0.0008):
    """A low faceted boss on the surface: an eye, a spot, a nostril."""
    p, n = s.at(a, c)
    middle = b.v(p + n * lift)
    rim = []
    for k in range(sides):
        t = turn + 2 * math.pi * k / sides
        q, m = s.at(a + ra * math.cos(t), c + rc * math.sin(t))
        rim.append(b.v(q - m * sink))
    for k in range(sides):
        _facing(b, (middle, rim[k], rim[(k + 1) % sides]), part, n)


def ribbon(b, s, path, part, lift=0.0018, sink=0.0008):
    """A tapered line along the surface: a gill slit, a mouth, a bar. `path` is (a, c, da, dc),
    the half widths; a point with none closes the line."""
    rows = []
    for a, c, da, dc in path:
        p, n = s.at(a, c)
        if da == 0 and dc == 0:
            v = b.v(p - n * sink)
            rows.append((v, v, v, n))
            continue
        (p0, n0), (p1, n1) = s.at(a - da, c - dc), s.at(a + da, c + dc)
        rows.append((b.v(p0 - n0 * sink), b.v(p + n * lift), b.v(p1 - n1 * sink), n))
    for q, r in zip(rows, rows[1:]):
        n = q[3] + r[3]
        for k in (0, 1):
            corners = []
            for v in (q[k], q[k + 1], r[k + 1], r[k]):
                if v not in corners:
                    corners.append(v)
            if len(corners) == 4:
                _facing(b, (corners[0], corners[1], corners[2]), part, n)
                _facing(b, (corners[0], corners[2], corners[3]), part, n)
            elif len(corners) == 3:
                _facing(b, tuple(corners), part, n)


# Fin outlines from root to tip: (height, leading edge, trailing edge), both in root chords
# behind the leading edge's root. A trailing edge beyond the root is the free rear tip.
SICKLE = ((0, 0, 1.0), (0.09, 0.07, 1.24), (0.17, 0.14, 0.98), (0.42, 0.36, 0.82), (0.7, 0.62, 0.86), (0.9, 0.86, 1.0), (1.0, 1.02, 1.1))
UPRIGHT = ((0, 0, 1.0), (0.08, 0.06, 1.16), (0.16, 0.13, 0.98), (0.42, 0.33, 0.88), (0.7, 0.56, 0.86), (0.91, 0.76, 0.92), (1.0, 0.88, 0.98))
ROUNDED = ((0, 0, 1.0), (0.14, 0.06, 1.18), (0.4, 0.2, 1.08), (0.68, 0.38, 1.03), (0.9, 0.6, 0.96), (1.0, 0.74, 0.88))
SMALL = ((0, 0, 1.0), (0.2, 0.18, 1.3), (0.55, 0.5, 1.0), (1.0, 0.95, 1.12))
SWEPT = ((0, 0, 1.0), (0.1, 0.1, 1.14), (0.32, 0.4, 1.04), (0.6, 0.82, 1.2), (0.85, 1.28, 1.48), (1.0, 1.62, 1.7))
BROAD = ((0, 0, 1.0), (0.12, 0.07, 1.14), (0.36, 0.24, 1.06), (0.64, 0.5, 1.04), (0.87, 0.78, 1.04), (1.0, 0.98, 1.06))
LENS = ((0.0, 0.0), (0.22, 1.0), (0.6, 0.7), (1.0, 0.0))


def blade(b, rows, normal, thickness, part, tip_from=None, front=None):
    """A closed fin through `rows` of (leading point, trailing point), root first, lens-shaped in
    section. Rows from index `tip_from` on are named `<part>:tip`; `front` names the leading edge."""
    normal, n, rings = unit(normal), len(rows), []
    for i, (lead, trail) in enumerate(rows):
        lead, trail = np.asarray(lead, float), np.asarray(trail, float)
        t = thickness * (1 - 0.82 * i / (n - 1))
        side = [[lead + (trail - lead) * u + normal * k * h * t for u, h in LENS] for k in (1, -1)]
        rings.append([b.v(p) for p in side[0]] + [b.v(p) for p in reversed(side[1][1:-1])])
    m = len(rings[0])
    for i, (r0, r1) in enumerate(zip(rings, rings[1:])):
        name = f'{part}:tip' if tip_from is not None and i >= tip_from else part
        for j in range(m):
            k = (j + 1) % m
            b.f((r0[j], r1[j], r1[k], r0[k]), f'{part}:{front}' if front and j in (0, m - 1) else name)
    b.f(tuple(rings[0]), part)
    b.f(tuple(reversed(rings[-1])), f'{part}:tip' if tip_from is not None else part)


def foil(b, part, base, out, normal, chord, span, outline, thickness, tip=None, back=(-1, 0, 0), bend=(0, 0, 0), pair=False):
    """A fin from a proportional outline. `tip` is the height at which its tip colour starts;
    `bend` curves it towards its end; `pair` builds the other side too."""
    rows = [tuple(map(float, r)) for r in outline]
    if tip is not None and all(abs(r[0] - tip) > 1e-6 for r in rows):
        i = next(k for k, r in enumerate(rows) if r[0] > tip)
        f = (tip - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0])
        rows.insert(i, tuple(a + (c - a) * f for a, c in zip(rows[i - 1], rows[i])))
    first = None if tip is None else next(i for i, r in enumerate(rows) if r[0] >= tip - 1e-6)
    base, out, back, bend = np.asarray(base, float), unit(out), unit(back), np.asarray(bend, float)
    for side in (1, -1) if pair else (1,):
        m = np.array([1, 1, side])
        blade(b, [tuple((base + back * chord * e + out * span * h + bend * h * h) * m for e in (le, te)) for h, le, te in rows],
              np.asarray(normal, float) * m, thickness, part, first)


def paw(b, part, root, digits, thickness, web=0.9, pair=True):
    """A webbed flipper: `root` is its two root corners, `digits` the tips from one edge to the
    other. Each digit is a low ridge with the web dipping between, so the end is scalloped."""
    ends, (r0, r1) = [np.asarray(d, float) for d in digits], [np.asarray(r, float) for r in root]
    n, columns = len(ends), []
    normal = unit(np.cross(sum(ends) / n - (r0 + r1) / 2, r1 - r0))
    for k in range(2 * n - 1):
        base = r0 + (r1 - r0) * k / (2 * n - 2)
        on_digit = k % 2 == 0
        end = ends[k // 2] if on_digit else base + ((ends[k // 2] + ends[k // 2 + 1]) / 2 - base) * web
        edge = k in (0, 2 * n - 2)
        columns.append((base, end, thickness * (0.0 if edge else 1.0), thickness * (0.0 if edge else 0.62 if on_digit else 0.3)))
    for s in (1, -1) if pair else (1,):
        m = np.array([1, 1, s])
        rows = []
        for base, end, t0, t1 in columns:
            middle = base + (end - base) * 0.55
            top = [b.v((base + normal * t0) * m), b.v((middle + normal * t1) * m), b.v(end * m)]
            under = [top[0] if t0 == 0 else b.v((base - normal * t0) * m), top[1] if t1 == 0 else b.v((middle - normal * t1) * m), top[2]]
            rows.append((top, under))
        for q, r in zip(rows, rows[1:]):
            for face, out in ((0, 1), (1, -1)):
                for i in (0, 1):
                    corners = [q[face][i], q[face][i + 1], r[face][i + 1], r[face][i]]
                    _facing(b, tuple(corners[:3]), part, normal * m * out)
                    _facing(b, (corners[0], corners[2], corners[3]), part, normal * m * out)


def limb(b, stations, part, sides=9):
    """A leg along (x, y, z, fore-and-aft radius, sideways radius), root first. Every ring keeps the
    animal's own sideways axis, so a bent leg never twists."""
    stations = [np.asarray(s, float) for s in stations]
    rings = []
    for i, s in enumerate(stations):
        along = unit(stations[min(i + 1, len(stations) - 1)][:3] - stations[max(i - 1, 0)][:3])
        across = unit(np.array([0, 0, 1.0]) - along * along[2])
        depth = np.cross(across, along)
        rings.append([b.v(s[:3] + depth * math.cos(t) * s[3] + across * math.sin(t) * s[4]) for t in np.arange(sides) * 2 * math.pi / sides])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(sides):
            k = (j + 1) % sides
            b.f((r0[j], r1[j], r1[k], r0[k]), part)
    b.f(tuple(rings[0]), part)
    b.f(tuple(reversed(rings[-1])), part)
