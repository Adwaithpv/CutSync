"""Dress the customer: shirt, trousers, shoes, and real arms on the rests.

Run `node parts.mjs work` first, then `python guest.py work`. Everything is
sewn in the frame of `customer.glb` and written to `public/salon/cast`.
"""
import gzip
import json
import sys
import time
from pathlib import Path

import numpy as np
from scipy.interpolate import LinearNDInterpolator, PchipInterpolator, interp1d
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, reverse_cuthill_mckee
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as R

import body
import drape
import light

J = body.joints
unit = body.unit
HEM, WAIST = 0.835, 0.845  # The shirt is tucked in with a little cloth to spare.
CUFF = 0.178  # length of the sleeve from the shoulder


def low(a, b, t):
    t = np.clip((t - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def half(p):
    """Both sides of the body are cut from one pattern."""
    return np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)


def pieces(v, t):
    """Only the largest connected part. Scraps of the cut fall to the floor."""
    a, b = np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]]
    _, lab = connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(len(v),) * 2), directed=False)
    return drape.tidy(v, t[lab[t[:, 0]] == np.bincount(lab).argmax()])[:2]


def grid(rows, cols, closed=False, flip=False):
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols if closed else cols - 1), indexing='ij')
    a, b = (i * cols + j).ravel(), (i * cols + (j + 1) % cols).ravel()
    t = np.concatenate([np.stack([a, b, b + cols], 1), np.stack([a, b + cols, a + cols], 1)])
    return t[:, ::-1] if flip else t


def calm(x, t, amount, f, rounds=2, gap=0.003):
    """Iron the cloth: smooth it where `amount` says so, then keep it off the skin."""
    e, n = drape.edges(t)
    amount = np.broadcast_to(np.asarray(amount, float), len(x)).copy()
    amount[e[n == 1].ravel()] = 0
    for _ in range(rounds):
        x = x + 0.6 * amount[:, None] * (drape.mean(x, e) - x)
        g, d = drape.slope(f, x)
        x = x + g * (np.maximum(0, gap - d) * (amount > 0))[:, None]
    return x


# Shirt --------------------------------------------------------------------


def cut_shirt(h=0.0075):
    j = J('cut')
    down = unit(j[1] - j[0])
    along = lambda p: (half(p) - j[0]) @ down

    def f(p):
        up = body.field(p, j, body.RINGS, body.YOKE, 2, 0.0)
        # Room to move: little on the shoulders, more at the waist and cuffs.
        return up - (0.006 + 0.009 * low(1.12, 0.92, p[:, 1]) + 0.009 * low(0.0, 0.14, along(p)))

    v, t = drape.surface(f, (-0.46, 0.75, -0.24), (0.46, 1.36, 0.16), h)
    v = drape.even(v, t, f, 10)
    neck = lambda p: 1 - np.hypot(p[:, 0] / 0.081, (p[:, 2] + 0.034) / 0.0615)
    v, t = drape.cut(v, t, lambda p: np.where(p[:, 1] > 1.12, neck(p) * 0.065, -1))
    v, t = drape.cut(v, t, lambda p: np.where(np.abs(p[:, 0]) > 0.2, along(p) - CUFF, -1))
    v, t = drape.cut(v, t, lambda p: np.where(np.abs(p[:, 0]) < 0.24, HEM - p[:, 1], -1))
    return pieces(v, t)


def wear_shirt(v, t):
    ring = drape.loops(t)
    neck = max(ring, key=lambda r: v[r, 1].mean())
    hem = min(ring, key=lambda r: v[r, 1].mean())
    firm = (np.abs(v[:, 0]) < 0.017) & (v[:, 2] > 0)
    c = drape.Cloth(v, t, pin=np.r_[neck, hem], ease=1.004, bend=1.5e-7, firm=firm)
    a = c.x[hem].copy()
    b = a + [0, WAIST - HEM, 0]
    skin = lambda p: body.field(p, J('stand'), body.RINGS, body.YOKE, 1, 0.0) - 0.004
    for _ in range(4):
        g, d = drape.slope(skin, b)
        g[:, 1] = 0
        b -= g * d[:, None]
    b = gaussian_filter1d(b, 1.5, axis=0, mode='wrap')
    for k in np.linspace(0, 1, 13)[1:]:
        c.x[hem] = a + (b - a) * k
        c.run(lambda s: (J('cut'), 0.0), 0.034)
    c.run(lambda s: (J('cut'), 0.0), 0.3)
    start = c.x.copy(), c.v.copy()
    c.run(lambda s: (J('cut', 'stand', low(0, 1, s)), 0.0), 0.7)
    c.run(lambda s: (J('stand'), 0.0), 0.6, damp=5)
    stand = c.x.copy()
    c.x, c.v = start
    c.run(lambda s: (J('cut', 'sit', low(0, 1, s)), 0.0), 0.8)
    c.run(lambda s: (J('sit'), low(0, 1, s)), 0.5)
    c.run(lambda s: (J('sit'), 1.0), 0.8, damp=5)
    waist = 0.25 + 0.75 * low(0.96, 0.90, v[:, 1])
    up = lambda p, k: body.field(p, J(k), body.RINGS, body.YOKE, 2, 0.0)
    for q in (stand, c.x):
        q[:] = calm(q, t, waist, lambda p, k='stand' if q is stand else 'sit': up(p, k), 8)
    return c.x.copy(), stand


