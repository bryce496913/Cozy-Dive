"""Astra A08: the coral library's designs (numpy only; `coral_library.py` exports them).

Each family has three silhouette slots (the ones the reefs were laid out with) and two designs per
slot, so a slot can be drawn two ways without moving a colony. Every design is built twice from the
same random stream: near (1) and far (0) share stems, plates and lobes, and differ in sides and
segments, so the change of tier is a change of facets, never of form.

Topology is placed, not decimated: tubes with five or six sides that swell where they leave their
parent and end in a rounded tip, thin plates with a real underside and rim, domes whose rows follow
their ridges. Space is y up. Each face carries a tone (0 deep .. 1 growth tip).
"""
from __future__ import annotations

import math

import numpy as np

TAU = math.tau
UP = np.array([0.0, 1.0, 0.0])
DESIGNS = 2


def unit(v):
    v = np.asarray(v, float)
    return v / max(1e-9, np.linalg.norm(v))


def heading(az, el):
    return np.array([math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)])


class Shape:
    def __init__(self, detail):
        self.v, self.f, self.t, self.near = [], [], [], bool(detail)

    def pick(self, near, far):
        return near if self.near else far

    def add(self, p):
        self.v.append(np.asarray(p, float))
        return len(self.v) - 1

    def face(self, a, b, c, tone):
        self.f.append((a, b, c))
        self.t.append(float(tone))

    def quad(self, a, b, c, d, tone):
        self.face(a, b, c, tone)
        self.face(a, c, d, tone)

    # ---------------------------------------------------------------- tubes

    def tube(self, path, radii, sides, tones, flat=None, round_tip=True, turn=0.0):
        """A tapering limb along `path`. `flat` = (direction, share): narrower that way. The first
        ring is open (it is buried in the parent); the end is a rounded tip."""
        path = [np.asarray(p, float) for p in path]
        side = None
        rings = []
        for i, p in enumerate(path):
            d = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
            if side is None:
                ref = flat[0] if flat else (np.array([1.0, 0, 0]) if abs(d[0]) < 0.8 else np.array([0, 0, 1.0]))
                side = np.asarray(ref, float)
            side = unit(side - d * side.dot(d))
            other = np.cross(d, side)
            k = flat[1] if flat else 1.0
            rings.append([
                self.add(p + (side * math.cos(q) * k + other * math.sin(q)) * radii[i])
                for q in (turn + (j / sides) * TAU for j in range(sides))
            ])
        for i in range(len(path) - 1):
            for j in range(sides):
                m = (j + 1) % sides
                self.quad(rings[i][j], rings[i + 1][j], rings[i + 1][m], rings[i][m], tones[i])
        d = unit(path[-1] - path[-2])
        tip = self.add(path[-1] + d * radii[-1] * (0.45 if round_tip else 0.12))
        for j in range(sides):
            self.face(rings[-1][j], tip, rings[-1][(j + 1) % sides], tones[-1])
        return rings

    # ---------------------------------------------------------------- domes and lobes

    def dome(self, radius, rows, sides, tone, floor=0.0, squash=None):
        """A closed star-shaped solid on a flat base: `radius(az, el)` from its centre."""
        ids = []
        for i in range(rows):
            el = (i / rows) * math.pi / 2
            ring = []
            for j in range(sides):
                az = ((j + (0.5 if i % 2 else 0)) / sides) * TAU
                p = heading(az, el) * radius(az, el)
                p[1] = max(0.0, p[1]) + floor
                ring.append(self.add(p if squash is None else squash(p)))
            ids.append(ring)
        top = np.array([0, radius(0, math.pi / 2) + floor, 0.0])
        crown = self.add(top if squash is None else squash(top))
        base = self.add(np.array([0, floor, 0.0]) if squash is None else squash(np.array([0, floor, 0.0])))

        def put(a, b, c):
            m = (self.v[a] + self.v[b] + self.v[c]) / 3
            n = np.cross(self.v[b] - self.v[a], self.v[c] - self.v[a])
            self.face(a, b, c, tone(m, unit(n)))

        for i in range(rows - 1):
            for j in range(sides):
                m = (j + 1) % sides
                a, b, c, d = ids[i][j], ids[i][m], ids[i + 1][j], ids[i + 1][m]
                if i % 2:  # the row above is half a step behind
                    put(a, c, d), put(a, d, b)
                else:
                    put(a, c, b), put(b, c, d)
        for j in range(sides):
            put(ids[-1][j], crown, ids[-1][(j + 1) % sides])
            self.face(ids[0][j], ids[0][(j + 1) % sides], base, 0.12)

    def pad(self, r, h=0.05, sides=None, at=(0, 0), tone=0.3):
        """A low holdfast crust spreading over the rock: the limb reads as grown there."""
        sides = sides or self.pick(8, 5)
        low, high = [], []
        for j in range(sides):
            q = (j / sides) * TAU
            k = 1 + 0.16 * math.sin(q * 3 + r * 40)
            low.append(self.add((at[0] + math.cos(q) * r * k, 0, at[1] + math.sin(q) * r * k)))
            high.append(self.add((at[0] + math.cos(q) * r * k * 0.62, h, at[1] + math.sin(q) * r * k * 0.62)))
        top = self.add((at[0], h * 1.3, at[1]))
        for j in range(sides):
            m = (j + 1) % sides
            self.quad(low[j], high[j], high[m], low[m], tone * 0.8)
            self.face(high[j], top, high[m], tone)

    def blob(self, c, r, tone, seed=0.0, tall=1.0, up=None, near=(6, (-0.5, 0.25, 0.85)), far=(4, (-0.35, 0.55)), deep=0.3):
        """A small rounded lobe growing along `up`: a pale crown, dark where it meets its colony."""
        sides, rows = near if self.near else far
        c, up = np.asarray(c, float), unit(UP if up is None else up)
        e = unit(np.cross(up, [0.31, 0.17, 0.93]))
        g = np.cross(e, up)
        rings = []
        for i, el in enumerate(rows):
            rings.append([
                self.add(c + (e * math.cos(q) + g * math.sin(q)) * math.cos(el) * r + up * math.sin(el) * r * tall)
                for q in (seed + ((j + 0.5 * (i % 2)) / sides) * TAU for j in range(sides))
            ])
        low, high = self.add(c - up * r * tall * 0.95), self.add(c + up * r * tall)
        n = len(rings)
        for j in range(sides):
            m = (j + 1) % sides
            self.face(low, rings[0][j], rings[0][m], tone - deep)
            self.face(rings[-1][j], high, rings[-1][m], tone + 0.12)
            for i in range(n - 1):
                a, b, c2, d = rings[i][j], rings[i][m], rings[i + 1][j], rings[i + 1][m]
                k = tone - deep * 0.6 * (1 - (i + 1) / n) if n > 2 else tone - deep * 0.3
                if i % 2:
                    self.face(a, c2, d, k), self.face(a, d, b, k)
                else:
                    self.face(a, c2, b, k), self.face(b, c2, d, k)

    # ---------------------------------------------------------------- plates

    def sheet(self, point, us, vs, thick, tones, wrap=False):
        """A thin two-sided plate: `point(u, v)` with u root (0) to growing rim (1). The root edge
        stays open (it is buried in the core); the rim is closed and carries the pale growth."""
        pts = [[np.asarray(point(u, v), float) for v in vs] for u in us]
        n, m = len(us), len(vs)
        top, bot = [], []
        for i in range(n):
            a, b = [], []
            for j in range(m):
                du = pts[min(i + 1, n - 1)][j] - pts[max(i - 1, 0)][j]
                jl, jr = ((j - 1) % m, (j + 1) % m) if wrap else (max(j - 1, 0), min(j + 1, m - 1))
                normal = unit(np.cross(pts[i][jr] - pts[i][jl], du))
                h = normal * thick * (1 - 0.6 * us[i]) / 2
                a.append(self.add(pts[i][j] + h))
                b.append(self.add(pts[i][j] - h))
            top.append(a)
            bot.append(b)
        spans = range(m) if wrap else range(m - 1)
        for i in range(n - 1):
            for j in spans:
                k = (j + 1) % m
                self.quad(top[i][j], top[i][k], top[i + 1][k], top[i + 1][j], tones[i])
                self.quad(bot[i][j], bot[i + 1][j], bot[i + 1][k], bot[i][k], 0.2 + 0.08 * i / n)
        for j in spans:
            k = (j + 1) % m
            self.quad(top[-1][j], top[-1][k], bot[-1][k], bot[-1][j], 0.97)
        if not wrap:
            for i in range(n - 1):
                self.quad(top[i][0], top[i + 1][0], bot[i + 1][0], bot[i][0], 0.7)
                self.quad(top[i][-1], bot[i][-1], bot[i + 1][-1], top[i + 1][-1], 0.7)


