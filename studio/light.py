"""How open every point is to the room, by casting rays at the triangles."""
import numpy as np
from numba import njit, prange


def tree(v, t, leaf=4):
    tri = v[t]
    lo, hi, mid = tri.min(1), tri.max(1), tri.mean(1)
    order = np.arange(len(t))
    boxes, kids = [], []

    def build(a, b):
        me = len(boxes)
        ids = order[a:b]
        boxes.append(np.r_[lo[ids].min(0), hi[ids].max(0)])
        kids.append([a, b, -1])
        if b - a > leaf:
            k = np.argmax(np.ptp(mid[ids], axis=0))
            m = (b - a) // 2
            order[a:b] = ids[np.argpartition(mid[ids, k], m)]
            left = build(a, a + m)
            right = build(a + m, b)
            kids[me] = [left, right, 0]
        return me

    build(0, len(t))
    return np.array(boxes), np.array(kids), tri[order]


@njit(cache=True, fastmath=True)
def blocked(o, d, far, boxes, kids, tri):
    stack = np.empty(64, np.int64)
    n = 1
    stack[0] = 0
    inv = 1 / (d + 1e-12)
    while n:
        n -= 1
        k = stack[n]
        a, b = 0.0, far
        for i in range(3):
            p, q = (boxes[k, i] - o[i]) * inv[i], (boxes[k, i + 3] - o[i]) * inv[i]
            a, b = max(a, min(p, q)), min(b, max(p, q))
        if a > b:
            continue
        if kids[k, 2] == 0:
            stack[n], stack[n + 1] = kids[k, 0], kids[k, 1]
            n += 2
            continue
        for i in range(kids[k, 0], kids[k, 1]):
            e, f = tri[i, 1] - tri[i, 0], tri[i, 2] - tri[i, 0]
            h = np.array([d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]])
            det = (e * h).sum()
            if abs(det) < 1e-14:
                continue
            s = o - tri[i, 0]
            u = (s * h).sum() / det
            if u < 0 or u > 1:
                continue
            q = np.array([s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]])
            w = (d * q).sum() / det
            if w < 0 or u + w > 1:
                continue
            r = (f * q).sum() / det
            if 1e-5 < r < far:
                return r
    return -1.0


@njit(cache=True, parallel=True, fastmath=True)
def openness(p, n, far, lift, rays, boxes, kids, tri):
    out = np.empty(len(p))
    m = len(rays)
    for i in prange(len(p)):
        a = np.array([0.0, 1.0, 0.0]) if abs(n[i, 1]) < 0.9 else np.array([1.0, 0.0, 0.0])
        x = np.array([a[1] * n[i, 2] - a[2] * n[i, 1], a[2] * n[i, 0] - a[0] * n[i, 2], a[0] * n[i, 1] - a[1] * n[i, 0]])
        x /= np.sqrt((x * x).sum())
        y = np.array([n[i, 1] * x[2] - n[i, 2] * x[1], n[i, 2] * x[0] - n[i, 0] * x[2], n[i, 0] * x[1] - n[i, 1] * x[0]])
        o = p[i] + n[i] * lift
        s = 0.0
        for k in range(m):
            d = x * rays[k, 0] + y * rays[k, 1] + n[i] * rays[k, 2]
            r = blocked(o, d, far, boxes, kids, tri)
            s += 1.0 if r < 0 else 0.5 * (r / far)
        out[i] = s / m
    return out


def cosine(m, seed=3):
    g = np.random.default_rng(seed)
    k = (np.arange(m) + 0.5) / m
    a = 2 * np.pi * (np.arange(m) * 0.61803398875 + g.random())
    r = np.sqrt(k)
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - k)], 1)


def bake(p, n, v, t, far=0.16, lift=0.0015, rays=96):
    return openness(p, n, far, lift, cosine(rays), *tree(v, t))