class Cut:
    """Finds points of the flat pattern on the shirt that is being worn."""

    def __init__(self, rest, t, states, where, flat):
        used = np.where(where)[0]
        self.uv = flat(rest[used])
        self.find = [LinearNDInterpolator(self.uv, np.c_[x[used], drape.normals(x, t)[used]]) for x in states]

    def __call__(self, uv, lift):
        out = []
        for f in self.find:
            r = f(uv)
            bad = np.isnan(r[:, 0])
            if bad.any():
                r[bad] = f(self.uv[cKDTree(self.uv).query(uv[bad])[1]])
            n = r[:, 3:] / np.linalg.norm(r[:, 3:], axis=1)[:, None]
            out.append(r[:, :3] + n * np.asarray(lift)[:, None])
        return out


def strip(cut, u, v, lift, shade=None):
    """A sewn-on strip: u across, v along, lift above the cloth."""
    a, b = np.meshgrid(v, u, indexing='ij')
    pos = cut(np.stack([b.ravel(), a.ravel()], 1), np.tile(lift, len(v)))
    return pos, grid(len(v), len(u)), np.stack([b.ravel(), a.ravel()], 1), None if shade is None else np.tile(shade, len(v))


def shell(p, r):
    """Cloth with a thickness and a rounded edge from a grid of points."""
    m, n = p.shape[:2]
    e = [np.gradient(p, axis=k) for k in (0, 1)]
    nor = np.cross(e[1], e[0])
    nor /= np.linalg.norm(nor, axis=-1, keepdims=True)
    q = np.concatenate([(p + nor * r).reshape(-1, 3), (p - nor * r).reshape(-1, 3)])
    g = grid(m, n, flip=True)
    k = np.arange(m * n).reshape(m, n)
    rim = np.r_[k[0], k[1:, -1], k[-1, -2::-1], k[-2:0:-1, 0]]
    a, b = rim, np.roll(rim, -1)
    # A bead along the edge catches the light.
    out = np.concatenate([p[0], p[1:, -1], p[-1, -2::-1], p[-2:0:-1, 0]])
    inner = np.concatenate([p[1], p[1:, -2], p[-2, -2::-1], p[-2:0:-1, 1]])
    d = out - inner
    bead = out + d / np.maximum(np.linalg.norm(d, axis=1), 1e-9)[:, None] * r
    c, d = 2 * m * n + np.arange(len(rim)), 2 * m * n + np.roll(np.arange(len(rim)), -1)
    mn = m * n
    t = np.concatenate([g, g[:, ::-1] + mn, np.stack([a, c, d], 1), np.stack([a, d, b], 1), np.stack([c, a + mn, b + mn], 1), np.stack([c, b + mn, d], 1)])
    return np.concatenate([q, bead]), t


def collar(x, t, skin):
    ring = max(drape.loops(t), key=lambda r: x[r, 1].mean())
    p = x[ring]
    a = np.arctan2(p[:, 0], p[:, 2] + 0.034) % (2 * np.pi)
    o = np.argsort(a)
    a, p = a[o], p[o]
    f = interp1d(np.r_[a - 2 * np.pi, a, a + 2 * np.pi], np.tile(p, (3, 1)), axis=0)
    N = 121
    th = np.linspace(0, 2 * np.pi, 721)
    base = gaussian_filter1d(f(th)[:-1], 14, axis=0, mode='wrap')
    base = np.concatenate([base, base[:1]])
    long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(base, axis=0), axis=1))]
    gap = 0.0075
    s = np.linspace(gap, long[-1] - gap, N)
    base = interp1d(long, base, axis=0)(s)
    k = np.minimum(s, s[::-1]) / (long[-1] / 2)  # 0 in front, 1 at the back
    out = np.stack([base[:, 0], 0 * k, base[:, 2] + 0.034], 1)
    size = np.linalg.norm(out, axis=1)
    out /= size[:, None]
    near, sn = cKDTree(skin[0]), skin[1]

    def clear(q, gap):
        for _ in range(3):
            d, i = near.query(q, k=5)
            n = sn[i].mean(1)
            e = ((q - skin[0][i].mean(1)) * n).sum(1)
            q = q + n * [1, 0, 1] * np.maximum(0, gap - e)[:, None]
        return q

    tall = 0.021 + 0.013 * low(0.05, 0.75, k)
    rows = []
    for h in np.linspace(-0.12, 1, 7):
        lean = -0.0085 * max(h, 0)
        rows.append(clear(base + [0, 1, 0] * np.asarray(tall * h)[:, None] + out * lean, 0.0042))
    stand = np.stack(rows)
    stand = gaussian_filter1d(stand, 5, axis=1, mode='nearest')
    cloth, cn = cKDTree(x), drape.normals(x, t)

    def lie(q, gap):
        for _ in range(3):
            d, i = cloth.query(q, k=4)
            w = 1 / (d + 1e-4)
            w /= w.sum(1, keepdims=True)
            n = (cn[i] * w[..., None]).sum(1)
            e = ((q - (x[i] * w[..., None]).sum(1)) * n).sum(1)
            q = q + n * np.maximum(0, gap - e)[:, None]
        return q

    length = 0.043 + 0.024 * low(0.34, 0.0, k)
    top = stand[-1]
    leaf = [top + out * 0.0005 + [0, 0.0004, 0], top + out * 0.0026 + [0, 0.0022, 0], top + out * 0.0056 + [0, 0.0012, 0]]
    M = 18
    side = np.sign(base[:, 0])
    # The points spread a little and lie flat on the chest.
    spread = np.stack([side, 0 * k, 0 * k], 1) * (0.34 * low(0.2, 0.0, k))[:, None]
    for i in range(M):
        q = leaf[-1]
        way = np.array([0, -1, 0]) + out * 0.34 * (1 - i / M) + spread
        way /= np.linalg.norm(way, axis=1)[:, None]
        step = length / M
        new = lie(q + way * step[:, None], 0.0036)
        d = new - q
        leaf.append(q + d / np.linalg.norm(d, axis=1)[:, None] * step[:, None])
    leaf = np.stack(leaf)
    for _ in range(6):
        inner = leaf[3:].copy()
        inner[:, 1:-1] = 0.5 * inner[:, 1:-1] + 0.25 * (inner[:, 2:] + inner[:, :-2])
        leaf[3:] = lie(inner.reshape(-1, 3), 0.0034).reshape(inner.shape)
    a, ta = shell(stand, 0.0009)
    b, tb = shell(leaf, 0.0010)
    return np.concatenate([a, b]), np.concatenate([ta[:, ::-1], tb[:, ::-1] + len(a)])


