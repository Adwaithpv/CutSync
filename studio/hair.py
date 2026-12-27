"""Grow the hair strand by strand from the scalp.

A strand leaves its root, follows a combing direction over the skull and
rises to its own layer of the hairstyle. Neighbours gather into locks that
wave together. Twelve points per strand are stored, the browser adds the
ribbons, the finer strands and the lighting.
"""
import sys
from pathlib import Path

import bpy  # noqa: F401  (provides mathutils)
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

POINTS = 12


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def norm(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


class Skull:
    def __init__(self, head, eyes):
        self.c = np.array([0, eyes[:, 1].mean() + 0.028, eyes[:, 2].mean() - 0.085])
        self.eye = eyes[:, 1].mean()
        tree = BVHTree.FromPolygons([Vector(p) for p in head['pos']], head['tri'].tolist())
        self.w, self.h = 256, 128
        lat = np.linspace(-np.pi / 2, np.pi / 2, self.h)
        lon = np.linspace(-np.pi, np.pi, self.w, endpoint=False)
        r = np.zeros((self.h, self.w))
        for i, a in enumerate(lat):
            for j, b in enumerate(lon):
                d = Vector((np.cos(a) * np.sin(b), np.sin(a), np.cos(a) * np.cos(b)))
                hit = tree.ray_cast(Vector(self.c), d)
                r[i, j] = hit[3] if hit[0] else 0.09
        self.r = gaussian_filter(r, 1.6, mode=('nearest', 'wrap'))

    def radius(self, d):
        lat = np.arcsin(np.clip(d[..., 1], -1, 1))
        lon = np.arctan2(d[..., 0], d[..., 2])
        i = (lat / np.pi + 0.5) * (self.h - 1)
        j = (lon / (2 * np.pi) + 0.5) * self.w
        return map_coordinates(self.r, [i, j % self.w], order=1, mode='grid-wrap')


STYLE = {
    # Heights are metres above the eyes, by angle round the head from the nose.
    'monty': dict(
        line=[(0, 0.071), (22, 0.075), (36, 0.071), (46, 0.052), (55, 0.022), (62, -0.004), (68, -0.03), (80, -0.034), (86, 0.0),
              (92, 0.022), (108, 0.018), (118, -0.02), (132, -0.062), (180, -0.078)],
        count=7000, locks=520, length=(0.062, 0.1), gather=0.72, wave=0.0026, turns=(0.7, 1.5), loose=0.0, tone=(0.035, 0.026, 0.022)),
    'customer': dict(
        line=[(0, 0.066), (25, 0.067), (38, 0.06), (48, 0.044), (56, 0.018), (63, -0.004), (70, -0.034), (80, -0.036), (86, 0.0),
              (92, 0.02), (108, 0.016), (118, -0.02), (132, -0.06), (180, -0.075)],
        count=7000, locks=420, length=(0.055, 0.1), gather=0.8, wave=0.009, turns=(1.0, 2.1), loose=0.35, tone=(0.032, 0.022, 0.018)),
}


def angle(d):
    return np.degrees(np.abs(np.arctan2(d[:, 0], d[:, 2])))


def flow(name, d, rng_dir):
    """Combing direction on the unit sphere, before it is made tangent."""
    front = step(0.05, 0.75, d[:, 2])
    top = step(0.35, 0.8, d[:, 1])
    side = np.sign(d[:, 0] + 0.12) * step(0.02, 0.25, np.abs(d[:, 0] + 0.12))
    if name == 'monty':
        f = np.stack([side * 0.45 * top, 0.55 * front - 0.42 * (1 - top) * (1 - front) + 0.1, -np.ones(len(d))], 1)
        return norm(f) + rng_dir * 0.16
    # A mop of curls: pushed up off the brow and over to one side, then
    # outwards and down behind the ears.
    brow = step(0.35, 0.8, d[:, 2]) * step(0.15, 0.4, d[:, 1])
    f = np.stack([0.55 * top + 0.3 * side * (1 - top) + 0.35 * brow, 1.1 * brow - 0.6 * (1 - top) * (1 - brow), -0.25 * brow - 0.1 * top - 0.55 * (1 - front) * (1 - top)], 1)
    return norm(f) + rng_dir * 0.48


def thickness(name, d):
    top, front = step(0.1, 0.8, d[:, 1]), step(0.1, 0.7, d[:, 2])
    low = step(-0.75, 0.05, d[:, 1])
    side = np.abs(d[:, 0])
    if name == 'monty':
        t = 0.02 + 0.012 * top + 0.019 * front * step(0.35, 0.65, d[:, 1]) + 0.012 * side * step(-0.1, 0.4, d[:, 1])
    else:
        t = 0.024 + 0.012 * top + 0.008 * front * top + 0.011 * side * step(-0.2, 0.3, d[:, 1])
    burn = step(-0.05, 0.22, d[:, 1]) + step(-0.1, -0.45, d[:, 2])  # sideburns stay short
    return t * (0.22 + 0.78 * low) * np.clip(0.16 + burn, 0, 1)


def coiffure(name, skull, seed=7):
    s = STYLE[name]
    rng = np.random.default_rng(seed)
    d = norm(rng.standard_normal((90000, 3)))
    a = angle(d)
    p = skull.c + d * skull.radius(d)[:, None]
    line = np.interp(a, *np.array(s['line']).T)
    wob = 0.0022 * np.sin(a * 0.9 + 2 * np.sign(d[:, 0])) + rng.normal(0, 0.0013, len(d))
    d = d[p[:, 1] - skull.eye > line + wob]
    # Even out the spacing, then keep the number of strands asked for.
    near = cKDTree(d).query(d, 6)[0][:, -1]
    order = np.argsort(rng.random(len(d)) / np.maximum(near, 1e-4))[: s['count']]
    d = d[order]
    lock = norm(d[rng.choice(len(d), s['locks'], replace=False)] + rng.normal(0, 0.01, (s['locks'], 3)))
    member = cKDTree(lock).query(d)[1]
    jitter = norm(rng.standard_normal((len(lock), 3)))
    ln = rng.uniform(*s['length'], len(lock))
    short = np.interp(angle(lock), [58, 68, 84, 120, 180], [1, 0.34, 0.4, 0.62, 0.6]) * (1 - step(0.25, 0.55, lock[:, 1])) + step(0.25, 0.55, lock[:, 1])
    ln = ln * short
    layer = rng.uniform(0.45, 1.05, len(lock))
    turns, phase = rng.uniform(*s['turns'], len(lock)), rng.uniform(0, 6.28, len(lock))
    ln_s = ln[member] * rng.uniform(0.75, 1.12, len(d))
    layer_s = np.clip(layer[member] * rng.uniform(0.55, 1.08, len(d)), 0.12, 1.1)

    def trace(d, ln, layer, jit):
        out, cur = [], d.copy()
        rad = skull.radius(cur)
        for k in range(POINTS):
            t = k / (POINTS - 1)
            rad = skull.radius(cur)
            up = step(0, 0.42, t) ** 0.8 * (1 - 0.18 * step(0.7, 1, t))
            lift = 0.0008 + thickness(name, cur) * layer * up
            out.append(skull.c + cur * (rad + lift)[:, None])
            f = flow(name, cur, jit)
            f = norm(f - cur * (f * cur).sum(1, keepdims=True))
            # The root stands up first, the rest lies down along the flow.
            go = ln / (POINTS - 1) * (0.35 + 0.95 * step(0, 0.4, t))
            cur = norm(cur + f * (go / rad)[:, None])
        return np.stack(out, 1)

    own = trace(d, ln_s, layer_s, jitter[member] + rng.normal(0, 0.12, (len(d), 3)))
    heart = trace(lock, ln, layer * 0.92, jitter)[member]
    t = np.linspace(0, 1, POINTS)[None, :, None]
    c = s['gather'] * step(0.22, 0.9, t)
    spread = rng.normal(0, 1, (len(d), 1, 3)) * 0.0016
    pts = own * (1 - c) + (heart + spread) * c
    out = norm(pts - skull.c)
    tan = norm(np.gradient(pts, axis=1))
    across = norm(np.cross(out, tan))
    w = 2 * np.pi * turns[member][:, None, None] * t + phase[member][:, None, None] + rng.normal(0, 0.25, (len(d), 1, 1))
    amp = s['wave'] * step(0.12, 0.8, t) * rng.uniform(0.7, 1.25, (len(lock), 1, 1))[member] * np.clip(ln[member] / 0.07, 0.25, 1)[:, None, None]
    pts = pts + across * amp * np.cos(w) + out * amp * 0.75 * np.sin(w)
    # Trim whatever would hang over the ears or the forehead, apart from a
    # few locks that are allowed to escape.
    edge = np.interp(angle(pts.reshape(-1, 3) - skull.c), *np.array(s['line']).T).reshape(pts.shape[:2]) - 0.009
    loose = rng.random(len(lock)) < s['loose']
    edge -= np.where(loose[member] & (np.abs(lock[member, 0] + 0.16) < 0.3) & (lock[member, 2] > 0.4), 0.03, 0)[:, None]
    under = pts[..., 1] - skull.eye < edge
    under[:, :3] = False
    keep = np.where(under.any(1), under.argmax(1), POINTS - 1).astype(float)
    at = np.minimum(keep, POINTS - 1)[:, None] * t[0, :, 0]
    i = np.minimum(at.astype(int), POINTS - 2)
    f = (at - i)[..., None]
    k = np.arange(len(pts))[:, None]
    pts = pts[k, i] * (1 - f) + pts[k, i + 1] * f
    # Never through the scalp.
    rel = pts - skull.c
    r = np.linalg.norm(rel, axis=-1)
    floor = skull.radius((rel / r[..., None]).reshape(-1, 3)).reshape(r.shape) + 0.0012 * step(0, 0.1, t[..., 0])
    pts = skull.c + rel * np.maximum(1, floor / r)[..., None]
    rel = np.linalg.norm(pts - skull.c, axis=-1) - floor
    full = np.maximum(thickness(name, norm(pts - skull.c).reshape(-1, 3)).reshape(r.shape), 0.006)
    shade = np.clip(0.2 + 0.85 * rel / full, 0.16, 1)
    tone = rng.uniform(0.7, 1.35, len(d)) * rng.uniform(0.8, 1.25, len(lock))[member]
    a, b, c = down(skull, s, rng)
    return np.concatenate([pts, a]), np.concatenate([shade, b]), np.concatenate([tone, c])


def down(skull, s, rng, count=1500):
    """Short fine hairs that soften the edge of the hairline."""
    d = norm(rng.standard_normal((160000, 3)))
    p = skull.c + d * skull.radius(d)[:, None]
    above = p[:, 1] - skull.eye - np.interp(angle(d), *np.array(s['line']).T)
    d = d[(above > -0.004) & (above < 0.011) & (rng.random(len(d)) < step(-0.005, 0.004, above)) & (d[:, 2] > -0.5)][:count]
    flow_ = norm(np.array([0, 1, -0.35]) + d * [1.5, 0, 0] + rng.normal(0, 0.28, d.shape))
    flow_ = np.where(d[:, 1:2] < 0.25, flow_ * [1, -0.4, 1] + [0, 0, -0.9], flow_)
    flow_ = norm(flow_ - d * (flow_ * d).sum(1, keepdims=True))
    t = np.linspace(0, 1, POINTS)[None, :, None]
    ln = rng.uniform(0.008, 0.02, (len(d), 1, 1))
    ray = norm(d[:, None] + flow_[:, None] * ln * t / 0.09)
    pts = skull.c + ray * (skull.radius(ray.reshape(-1, 3)).reshape(len(d), POINTS) + 0.0004 + (0.16 * ln * t**1.3)[..., 0])[..., None]
    return pts, np.tile(0.35 + 0.3 * t[0, :, 0], (len(d), 1)), rng.uniform(0.8, 1.4, len(d))


def spline(ctrl, t):
    """Catmull-Rom through rows of ctrl."""
    ctrl = np.asarray(ctrl, float)
    x = np.clip(t, 0, 1) * (len(ctrl) - 1)
    i = np.minimum(x.astype(int), len(ctrl) - 2)
    f = (x - i)[:, None]
    g = lambda k: ctrl[np.clip(i + k, 0, len(ctrl) - 1)]
    a, b, c, d = g(-1), g(0), g(1), g(2)
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - 3 * c + d - a) * f**3)


