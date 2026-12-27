"""Clothes for the customer: cut from a surface, then hung on the body.

A small cloth solver (extended position based dynamics) and the tools to cut
clean edges. Needs only numpy, scipy and numba.
"""
import numpy as np
from numba import njit, prange
from scipy.spatial import cKDTree

import body


def surface(f, low, high, h):
    """Surface nets: an even mesh of quads where f is zero."""
    low, high = np.array(low, float), np.array(high, float)
    n = np.ceil((high - low) / h).astype(int) + 1
    ax = [low[k] + h * np.arange(n[k]) for k in range(3)]
    p = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    v = f(p).reshape(n)
    s = v < 0
    c = [s[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k] for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    total = sum(x.astype(int) for x in c)
    cells = np.argwhere((total > 0) & (total < 8))
    index = -np.ones(n - 1, int)
    index[tuple(cells.T)] = np.arange(len(cells))
    acc, cnt = np.zeros((len(cells), 3)), np.zeros(len(cells))
    corner = np.array([[i, j, k] for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    for a in range(8):
        for b in range(a + 1, 8):
            if np.abs(corner[a] - corner[b]).sum() != 1:
                continue
            va, vb = v[tuple((cells + corner[a]).T)], v[tuple((cells + corner[b]).T)]
            m = (va < 0) != (vb < 0)
            t = va[m] / (va[m] - vb[m])
            acc[m] += corner[a] + (corner[b] - corner[a]) * t[:, None]
            cnt[m] += 1
    vert = low + h * (cells + acc / cnt[:, None])
    tris = []
    for d in range(3):
        u, w = (d + 1) % 3, (d + 2) % 3
        q = np.argwhere(np.diff(s.astype(int), axis=d) != 0)
        q = q[(q[:, u] > 0) & (q[:, w] > 0) & (q[:, u] < n[u] - 1) & (q[:, w] < n[w] - 1)]
        o = np.eye(3, dtype=int)
        ids = [index[tuple((q - a * o[u] - b * o[w]).T)] for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
        flip = s[tuple(q.T)]
        ids = np.stack(ids, 1)
        ids[~flip] = ids[~flip][:, ::-1]
        odd = (q.sum(1) % 2).astype(bool)
        tris.append(np.concatenate([ids[odd][:, [0, 1, 2]], ids[odd][:, [0, 2, 3]], ids[~odd][:, [0, 1, 3]], ids[~odd][:, [1, 2, 3]]]))
    return vert, np.concatenate(tris)


def edges(t):
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
    return np.unique(e, axis=0, return_counts=True)


def mean(v, e):
    s = np.zeros_like(v)
    np.add.at(s, e[:, 0], v[e[:, 1]])
    np.add.at(s, e[:, 1], v[e[:, 0]])
    return s / np.maximum(1, np.bincount(e.ravel(), minlength=len(v)))[:, None]


def even(v, t, f, rounds=12):
    """Spread the points evenly and keep them on the surface."""
    e, _ = edges(t)
    for _ in range(rounds):
        v = v + 0.5 * (mean(v, e) - v)
        for _ in range(2):
            g, d = slope(f, v)
            v = v - g * d[:, None]
    return v


def slope(f, v, h=0.0015):
    d = f(v)
    g = np.stack([f(v + h * k) - f(v - h * k) for k in np.eye(3)], 1) / (2 * h)
    m = np.maximum(np.linalg.norm(g, axis=1), 1e-6)
    return g / m[:, None], d / m


def tidy(v, t):
    used = np.unique(t)
    m = -np.ones(len(v), int)
    m[used] = np.arange(len(used))
    return v[used], m[t], used


def cut(v, t, phi, extra=()):
    """Keep phi < 0. Points close to the line move onto it, so no slivers."""
    e, _ = edges(t)
    d = phi(v)
    size = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1).mean()
    for _ in range(3):
        g, k = slope(phi, v)
        near = np.abs(k) < 0.36 * size
        # Slide along the cloth only.
        n = normals(v, t)
        g = g - n * (g * n).sum(1)[:, None]
        l = np.maximum((g * g).sum(1), 0.05)
        v = v - (g * (k / l)[:, None]) * near[:, None]
    d = phi(v)
    d[np.abs(d) < 0.02 * size] = 0
    inside = d < 0
    keep = t[(d[t] <= 0).all(1) & inside[t].any(1)]
    out, new = [keep], {}
    pts = [v]
    count = len(v)

    def mid(a, b):
        nonlocal count
        k = (min(a, b), max(a, b))
        if k not in new:
            s = d[a] / (d[a] - d[b])
            pts.append((v[a] + (v[b] - v[a]) * s)[None])
            new[k] = count
            count += 1
        return new[k]

    for a, b, c in t[(d[t] > 0).any(1) & (d[t] < 0).any(1)]:
        poly = []
        for p, q in ((a, b), (b, c), (c, a)):
            if d[p] <= 0:
                poly.append(p)
            if (d[p] < 0 < d[q]) or (d[q] < 0 < d[p]):
                poly.append(mid(p, q))
        for i in range(1, len(poly) - 1):
            out.append(np.array([[poly[0], poly[i], poly[i + 1]]]))
    v, t, _ = tidy(np.concatenate(pts), np.concatenate(out))
    return v, t


def normals(v, t):
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


def loops(t):
    """The open edges, each as a ring of points."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    have = set(map(tuple, e))
    after = {a: b for a, b in map(tuple, e) if (b, a) not in have}
    out = []
    while after:
        a, b = after.popitem()
        ring = [a]
        while b != a and b in after:
            ring.append(b)
            b = after.pop(b)
        out.append(np.array(ring))
    return sorted(out, key=len, reverse=True)


def colour(pairs, n):
    """Groups of constraints that share no point can be solved in parallel."""
    used = [set() for _ in range(1)]
    group = np.empty(len(pairs), int)
    mask = np.zeros(n, np.int64)
    for i, (a, b) in enumerate(pairs):
        free = ~(mask[a] | mask[b])
        k = 0
        while not (free >> k) & 1:
            k += 1
        group[i] = k
        mask[a] |= 1 << k
        mask[b] |= 1 << k
    order = np.argsort(group, kind='stable')
    return order, np.concatenate([[0], np.cumsum(np.bincount(group))])


@njit(cache=True, parallel=True, fastmath=True)
def solve(x, inv, pairs, rest, soft, starts, dt, only):
    for g in range(len(starts) - 1):
        for k in prange(starts[g], starts[g + 1]):
            a, b = pairs[k, 0], pairs[k, 1]
            w = inv[a] + inv[b]
            if w == 0:
                continue
            dx, dy, dz = x[a, 0] - x[b, 0], x[a, 1] - x[b, 1], x[a, 2] - x[b, 2]
            l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12
            c = l - rest[k]
            if only and c > 0:
                continue
            m = -c / (w + soft[k] / (dt * dt)) / l
            for i, d in ((0, dx), (1, dy), (2, dz)):
                x[a, i] += inv[a] * m * d
                x[b, i] -= inv[b] * m * d


@njit(cache=True, parallel=True, fastmath=True)
def touch(x, old, inv, j, rings, yoke, part, seat, gap, grip):
    h = 0.002
    for i in prange(len(x)):
        if inv[i] == 0:
            continue
        a, b, c = x[i, 0], x[i, 1], x[i, 2]
        d = body.solid(a, b, c, j, rings, yoke, part, seat) - gap
        if d > 0:
            continue
        gx = body.solid(a + h, b, c, j, rings, yoke, part, seat) - body.solid(a - h, b, c, j, rings, yoke, part, seat)
        gy = body.solid(a, b + h, c, j, rings, yoke, part, seat) - body.solid(a, b - h, c, j, rings, yoke, part, seat)
        gz = body.solid(a, b, c + h, j, rings, yoke, part, seat) - body.solid(a, b, c - h, j, rings, yoke, part, seat)
        m = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12
        gx, gy, gz = gx / m, gy / m, gz / m
        push = min(-d / max(0.5, m / (2 * h)), 0.01)
        a, b, c = a + gx * push, b + gy * push, c + gz * push
        # Friction holds back the slide along the body.
        sx, sy, sz = a - old[i, 0], b - old[i, 1], c - old[i, 2]
        s = sx * gx + sy * gy + sz * gz
        x[i, 0] = a - grip * (sx - s * gx)
        x[i, 1] = b - grip * (sy - s * gy)
        x[i, 2] = c - grip * (sz - s * gz)


class Cloth:
    def __init__(self, v, t, pin=None, ease=1.0, bend=6e-7, stretch=2e-9, part=0, gap=0.004, firm=None):
        self.x, self.t, self.part, self.gap = v.copy(), t, part, gap
        self.v = np.zeros_like(v)
        self.inv = np.ones(len(v))
        if pin is not None:
            self.inv[pin] = 0
        e, _ = edges(t)
        o, self.es = colour(e, len(v))
        self.e = e[o]
        self.er = np.linalg.norm(v[self.e[:, 0]] - v[self.e[:, 1]], axis=1) * ease
        # Opposite corners of neighbouring triangles resist folding.
        side = {}
        pairs = []
        for a, b, c in t:
            for p, q, r in ((a, b, c), (b, c, a), (c, a, b)):
                k = (min(p, q), max(p, q))
                if k in side:
                    pairs.append((side[k], r))
                else:
                    side[k] = r
        b = np.array(pairs)
        o, self.bs = colour(b, len(v))
        self.b = b[o]
        self.br = np.linalg.norm(v[self.b[:, 0]] - v[self.b[:, 1]], axis=1) * ease
        self.stretch = np.full(len(self.e), stretch)
        self.bend = np.full(len(self.b), bend)
        if firm is not None:
            self.bend[firm[self.b].any(1)] *= 0.02

    def run(self, pose, seconds, steps=12, gravity=9.8, damp=2.5, grip=0.35, rounds=2):
        """pose(t) gives the joints and how far the chair has arrived."""
        frames = max(1, int(seconds * 60))
        dt = 1 / 60 / steps
        for f in range(frames):
            for s in range(steps):
                j, seat = pose((f + (s + 1) / steps) / frames)
                old = self.x.copy()
                self.v[:, 1] -= gravity * dt
                self.v *= np.exp(-damp * dt)
                self.x += self.v * dt * (self.inv > 0)[:, None]
                for _ in range(rounds):
                    solve(self.x, self.inv, self.e, self.er, self.stretch, self.es, dt, False)
                solve(self.x, self.inv, self.b, self.br, self.bend, self.bs, dt, False)
                touch(self.x, old, self.inv, j, body.RINGS, body.YOKE, self.part, seat, self.gap, grip)
                self.v = (self.x - old) / dt
                speed = np.linalg.norm(self.v, axis=1)
                self.v *= np.minimum(1, 3 / np.maximum(speed, 1e-9))[:, None]
        return self


def nearest(v, t, q):
    n = normals(v, t)
    d, i = cKDTree(v).query(q)
    return v[i], n[i], d