def throat(face):
    """The bust stops just above the top button. Carry the skin on under it."""
    x = np.linspace(-0.066, 0.066, 34)
    y = np.linspace(1.2185, 1.150, 20)
    X, Y = np.meshgrid(x, y)
    P = np.stack([X.ravel(), Y.ravel(), 0 * X.ravel()], 1)
    lo, hi = np.full(len(P), -0.03), np.full(len(P), 0.12)
    for _ in range(30):
        P[:, 2] = (lo + hi) / 2
        out = body.field(P, J('sit'), body.RINGS, body.YOKE, 2, 0.0) > 0
        hi, lo = np.where(out, P[:, 2], hi), np.where(out, lo, P[:, 2])
    near = face[(np.abs(face[:, 0]) < 0.08) & (np.abs(face[:, 1] - 1.2185) < 0.006) & (face[:, 2] > -0.03)]
    k = cKDTree(near[:, :1]).query(x[:, None], k=6)[1]
    proud = near[k, 2].mean(1) - P[:34, 2] - 0.0006
    P[:, 2] += (np.minimum(proud, 0.012) * low(1.186, 1.214, y)[:, None]).ravel()
    return P, grid(20, 34)[:, ::-1]


def button(n=20):
    r = np.array([[0.0001, 0.0009], [0.0034, 0.001], [0.0043, 0.0019], [0.0053, 0.0017], [0.0056, 0.0006], [0.0054, -0.001]])
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    p = np.stack([r[:, :1] * np.cos(a), r[:, :1] * np.sin(a), np.repeat(r[:, 1:], n, 1)], -1).reshape(-1, 3)
    return p, grid(len(r), n, True, True)


# Trousers -------------------------------------------------------------------


def cut_trousers(h=0.0092):
    j = J('stand')

    def f(p):
        d = body.field(p, j, body.RINGS, body.YOKE, 1, 0.0)
        return d - (0.005 + 0.008 * low(0.84, 0.75, p[:, 1]) + 0.004 * low(0.3, -0.1, p[:, 1]))

    v, t = drape.surface(f, (-0.24, -0.24, -0.24), (0.24, 0.90, 0.12), h)
    v = drape.even(v, t, f, 8)
    v, t = drape.cut(v, t, lambda p: p[:, 1] - 0.867)
    v, t = drape.cut(v, t, lambda p: j[5][1] - 0.004 - p[:, 1])
    return pieces(v, t)


def wear_trousers(v, t):
    waist = np.where(v[:, 1] > 0.826)[0]
    c = drape.Cloth(v, t, pin=waist, ease=1.0, bend=6e-8, part=1, gap=0.004)
    c.run(lambda s: (J('stand'), 0.0), 0.6)
    stand = c.x.copy()
    # Take in the front below the belt, or it ends up as a roll in the lap.
    for e, long in ((c.e, c.er), (c.b, c.br)):
        a, b = v[e[:, 0]], v[e[:, 1]]
        m = (a + b) / 2
        tall = np.abs(a - b)[:, 1] / np.linalg.norm(a - b, axis=1)
        lap = low(-0.09, 0.0, m[:, 2]) * low(0.70, 0.74, m[:, 1]) * low(0.850, 0.835, m[:, 1])
        long *= 1 - 0.52 * lap * tall
    c.run(lambda s: (J('stand', 'sit', low(0, 1, s)), 0.0), 1.2, grip=0.2)
    c.run(lambda s: (J('sit'), low(0, 1, s)), 0.6)
    c.run(lambda s: (J('sit'), 1.0), 0.8, damp=5)
    lap = 0.3 + 0.7 * low(0.55, 0.64, v[:, 1]) * low(0.84, 0.80, v[:, 1])
    legs = lambda p, k: body.field(p, J(k), body.RINGS, body.YOKE, 1, 0.0)
    for q in (stand, c.x):
        q[:] = calm(q, t, lap, lambda p, k='stand' if q is stand else 'sit': legs(p, k), 14)
    return c.x.copy(), stand