def bend(start, az, el, length, n, rise, sway):
    """A limb that turns gently and climbs towards the light."""
    p, out = np.asarray(start, float), [np.asarray(start, float)]
    for i in range(n):
        el = min(1.5, el + rise / n)
        az += sway / n
        p = p + heading(az, el) * length / n
        out.append(p)
    return out


def along(path, t):
    x = t * (len(path) - 1)
    i = min(int(x), len(path) - 2)
    return path[i] + (path[i + 1] - path[i]) * (x - i)


# ====================================================================== branching


def limb(s, path, r0, r1, sides, lo, hi, flare=1.35):
    """A coral branch: swollen where it leaves its parent, a pale rounded tip."""
    near = s.near
    if not near and len(path) > 3:
        path = [path[0], path[len(path) // 2], path[-1]]
    n = len(path)
    radii = [r0 * flare] + [r0 + (r1 - r0) * i / (n - 1) for i in range(1, n)]
    tones = [lo + (hi - lo) * i / (n - 1) for i in range(n - 1)] + [0.96]
    if near:  # the growing end is paler than the branch below it
        path = path[:-1] + [path[-2] + (path[-1] - path[-2]) * 0.62, path[-1]]
        radii = radii[:-1] + [radii[-2] + (radii[-1] - radii[-2]) * 0.5, radii[-1]]
        tones = tones[:-1] + [0.88, 0.97]
    s.tube(path, radii, sides, tones)


def staghorn(s, slot, rnd):
    """Acropora: leaders that keep growing and throw side branches from along their length."""
    s.pad(0.15)
    count, el, length, subs, rise = [(6, (0.9, 1.2), 0.98, 3, 0.35), (7, (0.3, 0.75), 0.92, 3, 0.75),
                                     (9, (0.65, 1.3), 0.8, 2, 0.45)][slot]
    turn = rnd.uniform(0, TAU)
    for i in range(count):
        az = turn + (i + rnd.uniform(-0.25, 0.25)) / count * TAU
        path = bend((math.cos(az) * 0.05, 0.03, math.sin(az) * 0.05), az, rnd.uniform(*el),
                    length * rnd.uniform(0.78, 1.08), 4, rise, rnd.uniform(-0.5, 0.5))
        limb(s, path, 0.062, 0.03, s.pick(6, 4), 0.32, 0.62)
        for k in range(subs):
            t = 0.28 + 0.5 * (k + rnd.uniform(0, 0.6)) / subs
            side = 1 if (k + i) % 2 else -1
            sub = bend(along(path, t), az + side * rnd.uniform(0.7, 1.25), rnd.uniform(0.45, 0.95),
                       length * rnd.uniform(0.26, 0.42), 2, 0.4, 0)
            limb(s, sub, 0.043, 0.024, s.pick(5, 3), 0.45, 0.68)


def elkhorn(s, slot, rnd):
    """Acropora palmata: broad flattened fronds that divide into blunt fingers."""
    s.pad(0.17)
    turn = rnd.uniform(0, TAU)
    for i in range(5):
        az = turn + (i + rnd.uniform(-0.2, 0.2)) / 5 * TAU
        path = bend((0, 0.02, 0), az, rnd.uniform(0.5, 0.95), rnd.uniform(0.55, 0.78), 3, 0.35, rnd.uniform(-0.3, 0.3))
        d = unit(path[-1] - path[0])
        thin = unit(np.cross(np.cross(d, UP), d))
        across = unit(np.cross(d, thin))
        s.tube(path, [0.07, 0.075, 0.13, 0.17], s.pick(6, 4), [0.3, 0.46, 0.58, 0.66], flat=(thin, 0.34))
        for k in range(4):
            w = (k - 1.5) / 1.5
            lean = unit(d + across * w * 0.55 + UP * 0.25)
            start = path[-1] + across * w * 0.12 - d * 0.03
            end = start + lean * rnd.uniform(0.2, 0.34)
            s.tube([start, (start + end) / 2, end] if s.near else [start, end],
                   [0.062, 0.055, 0.036] if s.near else [0.062, 0.04], s.pick(5, 3),
                   [0.68, 0.82, 0.97] if s.near else [0.75, 0.95], flat=(thin, 0.6))


def corymbose(s, slot, rnd):
    """A cushion: arms spread low from the root and fill the top with upright fingers."""
    s.pad(0.18)
    turn = rnd.uniform(0, TAU)
    for i in range(8):
        az = turn + (i + rnd.uniform(-0.2, 0.2)) / 8 * TAU
        reach = 0.42 if i % 2 else 0.6
        path = bend((0, 0.05, 0), az, 0.35, reach, 3, 0.35, rnd.uniform(-0.3, 0.3))
        limb(s, path, 0.066, 0.042, s.pick(5, 4), 0.28, 0.45)
        for k, t in enumerate((0.45, 0.72, 1.0) if i % 2 == 0 else (0.5, 0.95)):
            at = along(path, t)
            out = math.hypot(at[0], at[2])
            tall = 0.62 - 0.32 * out + rnd.uniform(-0.05, 0.08)
            sub = bend(at, az + rnd.uniform(-0.6, 0.6), 1.05 + rnd.uniform(-0.1, 0.25), tall, 2, 0.2, 0)
            limb(s, sub, 0.046, 0.028, s.pick(5, 3), 0.4, 0.66)


def bottlebrush(s, slot, rnd):
    """Upright stems ringed with short branchlets, whorl over whorl."""
    s.pad(0.16)
    turn = rnd.uniform(0, TAU)
    for i in range(5):
        az = turn + (i + rnd.uniform(-0.2, 0.2)) / 5 * TAU
        path = bend((math.cos(az) * 0.04, 0.03, math.sin(az) * 0.04), az, rnd.uniform(0.95, 1.2),
                    rnd.uniform(0.72, 1.0), 4, 0.3, rnd.uniform(-0.3, 0.3))
        limb(s, path, 0.05, 0.026, s.pick(5, 3), 0.3, 0.62)
        whorls = 6
        for k in range(whorls):
            t = 0.2 + 0.7 * k / (whorls - 1)
            at = along(path, t)
            for q in range(3):
                a = q / 3 * TAU + k * 1.1 + i
                d = unit(np.array([math.cos(a), 0.65, math.sin(a)]))
                ln = (0.17 - 0.07 * t) * rnd.uniform(0.85, 1.15)
                if s.near:
                    s.tube([at, at + d * ln], [0.03, 0.017], 3, [0.62, 0.94])
                else:  # one leaf-shaped facet stands for the branchlet
                    w = np.cross(d, UP) * 0.034
                    s.face(s.add(at - w), s.add(at + w), s.add(at + d * ln * 1.1), 0.8)


# ====================================================================== cauliflower


def sphere_dirs(n, low):
    """Even directions over the upper hemisphere, down to elevation `low`."""
    out = []
    for i in range(n):
        y = math.sin(low) + (1 - math.sin(low)) * (i + 0.5) / n
        out.append((i * 2.39996, math.asin(min(1, y))))
    return out


def pocillopora(s, slot, rnd):
    """Pocillopora: stout knobbly branches packed round a hidden heart, each a blunt club."""
    s.pad(0.2, 0.09, tone=0.2)
    for az, el in sphere_dirs([17, 21, 15][slot], [0.2, 0.05, 0.3][slot]):
        az += rnd.uniform(-0.2, 0.2)
        ln = rnd.uniform(0.86, 1.05) * 0.5
        d = heading(az, el)
        path = [d * 0.06 + UP * 0.05, d * ln * 0.6 + UP * 0.06, d * ln * 0.88 + UP * 0.08, d * ln + UP * 0.09]
        spin = np.cross(d, unit(np.array([rnd.uniform(-1, 1), 0.3, rnd.uniform(-1, 1)])))
        r = rnd.uniform(0.095, 0.118)
        if s.near:
            s.tube(path, [0.055, r * 0.88, r, r * 0.68], 6, [0.24, 0.6, 0.8, 0.92], flat=(unit(spin), 0.72))
        else:
            s.tube([path[0], path[2], path[3]], [0.055, r, r * 0.68], 4, [0.42, 0.78, 0.92], flat=(unit(spin), 0.75))


def paddles(s, slot, rnd):
    """Pocillopora eydouxi: upright flattened paddles with wavy crowns, water between them."""
    s.pad(0.2, 0.07, tone=0.22)
    count = [9, 12, 8][slot]
    for i in range(count):
        inner = i < count // 3
        az = i * 2.39996 + rnd.uniform(-0.2, 0.2)
        el = rnd.uniform(1.15, 1.4) if inner else rnd.uniform(0.55, 0.95)
        path = bend((0, 0.03, 0), az, el, rnd.uniform(0.5, 0.62), 3, 0.35, 0)
        d = unit(path[-1] - path[0])
        thin = heading(az, 0)
        thin = unit(thin - d * thin.dot(d))
        w = rnd.uniform(0.11, 0.15)
        s.tube(path, [0.05, 0.07, w, w * 0.92], s.pick(7, 4), [0.22, 0.46, 0.7, 0.93],
               flat=(thin, 0.38), round_tip=False)


# ====================================================================== massive


def lobed(s, slot, rnd, knobs):
    """Porites: rounded lobes crowding out of a low mound, each paler at its crown and dark where it
    meets its neighbours: a few broad ones, or many knobs."""
    core = [0.6, 0.56, 0.52][slot]
    s.dome(lambda a, e: core * (1 + 0.05 * math.sin(a * 3 + slot)), s.pick(4, 2), s.pick(12, 7),
           lambda m, n: 0.24 + 0.1 * m[1])
    count = [(8, 19), (10, 21), (11, 23)][slot][knobs]
    for i, (az, el) in enumerate(sphere_dirs(count, 0.16)):
        size = rnd.uniform(0.15, 0.2) if knobs else rnd.uniform(0.25, 0.34)
        d = heading(az + rnd.uniform(-0.2, 0.2), el)
        at = d * (core - size * (0.1 if knobs else 0.42))
        at[1] = max(at[1], size * 0.62)
        s.blob(at, size, rnd.uniform(0.62, 0.72), rnd.uniform(0, 1), 1.0, d + UP * 0.35,
               near=(6, (-0.3, 0.3, 0.9)) if knobs else (9, (-0.4, 0.15, 0.65, 1.12)),
               far=(4, (-0.2, 0.7)) if knobs else (6, (-0.3, 0.6)), deep=0.36)
    # Lobes at the rim stop at the rock.
    for p in s.v:
        p[1] = max(0.0, p[1])


def brain(s, slot, rnd, design):
    """Ridges that wander round the colony between deep valleys. The mesh's own rows are the ridge
    lines: a pale crest, a slope, a dark valley floor, a slope. They are laid round a tilted pole, so
    they sweep over the dome instead of ringing it, and swing in and out as they go."""
    ridges = 6
    per = s.pick(4, 2)
    rows, sides = ridges * per + 1, s.pick(22, 13)
    tilt = [0.75, 1.0, 0.6][slot] + design * 0.5
    waves = [(3, 5), (4, 2), (2, 5)][slot] if not design else [(4, 3), (2, 6), (3, 5)][slot]
    phase = rnd.uniform(0, TAU, 3)
    lobes = [(rnd.uniform(0, TAU), rnd.uniform(0.3, 1.0)) for _ in range(3 if design else 1)]
    ct, st = math.cos(tilt), math.sin(tilt)

    def body(d):
        return 0.7 + sum((0.13 if design else 0.05) * max(0.0, d.dot(heading(a, e))) ** 3 for a, e in lobes)

    def place(polar, az, lift):
        d = np.array([math.sin(polar) * math.cos(az), math.cos(polar), math.sin(polar) * math.sin(az)])
        d = np.array([d[0], d[1] * ct - d[2] * st, d[1] * st + d[2] * ct])
        p = d * (body(d) + lift)
        p[1] = p[1] if p[1] > 0 else 0.1 * p[1]
        return s.add(p)

    # Crest and valley floors take 60 % of the width, the slopes between them the rest.
    share = [0.0, 0.3, 0.5, 0.8] if per == 4 else [0.0, 0.5]
    lifts = [0.036, 0.036, -0.036, -0.036] if per == 4 else [0.012, 0.012]
    tones = [0.76, 0.54, 0.34, 0.5] if per == 4 else [0.7, 0.44]
    ids = []
    for i in range(1, rows):
        k, part = divmod(i - 1, per)
        at = (k + share[part] + 0.35) / (ridges + 0.3)
        env = math.sin(at * math.pi) ** 0.5
        ring = []
        for j in range(sides):
            az = j / sides * TAU
            wander = 0.05 * math.sin(waves[0] * az + phase[0] + at * 3) + 0.03 * math.sin(waves[1] * az + phase[1] - at * 4)
            ring.append(place((at + wander * env) * math.pi, az, lifts[part]))
        ids.append(ring)
    first, last = place(0, 0, -0.03), place(math.pi, 0, 0)

    def put(a, b, c, tone):
        y = (s.v[a][1] + s.v[b][1] + s.v[c][1]) / 3
        s.face(a, b, c, 0.15 if y < 0.0 else tone)

    for i in range(len(ids) - 1):
        for j in range(sides):
            m = (j + 1) % sides
            put(ids[i][j], ids[i][m], ids[i + 1][m], tones[i % per])
            put(ids[i][j], ids[i + 1][m], ids[i + 1][j], tones[i % per])
    for j in range(sides):
        m = (j + 1) % sides
        put(first, ids[0][m], ids[0][j], 0.3)
        put(last, ids[-1][j], ids[-1][m], 0.3)


# ====================================================================== plates


def outline(rnd, lobes, depth=0.12):
    a, b = rnd.uniform(0, TAU, 2)
    return lambda q: 1 - depth + depth * math.sin(q * lobes + a) + depth * 0.5 * math.sin(q * (lobes + 3) + b)


def steps(n, start=0.0):
    return [start + (1 - start) * i / (n - 1) for i in range(n)]


def around(n):
    return [i / n * TAU for i in range(n)]


BANDS = [0.4, 0.52, 0.62, 0.8, 0.9]


def bands(n):
    return [BANDS[min(4, round(i * 4 / max(1, n - 2)))] for i in range(n - 1)]


def stalk(s, at, top, r0, r1):
    s.tube([(at[0], 0, at[1]), (at[0], top * 0.5, at[1]), (at[0], top, at[1])], [r0, r0 * 0.7, r1],
           s.pick(8, 5), [0.2, 0.28, 0.34], round_tip=False)


def table(s, at, y, reach, rnd, lobes, lean=0.05, dish=0.05):
    edge, tilt = outline(rnd, lobes), rnd.uniform(0, TAU)
    us, vs = steps(s.pick(5, 3), 0.02), around(s.pick(20, 11))

    def point(u, q):
        r = reach * u * edge(q)
        x, z = math.cos(q) * r, math.sin(q) * r
        lift = dish * u * u + 0.022 * math.sin(q * lobes * 2 + tilt) * u ** 3
        return (at[0] + x, y + lift + lean * (x * math.cos(tilt) + z * math.sin(tilt)), at[1] + z)

    s.sheet(point, us, vs, 0.055, bands(len(us)), wrap=True)


def tables(s, slot, rnd, design):
    if not design:
        # One broad scalloped table over a short flared foot, a small new one budding beside it.
        table(s, (0.02, 0), 0.3, 0.72, rnd, 5)
        stalk(s, (0.02, 0), 0.28, 0.11, 0.24)
    else:
        # Two tables sharing a foot, the higher shading part of the lower.
        table(s, (-0.16, 0.08), 0.17, 0.56, rnd, 4)
        table(s, (0.2, -0.1), 0.35, 0.5, rnd, 5)
        stalk(s, (-0.01, 0.0), 0.15, 0.1, 0.2)
        stalk(s, (0.0, -0.01), 0.32, 0.09, 0.17)


def shelves(s, slot, rnd, design):
    if not design:
        # Half-round shelves climbing round a knobbly core, water between the tiers.
        s.dome(lambda a, e: 0.08 + 0.48 * math.sin(e) ** 0.7 + 0.03 * math.sin(a * 3), s.pick(5, 3), s.pick(9, 6),
               lambda m, n: 0.24 + 0.2 * m[1])
        for k in range(6):
            a0 = k * 2.15 + rnd.uniform(-0.2, 0.2)
            reach, y = 0.74 - 0.075 * k + rnd.uniform(-0.03, 0.03), 0.1 + 0.105 * k
            edge = outline(rnd, 6, 0.09)
            half = 1.15 + rnd.uniform(-0.1, 0.15)

            def point(u, v, a0=a0, reach=reach, y=y, edge=edge, half=half):
                q = a0 + v * half
                r = 0.16 + (reach * edge(q) * (1 - 0.3 * abs(v) ** 3) - 0.16) * u
                return (math.cos(q) * r, y + 0.1 * u * u + 0.02 * math.sin(q * 9) * u, math.sin(q) * r)

            us = steps(s.pick(4, 3))
            s.sheet(point, us, [-1 + 2 * i / (s.pick(10, 5) - 1) for i in range(s.pick(10, 5))], 0.05, bands(len(us)))
        return
    # One sheet wound upwards in a spiral, narrowing as it climbs (Montipora's whorl).
    s.dome(lambda a, e: 0.11 + 0.47 * math.sin(e) ** 0.7, s.pick(5, 3), s.pick(8, 6), lambda m, n: 0.22 + 0.2 * m[1])
    turns, edge = 2.6, outline(rnd, 5, 0.08)
    n = s.pick(40, 20)
    us = steps(s.pick(4, 3))

    def point(u, v):
        q = v * turns * TAU
        r = 0.1 + (0.76 - 0.42 * v) * edge(q) * u * min(1, 0.45 + 5 * v)
        return (math.cos(q) * r, 0.07 + 0.55 * v + 0.13 * u * u + 0.018 * math.sin(q * 6) * u, math.sin(q) * r)

    s.sheet(point, us, [i / (n - 1) for i in range(n)], 0.045, bands(len(us)))


def leaves(s, slot, rnd, design):
    if not design:
        # Lettuce coral: upright ruffled leaves standing in a rosette.
        s.pad(0.2, 0.07, tone=0.25)
        for k in range(9):
            inner = k < 3
            a0 = (k / 3 * TAU + 0.4) if inner else ((k - 3) / 6 * TAU + rnd.uniform(-0.15, 0.15))
            tall, out = (0.7, 0.16) if inner else (rnd.uniform(0.5, 0.64), 0.56)
            wide = 0.75 if inner else rnd.uniform(0.5, 0.62)
            phase = rnd.uniform(0, TAU)

            def point(u, v, a0=a0, tall=tall, out=out, wide=wide, phase=phase):
                q = a0 + v * wide * (0.5 + 0.5 * u)
                r = 0.1 + out * u ** 1.3 + 0.045 * math.sin(v * 7 + phase) * u * u
                return (math.cos(q) * r, 0.03 + tall * u * (1 - 0.22 * v * v) + 0.03 * math.cos(v * 7 + phase) * u, math.sin(q) * r)

            us = steps(s.pick(4, 3))
            s.sheet(point, us, [-1 + 2 * i / (s.pick(7, 4) - 1) for i in range(s.pick(7, 4))], 0.045, bands(len(us)))
        return
    # Vase coral (Turbinaria): a frilled funnel with a smaller one rising inside it.
    stalk(s, (0, 0), 0.16, 0.18, 0.15)
    for reach, tall, y, frill in ((0.66, 0.52, 0.1, 7), (0.32, 0.56, 0.14, 5)):
        phase = rnd.uniform(0, TAU)

        def point(u, q, reach=reach, tall=tall, y=y, frill=frill, phase=phase):
            wave = math.sin(q * frill + phase) * u ** 3
            r = 0.1 + (reach - 0.1) * u ** 1.25 * (1 + 0.1 * wave)
            return (math.cos(q) * r, y + tall * (0.35 * u + 0.65 * u * u) + 0.06 * math.cos(q * frill + phase) * u ** 3, math.sin(q) * r)

        us = steps(s.pick(5, 3))
        s.sheet(point, us, around(s.pick(24, 13)), 0.05, bands(len(us)), wrap=True)


# ====================================================================== sponges


def chimney(s, at, lean, h, w, profile, ribs=0, sides=9):
    """A sponge tube: fluted outside, a rolled pale lip and a dark throat."""
    sides = s.pick(sides, max(5, sides // 2 + 1))
    levels = s.pick([0, 0.22, 0.5, 0.78, 1.0], [0, 0.5, 1.0])
    rings = []

    def centre(t):
        return np.array([at[0] + lean[0] * t * t, h * t, at[1] + lean[1] * t * t])

    def ring(t, r, flute, dy=0.0):
        c = centre(t)
        return [s.add(c + np.array([
            math.cos(q) * r * (1 + flute * (1 if j % 2 else -1)), dy, math.sin(q) * r * (1 + flute * (1 if j % 2 else -1))]))
            for j, q in enumerate((j / sides * TAU for j in range(sides)))]

    if ribs and sides % 2:
        sides += 1
    for t in levels:
        rings.append(ring(t, w * profile(t), 0.09 if ribs else 0))
    for i in range(len(rings) - 1):
        for j in range(sides):
            m = (j + 1) % sides
            k = 0.3 + 0.42 * levels[i + 1]
            s.quad(rings[i][j], rings[i + 1][j], rings[i + 1][m], rings[i][m], k - (0.1 if ribs and j % 2 else 0))
    lip = ring(1.0, w * profile(1.0) * 0.74, 0, h * 0.012 + 0.008)
    throat = ring(0.5, w * profile(0.5) * 0.55, 0)
    floor = s.add(centre(0.42))
    for j in range(sides):
        m = (j + 1) % sides
        s.quad(rings[-1][j], lip[j], lip[m], rings[-1][m], 0.96)
        s.quad(lip[j], throat[j], throat[m], lip[m], 0.06)
        s.face(throat[j], floor, throat[m], 0.0)


BARREL = lambda t: 0.72 + 0.5 * math.sin(math.pi * (0.12 + 0.72 * t))  # noqa: E731
PIPE = lambda t: 1.12 - 0.34 * math.sin(math.pi * min(1, t * 1.1)) * 0.5 + 0.06 * t  # noqa: E731
VASE = lambda t: 0.5 + 0.18 * t + 0.62 * t ** 2.4  # noqa: E731


def sponge(s, slot, rnd, design):
    s.pad([0.3, 0.27, 0.22][slot], 0.06, s.pick(10, 6), tone=0.22)
    if slot == 0:
        if not design:
            chimney(s, (-0.1, -0.06), (-0.03, -0.02), 0.95, 0.25, BARREL, 1, 14)
            chimney(s, (0.2, 0.17), (0.07, 0.07), 0.56, 0.15, BARREL, 1, 12)
        else:
            chimney(s, (0, 0), (0.03, 0.0), 0.95, 0.36, VASE, 1, 16)
            chimney(s, (-0.2, 0.22), (-0.1, 0.12), 0.42, 0.13, VASE, 0, 8)
        return
    count, tall, wide, spread, profile = {
        (1, 0): (8, (0.3, 0.72), (0.07, 0.09), 0.24, PIPE),
        (1, 1): (6, (0.34, 0.7), (0.12, 0.15), 0.25, VASE),
        (2, 0): (6, (0.5, 0.95), (0.075, 0.095), 0.15, PIPE),
        (2, 1): (4, (0.5, 0.95), (0.11, 0.13), 0.14, VASE),
    }[(slot, design)]
    for k in range(count):
        a = k * 2.39996 + rnd.uniform(-0.2, 0.2)
        r = spread * math.sqrt((k + 0.4) / count)
        h = tall[1] if k == 0 else rnd.uniform(tall[0], tall[1] * 0.92)
        reach = h * rnd.uniform(0.1, 0.3)
        chimney(s, (math.cos(a) * r, math.sin(a) * r), (math.cos(a) * reach, math.sin(a) * reach), h,
                rnd.uniform(*wide), profile, 0, 7 if profile is PIPE else 9)


# ====================================================================== soft coral


def toadstool(s, slot, rnd, design):
    s.pad(0.13, 0.05, tone=0.3)
    phase = rnd.uniform(0, TAU)
    frill, drop, lift = (5, 0.1, 0.0) if not design else (7, -0.08, 0.05)

    def point(u, q):
        wave = math.sin(q * frill + phase) * u ** 2
        r = 0.34 * u * (1 + 0.12 * wave)
        return (math.cos(q) * r, 0.36 - drop * u * u + (0.045 + lift) * wave, math.sin(q) * r)

    us = steps(s.pick(5, 3), 0.03)
    s.sheet(point, us, around(s.pick(20, 11)), 0.075, [0.56, 0.62, 0.7, 0.86][-(len(us) - 1):], wrap=True)
    s.tube([(0, 0, 0), (0.02, 0.17, 0), (0, 0.3, 0)], [0.12, 0.085, 0.15], s.pick(8, 5), [0.4, 0.5, 0.55], round_tip=False)


def fingers(s, slot, rnd, design):
    """Finger leather coral: a fleshy trunk dividing into soft rounded fingers."""
    s.pad(0.17, 0.05, tone=0.3)
    trunk = [np.array([0, 0.0, 0]), np.array([0.01, 0.16, 0]), np.array([0, 0.32, 0.0])]
    s.tube(trunk, [0.15, 0.125, 0.15], s.pick(8, 5), [0.34, 0.42, 0.48])
    count = 9 if not design else 7
    for k in range(count):
        a = k * 2.39996
        el = 1.4 - 0.85 * math.sqrt(k / count) + rnd.uniform(-0.08, 0.08)
        start = np.array([math.cos(a) * 0.05, 0.24 + 0.02 * (k % 3), math.sin(a) * 0.05])
        r = rnd.uniform(0.058, 0.07)
        path = bend(start, a, el, rnd.uniform(0.44, 0.66), 3, 0.45, rnd.uniform(-0.4, 0.4))
        if s.near:
            s.tube(path, [r * 1.25, r, r * 0.98, r * 0.86], 6, [0.46, 0.58, 0.7, 0.9])
        else:
            s.tube([path[0], path[1], path[3]], [r * 1.25, r, r * 0.9], 4, [0.5, 0.64, 0.86])
        if design:
            for side in (-1, 1):
                sub = bend(along(path, 0.5), a + side * 1.1, 0.9, rnd.uniform(0.16, 0.24), 2, 0.3, 0)
                s.tube(sub if s.near else [sub[0], sub[2]], [r, r * 0.8, r * 0.66] if s.near else [r, r * 0.7],
                       s.pick(5, 3), [0.6, 0.74, 0.9] if s.near else [0.66, 0.88])


def blossom(s, slot, rnd, design):
    """Dendronephthya: a pale trunk carrying round bunches of polyps (or, as the second design,
    broad lobes stacked like broccoli)."""
    s.pad(0.12, 0.05, tone=0.35)
    trunk = bend((0, 0, 0), rnd.uniform(0, TAU), 1.45, 0.72, 4, 0.05, 0.4)
    s.tube(trunk, [0.085, 0.07, 0.06, 0.05, 0.035], s.pick(6, 4), [0.42, 0.48, 0.52, 0.56, 0.6])
    count = 15 if not design else 8
    for k in range(count):
        t = 0.3 + 0.62 * k / (count - 1)
        a = k * 2.39996
        out = (0.17 - 0.08 * t) if not design else (0.13 - 0.06 * t)
        at = along(trunk, t)
        end = at + np.array([math.cos(a) * out, 0.07 + 0.03 * t, math.sin(a) * out])
        s.tube([at, end], [0.03, 0.022], s.pick(4, 3), [0.52, 0.56])
        size = rnd.uniform(0.078, 0.1) if not design else rnd.uniform(0.11, 0.14)
        s.blob(end + UP * 0.02, size, rnd.uniform(0.7, 0.8), a, 0.9 if not design else 0.72)
    s.blob(trunk[-1] + UP * 0.03, 0.085, 0.8)


# ====================================================================== sea fans


def fan_net(s, slot, rnd):
    """A gorgonian's net: ribs that fork as they spread, tied by short links laid like brickwork."""
    s.pad(0.06, 0.04, s.pick(6, 4), tone=0.3)
    half = [1.0, 0.85, 1.12][slot]
    lean = [0.0, 0.08, 0.2][slot]
    reach = lambda q: 0.78 * (1 - 0.1 * q * q + 0.05 * math.sin(q * 5 + slot))  # noqa: E731
    root = np.array([0, 0.13, 0.0])
    s.tube([(0, 0, 0), root * 0.55, root], [0.036, 0.027, 0.026], s.pick(5, 3), [0.34, 0.4, 0.42], round_tip=False)
    wave = rnd.uniform(0, TAU)

    def at(q, t):
        r = 0.04 + reach(q) * t
        a = q * half * (0.65 + 0.35 * t) + lean * t * t + 0.05 * math.sin(t * 7 + q * 4 + wave)
        return root + np.array([math.sin(a) * r, math.cos(a) * r, 0.045 * math.sin(a * 2.4 + t * 3 + wave)])

    ribs, inner, outer = 6, s.pick(3, 2), s.pick(4, 2)
    fork = 0.4
    lines = []
    for i in range(ribs):
        q = -1 + 2 * (i + 0.5) / ribs
        path = [at(q * (0.6 + 0.4 * t / fork) if t else 0, t) for t in np.linspace(0, fork, inner + 1)]
        s.tube(path, list(np.linspace(0.02, 0.013, inner + 1)), 3, list(np.linspace(0.42, 0.58, inner + 1)), round_tip=False)
        for side in (-1, 1):
            q2 = q + side * 0.5 / ribs
            line = [q2 if t > fork else q for t in np.linspace(fork, 1, outer + 1)]
            ts = np.linspace(fork, 1 if rnd.random() < 0.6 else 0.88, outer + 1)
            s.tube([at(a, t) for a, t in zip(line, ts)], list(np.linspace(0.013, 0.007, outer + 1)), 3,
                   list(np.linspace(0.6, 0.94, outer + 1)))
            lines.append(q2)
    # The links that fuse neighbouring ribs into a net.
    rows = s.pick(5, 3)
    for k in range(rows):
        t = fork + 0.06 + (0.9 - fork) * k / rows
        for i in range(len(lines) - 1):
            if (i + k) % 2:
                continue
            a, b = at(lines[i], t), at(lines[i + 1], t + 0.03)
            s.tube([a, b], [0.0075, 0.0075], 3, [0.66, 0.66], round_tip=False)
        if k < 2:
            for i in range(ribs - 1):
                q = -1 + 2 * (i + 0.5) / ribs
                u = 0.2 + 0.12 * k + 0.05 * (i % 2)
                s.tube([at(q, u), at(q + 2 / ribs, u + 0.02)], [0.009, 0.009], 3, [0.52, 0.52], round_tip=False)


def candelabra(s, slot, rnd):
    """A comb gorgonian: low arms sweep out in one plane and each carries a row of upright whips."""
    s.pad(0.07, 0.04, s.pick(6, 4), tone=0.3)
    sides = s.pick(4, 3)
    s.tube([(0, 0, 0), (0, 0.1, 0), (0.01, 0.8, 0)] if not s.near else [(0, 0, 0), (0, 0.1, 0), (0.01, 0.45, 0.01), (0.0, 0.84, 0)],
           [0.036, 0.026, 0.014] if not s.near else [0.036, 0.027, 0.021, 0.013], sides,
           [0.34, 0.5, 0.92] if not s.near else [0.34, 0.45, 0.62, 0.92])
    wave = rnd.uniform(0, TAU)
    for side in (-1, 1):
        for tier in range(2):
            reach, y = (0.52, 0.12) if tier == 0 else (0.27, 0.3)
            reach *= 1.0 if side > 0 else (0.94, 1.0, 1.08)[slot]
            arm = [np.array([side * reach * t, y + 0.16 * t * t + 0.02 * math.sin(t * 5 + wave), 0.03 * math.sin(t * 3 + tier)])
                   for t in np.linspace(0, 1, s.pick(5, 3))]
            s.tube(arm, list(np.linspace(0.022, 0.014, len(arm))), sides, list(np.linspace(0.42, 0.6, len(arm))), round_tip=False)
            whips = 5 if tier == 0 else 2
            for k in range(whips):
                t = 0.3 + 0.7 * k / (whips - 1)
                base = along(arm, t)
                top = (0.82 - 0.26 * (abs(base[0]) / 0.52) ** 2 + rnd.uniform(-0.05, 0.05)) if tier == 0 else rnd.uniform(0.76, 0.86)
                mid = base + np.array([side * 0.02, (top - base[1]) * 0.5, 0.02 * math.sin(k + wave)])
                end = np.array([base[0] + side * 0.005, top, base[2]])
                s.tube([base, mid, end] if s.near else [base, end], [0.016, 0.014, 0.009] if s.near else [0.016, 0.01], sides,
                       [0.56, 0.74, 0.95] if s.near else [0.66, 0.93])


# ====================================================================== the library

BRANCHING = [bottlebrush, elkhorn, corymbose]


def design(family, slot, which, detail):
    """One design: vertices, faces, a tone per face (y up, not yet fitted to its slot)."""
    rnd = np.random.default_rng(sum(map(ord, family)) * 7919 + slot * 104729 + which * 1299709 + 8)
    s = Shape(detail)
    if family == 'branching':
        (BRANCHING[slot] if which else staghorn)(s, slot, rnd)
    elif family == 'cauliflower':
        (paddles if which else pocillopora)(s, slot, rnd)
    elif family == 'massive':
        lobed(s, slot, rnd, which)
    elif family == 'brain':
        brain(s, slot, rnd, which)
    elif family == 'plate':
        [tables, shelves, leaves][slot](s, slot, rnd, which)
    elif family == 'sponge':
        sponge(s, slot, rnd, which)
    elif family == 'soft':
        [toadstool, fingers, blossom][slot](s, slot, rnd, which)
    elif family == 'fan':
        (candelabra if which else fan_net)(s, slot, rnd)
    else:
        raise ValueError(family)
    return np.array(s.v), np.array(s.f, int), np.clip(np.array(s.t), 0, 1)


def seat(v, box, base):
    """Fit a design to its slot: exactly its box, rooted over its footprint's centre. The shear
    that moves the root fades out towards the crown, so nothing leans at its foot."""
    lo, hi = np.array(box[:3], float), np.array(box[3:], float)
    v = v.copy()
    for _ in range(6 if base is not None else 0):
        a, b = v.min(0), v.max(0)
        v = lo + (v - a) * (hi - lo) / np.maximum(1e-9, b - a)
        h = v[:, 1] / hi[1]
        foot = v[h < 0.05][:, [0, 2]]
        shift = np.asarray(base, float) - (foot.min(0) + foot.max(0)) / 2
        v[:, 0] += shift[0] * (1 - h)
        v[:, 2] += shift[1] * (1 - h)
    a, b = v.min(0), v.max(0)
    return lo + (v - a) * (hi - lo) / np.maximum(1e-9, b - a)