def facial(name, fit, rng):
    """Whiskers, brows and lashes are laid out on the portrait and lifted off it."""
    ok = ~np.isnan(fit['goal'][:, 0])
    ok &= np.abs(fit['goal'][:, 2]) < 0.4
    onto = RBFInterpolator(fit['photo'][:468][ok][:, :2], fit['goal'][ok], smoothing=1e-3)
    ph = fit['photo'][:, :2]
    lines = []

    def lay(px, lift):
        n, k, _ = px.shape
        q = onto(px.reshape(-1, 2)).reshape(n, k, 3)
        q[..., 2] += lift
        q[..., 1] += 0.15 * lift
        lines.append(q)

    t = np.linspace(0, 1, POINTS)
    if name == 'monty':
        for side, path in ((-1, [[474, 540], [440, 548], [400, 562], [362, 566], [334, 557], [316, 540], [318, 526], [330, 528]]),
                           (1, [[484, 540], [518, 546], [555, 558], [585, 562], [606, 552], [622, 536], [619, 523], [608, 525]])):
            thick = np.array([25, 28, 25, 18, 11, 6, 3.5, 2.5])
            for n, long in ((1150, 0.36), (260, 0.8)):
                a = rng.uniform(0, 1, n) ** 1.15 * (1 - long * 0.62)
                b = np.minimum(1, a + rng.uniform(0.6, 1.1, n) * long * 0.62)
                u, h = rng.uniform(-1, 1, n), rng.uniform(0, 1, n) ** 0.7
                s = a[:, None] + (b - a)[:, None] * t
                c = spline(path, s.ravel()).reshape(n, POINTS, 2)
                g = np.gradient(c, axis=1)
                nrm = norm(np.stack([-g[..., 1], g[..., 0]], -1))
                w = np.interp(s, np.linspace(0, 1, 8), thick)
                # Roots sit under the nose and fan down towards the lip.
                fan = u[:, None] * (0.5 + 0.5 * t) * 1.0
                px = c + nrm * (fan * w)[..., None] * side * -1
                px[..., 1] += (1 - s) ** 2 * 6 * t
                body = np.sqrt(np.maximum(0, 1 - (fan * 0.9) ** 2)) * w / 28
                away = step(0.6, 0.95, s) * 0.006
                lay(px, 0.0005 + 0.0085 * h[:, None] * body * np.sin(np.clip(t * 1.7 + 0.18, 0, 1.45)) + away)
    brows = [([70, 63, 105, 66, 107], [46, 53, 52, 65, 55]), ([300, 293, 334, 296, 336], [276, 283, 282, 295, 285])]
    for (hi, lo) in brows:
        n = 170
        s = rng.uniform(0.02, 0.98, n)
        top, bot = spline(ph[hi], s), spline(ph[lo], s)
        k = rng.uniform(0.0, 0.95, (n, 1))
        root = bot + (top - bot) * k
        out = norm(ph[hi[0]] - ph[hi[-1]])
        lean = out * (0.8 + 0.5 * (1 - s))[:, None] + np.array([0, -1.0]) * (0.75 * (1 - k) * s[:, None] + 0.1) - np.array([0, -0.55]) * k * (1 - s)[:, None]
        px = root[:, None] + norm(lean)[:, None] * (rng.uniform(13, 24, n)[:, None] * t)[..., None]
        lay(px, 0.0006 + 0.0011 * np.sin(np.pi * np.clip(t * 0.8 + 0.1, 0, 1))[None] * rng.uniform(0.5, 1.2, (n, 1)))
    lash = []
    for upper, s0 in (([33, 246, 161, 160, 159, 158, 157, 173], -1), ([263, 466, 388, 387, 386, 385, 384, 398], 1)):
        n = 64
        s = rng.uniform(0, 0.93, n)
        root = spline(fit['goal'][upper], s)
        out = np.stack([s0 * (0.75 - 1.0 * s), 0.25 + 0.2 * rng.random(n), np.ones(n)], 1)
        ln = rng.uniform(0.006, 0.0092, n)[:, None, None]
        curve = norm(out)[:, None] * t[None, :, None] + np.array([0, 0.42, 0]) * (t**2)[None, :, None] - np.array([0, 0.16, 0]) * t[None, :, None]
        lash.append(root[:, None] + curve * ln)
    pts = np.concatenate(lines + lash)
    n_l = sum(map(len, lash))
    shade = np.tile(0.45 + 0.55 * t, (len(pts), 1))
    return pts, shade, rng.uniform(0.7, 1.3, len(pts)), n_l


def grow(name, work):
    head, fit = np.load(f'{work}/{name}_head.npz'), np.load(f'{work}/{name}_fit.npz')
    skull = Skull(head, fit['eyes'])
    a = coiffure(name, skull)
    b = facial(name, fit, np.random.default_rng(3))
    print(name, 'strands', len(a[0]), 'facial', len(b[0]))
    np.savez(f'{work}/{name}_hair.npz', pts=a[0], shade=a[1], tone=a[2], fpts=b[0], fshade=b[1], ftone=b[2], lashes=b[3], centre=skull.c, map=skull.r)


if __name__ == '__main__':
    grow(sys.argv[1], sys.argv[2])