def around(y, lift, n=96):
    """A level ring on the body."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    way = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    lo, hi = np.full(n, 0.05), np.full(n, 0.3)
    for _ in range(30):
        m = (lo + hi) / 2
        q = np.array([0, y, -0.05]) + way * m[:, None]
        out = body.field(q, J('stand'), body.RINGS, body.YOKE, 1, 0.0) > lift
        hi, lo = np.where(out, m, hi), np.where(out, lo, m)
    return np.array([0, y, -0.05]) + way * lo[:, None]


def belt():
    prof = [(-0.0155, 0.0075), (-0.0165, 0.0095), (-0.0145, 0.0112), (0.0, 0.0117), (0.0145, 0.0112), (0.0165, 0.0095), (0.0155, 0.0075)]
    p = np.concatenate([around(body.BELT + y, r) for y, r in prof])
    return p, grid(len(prof), 96, True)


def tube(path, r, n=8):
    path = np.asarray(path)
    m = len(path)
    d = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    d /= np.linalg.norm(d, axis=1)[:, None]
    z = np.array([0, 0, 1.0])
    a = np.cross(d, z)
    a /= np.linalg.norm(a, axis=1)[:, None]
    b = np.cross(d, a)
    k = np.linspace(0, 2 * np.pi, n, endpoint=False)
    p = path[:, None] + r * (a[:, None] * np.cos(k)[None, :, None] + b[:, None] * np.sin(k)[None, :, None])
    t = grid(m, n, True)
    last = np.stack([np.arange(n) + (m - 1) * n, (np.arange(n) + 1) % n + (m - 1) * n, (np.arange(n) + 1) % n], 1)
    more = np.stack([np.arange(n) + (m - 1) * n, (np.arange(n) + 1) % n, np.arange(n)], 1)
    return p.reshape(-1, 3), np.concatenate([t, last, more])


def buckle():
    z = around(body.BELT, 0.0135)[0, 2]
    w, h, c = 0.024, 0.0195, 0.006
    q = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, 6)):
            q.append([sx * (w - c) + c * np.cos(a), body.BELT + sy * (h - c) + c * np.sin(a), z])
    a, ta = tube(q, 0.0019)
    b, tb = tube(np.array([[-0.004 + 0.0 * i, body.BELT + (0.0008 if i < 4 else -0.0008), z] for i in range(8)]) + np.array([[k, 0, 0] for k in (0, 0.009, 0.018, 0.026, 0.026, 0.018, 0.009, 0)]), 0.0013)
    return np.concatenate([a, b]), np.concatenate([ta, tb + len(a)])


# Shoes: a last with a welted sole, toes a little outwards ---------------------


def shoe(ankle):
    z = np.array([-0.062, -0.058, -0.045, -0.02, 0.01, 0.04, 0.07, 0.10, 0.13, 0.16, 0.185, 0.202, 0.211, 0.2145])
    w = np.array([0.006, 0.020, 0.031, 0.0345, 0.0345, 0.036, 0.040, 0.0445, 0.0475, 0.0455, 0.039, 0.028, 0.016, 0.0004])
    top = np.array([0.045, 0.060, 0.070, 0.074, 0.076, 0.074, 0.068, 0.060, 0.051, 0.045, 0.040, 0.034, 0.026, 0.018])
    out = 0.006 * np.sin(np.clip((z + 0.06) / 0.27, 0, 1) * np.pi)
    zz = np.linspace(0, 1, 46)
    zz = z[0] + (z[-1] - z[0]) * (0.5 - 0.5 * np.cos(np.pi * zz))
    w, top, out = (PchipInterpolator(z, k)(zz) for k in (w, top, out))
    # The toe is round, not a fold.
    w = np.maximum(w, 0.03 * np.sqrt(np.clip((zz[-1] - zz) / 0.018, 0, 1)) * (zz > 0.19))
    w[-1] = 0
    a = np.linspace(-0.06, np.pi + 0.06, 25)
    c, s = np.cos(a), np.sin(a)
    x = np.sign(c) * np.abs(c) ** 0.72
    y = np.sign(s) * np.abs(s) ** 0.78
    up = np.stack([w[:, None] * x + out[:, None], np.maximum(0, y) * top[:, None] + 0.006, np.repeat(zz[:, None], 25, 1)], -1)
    n = len(zz)
    # The outline of the sole, slightly wider than the leather above it.
    ring = np.concatenate([np.stack([w + out, zz], 1), np.stack([-w + out, zz], 1)[::-1]])
    ring = gaussian_filter1d(ring, 1, axis=0, mode='wrap')
    mid = np.array([ring[:, 0].mean(), 0.076])
    r = ring - mid
    big = lambda k: mid + r * (1 + k / np.linalg.norm(r, axis=1))[:, None]
    levels = [(0.0132, -0.001), (0.0138, 0.0032), (0.0115, 0.0042), (0.0, 0.0036), (-0.002, 0.0)]
    sole = np.stack([np.stack([big(k)[:, 0], np.full(2 * n, h), big(k)[:, 1]], 1) for h, k in levels])
    v = np.concatenate([up.reshape(-1, 3), sole.reshape(-1, 3), [[mid[0], -0.002, mid[1]]]])
    t1 = grid(n, 25)
    # Both sides share the points of the tip.
    tip = t1 - (n - 1) * 25
    t1 = np.where(tip > 12, (n - 1) * 25 + 24 - tip, t1)
    t1 = t1[(t1[:, 0] != t1[:, 1]) & (t1[:, 1] != t1[:, 2]) & (t1[:, 2] != t1[:, 0])]
    t2 = grid(len(levels), 2 * n, True) + n * 25
    last = n * 25 + (len(levels) - 1) * 2 * n
    cap = np.stack([np.full(2 * n, len(v) - 1), last + np.arange(2 * n), last + (np.arange(2 * n) + 1) % (2 * n)], 1)
    dark = np.r_[np.zeros(n * 25), np.ones(len(v) - n * 25)]
    turn = 0.13
    R = np.array([[np.cos(turn), 0, np.sin(turn)], [0, 1, 0], [-np.sin(turn), 0, np.cos(turn)]])
    return v @ R.T + [ankle[0], ankle[1] - 0.082, ankle[2]], np.concatenate([t1, t2, cap]), dark


def sock(knee, ankle):
    d = unit(knee - ankle)
    a = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    x = unit(np.cross([0, 0, 1.0], d))
    z = np.cross(x, d)
    p = [ankle + d * h + r * (x * np.cos(a)[:, None] + z * np.sin(a)[:, None]) for h, r in ((-0.03, 0.036), (0.0, 0.034), (0.03, 0.034), (0.07, 0.037), (0.12, 0.042))]
    return np.concatenate(p), grid(5, 28, True, True)


# Arms -----------------------------------------------------------------------


def arm(work):
    """Monty's right arm, turned over and laid on the arm rest."""
    load = lambda k, d, n: np.fromfile(f'{work}/arms.{k}', d).reshape(-1, n)
    v, t = load('pos', 'f4', 3).astype(float), load('idx', 'u4', 3).astype(int)
    jt, w = load('jnt', 'u4', 4), load('wgt', 'f4', 4).astype(float)
    uv, tone = load('uv', 'f4', 2), load('col', 'f4', 4)
    bones = json.load(open(work + '/arms.bones.json'))
    name = [b[0] for b in bones]
    at = {b[0]: np.array(b[1]) for b in bones}
    full = np.zeros((len(v), len(name)))
    np.add.at(full, (np.repeat(np.arange(len(v)), 4), jt.ravel()), w.ravel())
    full /= full.sum(1, keepdims=True)
    right = full[:, [i for i, n in enumerate(name) if n.startswith('R_')]].sum(1) > 0.5
    v, t, used = drape.tidy(v, t[right[t].all(1)])
    full, uv, tone = full[used], uv[used], tone[used]
    k = 0.27 / np.linalg.norm(at['R_lower'] - at['R_upper'])
    s = J('sit')
    m = np.array([-1, 1, 1])
    S, E, W = (s[i] * m for i in range(3))
    a, e, h = at['R_upper'], at['R_lower'], at['R_hand']
    n0, n1 = np.cross(e - a, h - e), np.cross(E - S, W - E)
    up = body.frame(E - S, n1) @ body.frame(e - a, n0).T
    lo = body.frame(W - E, n1) @ body.frame(h - e, n0).T

    def hand(x, y):
        x = unit(x)
        y = unit(y - x * (x @ y))
        return np.stack([x, y, np.cross(x, y)], 1)

    was = hand((at['R_index'] + at['R_little']) / 2 - h, at['R_index'] - at['R_little'])
    now = hand(np.array([0.04, -0.12, 1.0]), np.array([1.0, 0.03, 0.0]))
    palm = now @ was.T
    q = R.from_matrix(palm @ lo.T).as_quat()
    ax = unit(W - E)
    twist = (2 * np.arctan2(q[:3] @ ax, q[3]) + np.pi) % (2 * np.pi) - np.pi
    print('twist of the forearm', np.degrees(twist).round())
    spin = lambda f: R.from_rotvec(ax * twist * f).as_matrix()
    place = {'R_upper': (up, a, S), 'R_lower': (spin(0.12) @ lo, e, E), 'R_twist': (spin(0.62) @ lo, e, E)}
    out = np.zeros_like(v)
    for i, n in enumerate(name):
        if not n.startswith('R_'):
            continue
        if n in place:
            r, o, p = place[n]
            q = (v - o) @ r.T * k + p
        else:
            q = (v - h) @ palm.T * k + W
        out += q * full[:, i : i + 1]
    # Continue the upper arm into the sleeve.
    ring = max(drape.loops(t), key=lambda r: len(r))
    p = out[ring]
    d = unit(S - E)
    c = p.mean(0)
    # The sleeve hides the rest. Less arm in it, less to come out of it.
    tall = max(0.02, np.linalg.norm(S - c) - 0.115)
    rows = [p]
    for f in np.linspace(0, 1, 7)[1:]:
        g = c + d * ((p - c) @ d)[:, None]
        flat = p - g
        r = np.linalg.norm(flat, axis=1)[:, None]
        rows.append(g * (1 - f) + (c + d * 0.02) * f + flat / r * (r * (1 - f) + 0.036 * f) + d * tall * f)
    n = len(ring)
    more = np.concatenate(rows[1:])
    ids = np.concatenate([ring, len(out) + np.arange(len(more))])
    t = np.concatenate([t, ids[grid(7, n, True, True)]])
    whole = np.concatenate([out, more])
    e, _ = drape.edges(t)
    soft = low(0.035, 0.012, np.abs((whole - c) @ d) * 0.8) * low(0.09, 0.06, np.linalg.norm(whole - c, axis=1))
    for _ in range(14):
        whole = whole + (soft * 0.6)[:, None] * (drape.mean(whole, e) - whole)
        whole = whole - (soft * 0.45)[:, None] * (drape.mean(whole, e) - whole)
    out, more = whole[: len(out)], whole[len(out) :]
    weight = np.r_[full[:, name.index('R_upper')], np.ones(len(more))]
    return (np.concatenate([out, more]), t, 1 - weight, np.concatenate([uv, np.tile(uv[ring], (6, 1)) + np.repeat(np.linspace(0, 0.1, 7)[1:], n)[:, None] * [0, 1]]),
            np.concatenate([tone, np.tile(tone[ring], (6, 1))]))


# Bones ------------------------------------------------------------------------

BONES = ['root', 'upperR', 'lowerR', 'upperL', 'lowerL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL']
PARENT = [-1, 0, 1, 0, 3, 0, 5, 6, 0, 8, 9]


def rig():
    s = J('sit')
    m = np.array([-1, 1, 1])
    head = np.array([[0, 0.74, -0.05], s[0] * m, s[1] * m, s[0], s[1], s[3] * m, s[4] * m, s[5] * m, s[3], s[4], s[5]])
    flip = np.diag([-1.0, 1, 1])
    up, lo, th, sh = body.turns('sit', 'stand')
    turn = [np.eye(3)] + [flip @ r @ flip for r in (up, lo)] + [up, lo] + [flip @ r @ flip for r in (th, sh, np.eye(3))] + [th, sh, np.eye(3)]
    pos = [None] * 11
    for i, p in enumerate(PARENT):
        pos[i] = head[i] if p < 0 else pos[p] + turn[p] @ (head[i] - head[p])
    return head, turn, np.array(pos)


def rise(v, w):
    """Stand up with the bones."""
    head, turn, pos = rig()
    a = np.einsum('vb,bij->vij', w, np.array(turn))
    return np.einsum('vij,vj->vi', a, v) + w @ np.array([pos[i] - turn[i] @ head[i] for i in range(11)])


def morph(sit, stand, w):
    """What to add to the seated cloth so that the bones carry it to `stand`."""
    head, turn, pos = rig()
    a = np.einsum('vb,bij->vij', w, np.array(turn))
    b = w @ np.array([pos[i] - turn[i] @ head[i] for i in range(11)])
    return np.einsum('vij,vj->vi', np.linalg.inv(a), stand - b) - sit


def soften(w, t, rounds):
    e, _ = drape.edges(t)
    for _ in range(rounds):
        w = 0.5 * w + 0.5 * drape.mean(w, e)
    return w / w.sum(1, keepdims=True)


def one(n, name):
    w = np.zeros((n, 11))
    w[:, BONES.index(name)] = 1
    return w


# Sew it all together --------------------------------------------------------------


def main(work):
    t0 = time.time()
    say = lambda *a: print(*a, round(time.time() - t0, 1), flush=True)
    face = np.fromfile(work + '/face.pos', 'f4').reshape(-1, 3).astype(float)
    ft = np.fromfile(work + '/face.idx', 'u4').reshape(-1, 3).astype(int)
    skin = face, drape.normals(face, ft)
    parts = {k: [] for k in ('shirt', 'trousers', 'trim', 'leather', 'metal', 'skin')}

    def add(kind, sit, t, w, stand=None, uv=None, shade=None, extra=None, least=0.0):
        sit, t, used = drape.tidy(sit, t)
        w, stand, uv, shade, extra = (None if q is None else q[used] for q in (w, stand, uv, shade, extra))
        n = len(sit)
        parts[kind].append(dict(sit=sit, t=t, w=w, delta=np.zeros((n, 3)) if stand is None else morph(sit, stand, w), uv=np.zeros((n, 2)) if uv is None else uv, shade=np.ones(n) if shade is None else shade, extra=extra, least=least))

    rest, t = cut_shirt()
    sit, stand = wear_shirt(rest, t)
    say('shirt', len(rest))
    j = J('cut')
    down = unit(j[1] - j[0])
    rel = half(rest) - j[0]
    out = rel @ down
    # The armpit divides the sleeve from the trunk.
    far = np.linalg.norm(rel - np.maximum(out, 0)[:, None] * down, axis=1)
    pit = np.maximum(0.074, 0.03 + 0.62 * out)
    k = low(-0.035, 0.07, out) * low(pit + 0.03, pit, far)
    band = (out > 0.12) & (far < pit + 0.01)
    w = np.zeros((len(rest), 11))
    w[:, 1], w[:, 3] = k * (rest[:, 0] < 0), k * (rest[:, 0] > 0)
    w[:, 0] = 1 - k
    w = soften(w, t, 12)
    ang = np.arctan2(rest[:, 0], rest[:, 2] + 0.045)
    uv = np.stack([ang * 0.16, rest[:, 1]], 1)
    sleeve = (out > 0.03) & (far < pit + 0.01)
    side = np.cross(down, [0, 0, 1.0])
    uv[sleeve] = np.stack([np.arctan2(rel @ side, rel[:, 2]) * 0.06, out], 1)[sleeve]
    # The hem covers the raw edge of the sleeve.
    open_ = t[~((out > 0.168) & band)[t].any(1)]
    add('shirt', sit, open_, w, stand, uv, least=0.12)
    states = [sit, stand]
    front = Cut(rest, t, states, (rest[:, 2] > -0.02) & (np.abs(rest[:, 0]) < 0.15), lambda p: p[:, :2])

    # Placket, pocket and buttons.
    top = rest[(np.abs(rest[:, 0]) < 0.01) & (rest[:, 2] > 0), 1].max()
    ys = np.arange(HEM + 0.01, top - 0.001, 0.005)
    u = np.array([-0.0168, -0.0163, -0.0152, -0.0128, -0.012, -0.006, 0, 0.006, 0.012, 0.0128, 0.0152, 0.0163, 0.0168])
    lift = np.array([0.0, 0.0012, 0.0019, 0.0018, 0.0019, 0.002, 0.002, 0.002, 0.0019, 0.0018, 0.0019, 0.0012, 0.0])
    dark = np.array([0.8, 0.9, 1, 0.88, 1, 1, 1, 1, 1, 0.88, 1, 0.9, 0.8])
    (a, b), g, q, d = strip(front, u, ys, lift, dark)
    add('shirt', a, g, one(len(a), 'root'), b, q, d, least=0.5)
    say('placket')
    xs = np.r_[0.046, 0.0466, 0.0485, np.linspace(0.052, 0.128, 14), 0.1315, 0.1334, 0.134]
    ys = np.r_[1.0, 1.0006, 1.0025, np.linspace(1.006, 1.092, 16), 1.0965, 1.0985, 1.0992]
    edge = lambda x: np.minimum(1, np.minimum(x - x[0], x[-1] - x) / 0.0024)
    X, Y = np.meshgrid(xs, ys)
    up = 0.0013 * np.minimum(edge(xs)[None], edge(ys)[:, None]) + 0.0006 * (Y > 1.077)
    # The lower corners are cut off.
    Y2 = Y + np.maximum(0, 0.016 - (Y - 1.0)) * (np.abs(X - 0.09) / 0.044) ** 6 * 0.8
    pos = front(np.stack([X.ravel(), Y2.ravel()], 1), up.ravel())
    d = 0.8 + 0.2 * np.minimum(edge(xs)[None], edge(ys)[:, None]) - 0.12 * (np.abs(Y - 1.077) < 0.002)
    add('shirt', pos[0], grid(len(ys), len(xs), flip=True)[:, ::-1], one(X.size, 'root'), pos[1], np.stack([X.ravel(), Y2.ravel()], 1), d.ravel(), least=0.5)
    p, g = button()
    for y in np.arange(top - 0.052, WAIST + 0.03, -0.077):
        at = [front(np.array([[0.0, y]]), [0.0024])[i][0] for i in (0, 1)]
        near = [front(np.array([[0.0, y]]), [0.0124])[i][0] for i in (0, 1)]
        both = []
        for o, z in zip(at, near):
            z = unit(z - o)
            x = unit(np.cross([0, 1.0, 0], z))
            both.append(p @ np.stack([x, np.cross(z, x), z]) + o)
        add('trim', both[0], g, one(len(p), 'root'), both[1])
    # Turned-up hems.
    for s, up_bone in ((-1, 'upperR'), (1, 'upperL')):
        pick = (rest[:, 0] * s > 0) & band

        def flat(p):
            r = half(p) - j[0]
            return np.stack([np.arctan2(r @ side, r[:, 2]) * 0.06, r @ down], 1)

        ids = np.where(pick)[0]
        uvs = flat(rest[ids])
        turn = 2 * np.pi * 0.06
        wide = np.concatenate([uvs - [turn, 0], uvs, uvs + [turn, 0]])
        c = Cut.__new__(Cut)
        c.uv = wide
        c.find = [LinearNDInterpolator(wide, np.tile(np.c_[x[ids], drape.normals(x, t)[ids]], (3, 1))) for x in states]
        ph = np.linspace(-turn / 2, turn / 2, 65)
        rows = [(0.1520, -0.0022, 0.85), (0.1526, 0.0012, 0.9), (0.1545, 0.0021, 1), (0.1565, 0.0019, 0.9), (0.1585, 0.0021, 1), (0.1675, 0.0022, 1), (0.1758, 0.0020, 1), (0.1772, 0.0008, 1), (0.1772, -0.0012, 0.8), (0.1660, -0.0020, 0.6)]
        A = np.array([[f, y] for y, _, _ in rows for f in ph])
        pos = c(A, np.repeat([r[1] for r in rows], len(ph)))
        g = grid(len(rows), len(ph))
        n = drape.normals(pos[0], g)
        r = drape.nearest(sit, t, pos[0])[1]
        if (n * r).sum() < 0:
            g = g[:, ::-1]
        ww = w[ids][cKDTree(uvs).query(A)[1]]
        add('shirt', pos[0], g, ww, pos[1], A, np.repeat([r[2] for r in rows], len(ph)), least=0.4)
    c, g = collar(sit, t, skin)
    add('shirt', c, g, one(len(c), 'root'), None, np.stack([np.arctan2(c[:, 0], c[:, 2] + 0.03) * 0.08, c[:, 1]], 1), least=0.4)
    say('collar')

    rest, t = cut_trousers()
    sit, stand = wear_trousers(rest, t)
    j = J('stand')
    s = np.sign(rest[:, 0])
    a = low(0.82, 0.64, rest[:, 1] + 0.25 * np.abs(rest[:, 0]) - 0.02)
    b = low(j[4][1] + 0.06, j[4][1] - 0.06, rest[:, 1])
    w = np.zeros((len(rest), 11))
    w[:, 0] = 1 - a
    for i, sg in ((5, -1), (8, 1)):
        share = s == sg
        w[:, i], w[:, i + 1] = a * (1 - b) * share, a * b * share
    w[s == 0, 0] += a[s == 0]
    w = soften(w, t, 10)
    uv = np.stack([np.arctan2(np.abs(rest[:, 0]) - 0.09, rest[:, 2] + 0.05) * 0.07, rest[:, 1]], 1)
    add('trousers', sit, t, w, stand, uv)
    say('trousers', len(rest))
    p, g = belt()
    add('leather', p, g, one(len(p), 'root'))
    p, g = buckle()
    add('metal', p, g, one(len(p), 'root'))
    j = J('sit')
    p, g, dark = shoe(j[5])
    q, h = sock(j[4], j[5])
    for m, side_ in ((1, 'L'), (-1, 'R')):
        f = [m, 1, 1]
        add('leather', p * f, g[:, ::m], one(len(p), 'foot' + side_), shade=np.where(dark, 0.35, 1.0))
        add('trousers', q * f, h[:, ::m], one(len(q), 'shin' + side_), shade=np.full(len(q), 0.4))
    p, g, low_, uv, tone = arm(work)
    for m, a, b in ((1, 1, 2), (-1, 3, 4)):
        w = np.zeros((len(p), 11))
        w[:, a], w[:, b] = 1 - low_, low_
        add('skin', p * [m, 1, 1], g[:, ::m], w, uv=uv, extra=tone)
    q, g = throat(face)
    n = drape.normals(q, g)
    if n[:, 2].mean() < 0:
        g = g[:, ::-1]
    add('skin', q, g, one(len(q), 'root'), uv=q[:, :2] * 4, extra=np.tile(np.median(tone, 0), (len(q), 1)))
    say('arms')

    # Contact shadows, seated and standing.
    whole, up, tri, n = [], [], [], 0
    seen = {}
    for kind, items in parts.items():
        m, v, t = 0, [], []
        for i in items:
            v.append(i['sit'])
            t.append(i['t'] + m)
            m += len(i['sit'])
        v, t = np.concatenate(v), np.concatenate(t)
        whole.append(v)
        up.append(rise(v + np.concatenate([i['delta'] for i in items]), np.concatenate([i['w'] for i in items])))
        seen[kind] = v, t, up[-1]
        tri.append(t + n)
        n += len(v)
    hidden = under(face, ft, seen['shirt'])
    whole.append(face)
    up.append(face)
    tri.append(ft[~hidden[ft].all(1)] + n)
    whole, up, tri = np.concatenate(whole), np.concatenate(up), np.concatenate(tri)
    head, turn, pos = rig()
    book = dict(bones=BONES, parent=PARENT, head=head.round(5).tolist(), stand=[quat(r) for r in local(turn)], parts={})
    blob = []

    def put(a):
        a = np.ascontiguousarray(a)
        at = sum(len(b) for b in blob)
        blob.append(a.tobytes())
        blob.append(b'\0' * (-a.nbytes % 4))
        return [at, a.size]

    LOW, SPAN = np.array([-0.6, -0.05, -0.4]), 1.4
    planes = lambda q: np.concatenate([np.diff(q[:, k].astype(np.int32), prepend=0).astype(np.uint16).view(np.uint8).reshape(-1, 2).T.ravel() for k in range(q.shape[1])])
    for kind, items in parts.items():
        v, t, v2 = seen[kind]
        nor = drape.normals(v, t)
        ao = light.bake(v, nor, whole, tri)
        shade = np.concatenate([i['shade'] for i in items])
        ao2 = light.bake(v2, drape.normals(v2, t), up, tri)
        # Narrow gaps between sewn layers would turn into black dots from afar.
        least = np.concatenate([np.full(len(i['sit']), i['least']) for i in items])
        ao, ao2 = (np.clip((least + (1 - least) * a) * shade, 0, 1) for a in (ao, ao2))
        # Neighbours in memory should be neighbours in space: it packs better.
        v, t, order = reorder(v, t)
        w = np.concatenate([i['w'] for i in items])[order]
        top = np.argsort(-w, axis=1)[:, :3]
        ww = np.take_along_axis(w, top, 1)
        ww = np.round(ww / ww.sum(1, keepdims=True) * 255).astype(int)
        ww[:, 0] += 255 - ww.sum(1)
        delta = np.concatenate([i['delta'] for i in items])[order]
        rec = dict(count=len(v), low=LOW.tolist(), span=SPAN)
        rec['position'] = put(planes(np.round((v - LOW) / SPAN * 65535).clip(0, 65535).astype(np.uint16)))
        if np.abs(delta).max() > 1e-5:
            size = float(np.abs(delta).max())
            rec['reach'] = size
            rec['openStanding'] = put(np.diff(np.round(ao2[order] * 255).astype(np.uint8), prepend=np.uint8(0)))
            rec['stand'] = put(planes(np.round(delta / size * 32767).astype(np.int16)))
        rec['uv'] = put(planes(np.round(np.concatenate([i['uv'] for i in items])[order] * 20000).astype(np.int16)))
        rec['open'] = put(np.diff(np.round(ao[order] * 255).astype(np.uint8), prepend=np.uint8(0)))
        if items[0]['extra'] is not None:
            rec['tone'] = put(np.round(np.concatenate([i['extra'] for i in items])[order][:, :3] * 255).astype(np.uint8).T)
        rec['joint'] = put(top.astype(np.uint8).T)
        rec['weight'] = put(ww.astype(np.uint8).T)
        d = np.diff(t.ravel().astype(np.int64), prepend=0)
        z = ((d << 1) ^ (d >> 63)).astype(np.uint32)
        rec['index'] = put(z.view(np.uint8).reshape(-1, 4).T[:3])
        rec['triangles'] = len(t)
        book['parts'][kind] = rec
        say(kind, len(v), len(t), 'reach', rec.get('reach'))
    # The skin of the neck, without the shadow of the cape.
    low_ = face[:, 1] < 1.37
    ao = np.fromfile(work + '/face.col', 'f4').reshape(-1, 3)[:, 0].astype(float)
    new = light.bake(face[low_], skin[1][low_], whole, tri)
    k = low(1.365, 1.335, face[low_, 1])
    ao[low_] = ao[low_] * (1 - k) + new * k
    # Pure black between the lips and lids breaks up into dots from afar.
    ao = 0.3 + 0.7 * ao
    value = np.round(1 + ao * 254).astype(np.uint8)
    value[hidden] = 0
    book['neck'] = put(value)
    text = json.dumps(book, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    raw = np.uint32(len(text)).tobytes() + text + b''.join(blob)
    to = Path(__file__).parent.parent / 'public/salon/cast/customer-body.bin'
    to.write_bytes(gzip.compress(raw, 9, mtime=0))
    say('written', to.stat().st_size, 'from', len(raw))


def under(face, ft, shirt):
    """Skin that nobody can see below the collar."""
    e = np.hypot(face[:, 0] / 0.083, (face[:, 2] + 0.034) / 0.0645)
    throat = (face[:, 2] > -0.02) & (np.abs(face[:, 0]) < 0.075)
    return (face[:, 1] < np.where(throat, 1.208, 1.262)) & (e > 1)


def local(turn):
    return [turn[i] if p < 0 else turn[p].T @ turn[i] for i, p in enumerate(PARENT)]


def quat(r):
    return R.from_matrix(r).as_quat().round(6).tolist()


def reorder(v, t):
    """Triangles in strips along the cloth, points in the order of use."""
    a, b = np.r_[t[:, 0], t[:, 1], t[:, 2]], np.r_[t[:, 1], t[:, 2], t[:, 0]]
    m = coo_matrix((np.ones(len(a)), (a, b)), shape=(len(v),) * 2).tocsr()
    o = reverse_cuthill_mckee(m + m.T, symmetric_mode=True)
    at = np.empty(len(v), int)
    at[o] = np.arange(len(v))
    t = at[t]
    r = np.argmin(t, axis=1)
    t = np.stack([t[np.arange(len(t)), (r + k) % 3] for k in range(3)], 1)
    t = t[np.lexsort((t[:, 1], t[:, 0]))]
    return v[o], t, o


if __name__ == '__main__':
    main(sys.argv[1])
