"""Everything Monty wears over the shirt: collar, bow tie, apron with its
braces and pocket, a towel on the shoulder and the trousers underneath."""
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter, gaussian_filter1d

import bl
import cloth
import human
import monty

unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grid(pts, wrap=False):
    """(rows, cols, 3) to quads."""
    r, c = pts.shape[:2]
    f = []
    for j in range(r - 1):
        for i in range(c - (0 if wrap else 1)):
            k = (i + 1) % c
            f.append([j * c + i, j * c + k, (j + 1) * c + k, (j + 1) * c + i])
    return pts.reshape(-1, 3), f


class Torso:
    """Ray casts in the barber's own upright frame, +z out of the chest."""

    def __init__(self, p, verts, faces):
        self.turn, self.org = p['root'][0], p['root'][1]
        self.v, self.f = self.local(verts), faces
        self.tree = BVHTree.FromPolygons([Vector(q) for q in self.v], faces)

    def local(self, q):
        return (np.asarray(q) - self.org) @ self.turn

    def world(self, q):
        return np.asarray(q) @ self.turn.T + self.org

    def out(self, o, d, reach=0.5, miss=0.1):
        """Outermost surface along a ray that starts inside."""
        o, d = np.asarray(o, float), unit(np.asarray(d, float))
        hit = self.tree.ray_cast(Vector(o + d * reach), Vector(-d), reach)
        return reach - hit[3] if hit[0] else miss


def smooth_ob(pts, name):
    v, f = grid(pts)
    return bl.mesh(name, v, f)


def iron(v, ob, limit):
    """Smooth only the vertices that stick out from their neighbours."""
    from shirt import relax

    e = np.array([list(k.vertices) for k in ob.data.edges])
    even = relax(v, e, np.ones((len(v), 1)), 14)
    d = np.linalg.norm(even - v, axis=1)
    near = np.array(d)
    for _ in range(5):
        np.maximum.at(near, e[:, 0], d[e[:, 1]] * 0.95)
        np.maximum.at(near, e[:, 1], d[e[:, 0]] * 0.95)
        d = near.copy()
    w = step(limit, limit * 2, d)[:, None]
    print('ironed', (w > 0.5).mean())
    return v * (1 - w) + relax(v, e, 0.15 + 0.85 * w, 40) * w


def main(work, frames):
    t0 = time.time()
    p = monty.work_pose(work)
    sh = np.load(work + '/shirt.npz')
    _, uv, faces, fuv, group = human.base()
    body = [f for f, g in zip(faces, group) if g == 'body']
    parts, meta = {}, {}
    rigb = p['rig'].bones
    # Arms are left out so that nothing is draped over them.
    order = p['rig'].order
    armw = p['rig'].w[:, [i for i, b in enumerate(order) if any(k in b for k in ('upperarm', 'lowerarm', 'wrist', 'finger', 'metac'))]].sum(1)
    trunk = [f for f in body if armw[f].max() < 0.4 and p['v'][f, 1].max() < rigb['neck02']['head'][1]]
    sw = sh['w'][:, [i for i, b in enumerate(order) if any(k in b for k in ('upperarm02', 'lowerarm'))]].sum(1)
    sfaces = [f for f in sh['f'] if sw[f].max() < 0.35]
    nb = len(p['posed'])
    T = Torso(p, np.concatenate([p['posed'], sh['v']]), [list(map(int, f)) for f in trunk] + [[int(i) + nb for i in f] for f in sfaces])
    neck = Torso(p, p['posed'], [list(map(int, f)) for f in body])
    y0 = T.local(p['pos']['neck01'])[1]
    nx, _, nz = T.local(p['pos']['neck02'])
    print('neck', T.local(p['pos']['neck01']), 'chest', T.local(p['pos']['spine01']), 'hip', T.local(p['pos']['root']))

    # Collar: a stand that hugs the neck and a leaf that folds over it.
    cols = 121
    ph = np.linspace(0.16, 2 * np.pi - 0.16, cols)
    front = np.cos(ph)
    base = y0 + 0.012 - 0.026 * front
    rad = np.array([neck.out([nx, y, nz], [np.sin(a), 0, np.cos(a)], 0.3) for a, y in zip(ph, base + 0.014)])
    rad = gaussian_filter1d(np.clip(rad, 0.05, 0.085), 5) + 0.007
    ring = lambda r, y: np.stack([nx + r * np.sin(ph), y, nz + r * np.cos(ph)], 1)
    rows = [ring(rad + 0.013, base - 0.022), ring(rad + 0.004, base - 0.008), ring(rad + 0.001, base + 0.008), ring(rad - 0.001, base + 0.026)]
    tipness = np.exp(-(((np.minimum(ph, 2 * np.pi - ph) - 0.3) / 0.3) ** 2))
    drop = 0.04 + 0.034 * tipness
    for t in np.linspace(0, 1, 9)[1:]:
        roll = np.sin(min(1, t * 3.2) * np.pi / 2)
        r = rad + 0.0055 * roll + (0.0 + 0.021 * t**1.3) + 0.012 * tipness * t
        y = base + 0.028 + 0.002 * np.sin(np.pi * min(1, t * 3)) - drop * np.maximum(0, t - 0.06)
        q = ring(r, y)
        q[:, 0] += np.sin(ph) * 0.012 * tipness * t
        rows.append(q)
    parts['collar'] = np.stack(rows)
    pa = np.linspace(0, 2 * np.pi, 121)
    yb = y0 + 0.012 - 0.026 * np.cos(pa)
    rs = np.interp(pa, ph, rad)
    turned = lambda h, y: np.stack([nx + (rs + h) * np.sin(pa), yb + y, nz + (rs + h) * np.cos(pa)], 1)
    parts['stand'] = np.stack([turned(0.016, -0.05), turned(0.012, -0.03), turned(0.003, -0.008), turned(-0.001, 0.008), turned(-0.002, 0.024), turned(-0.004, 0.025), turned(-0.005, 0.012)])

    # Bow tie, two gathered wings and a knot.
    f0 = ring(rad, base)[0] * [0, 1, 1] + [nx, 0.004, 0.017]
    wings = []
    for s in (-1, 1):
        u, a = np.meshgrid(np.linspace(0, 1, 26), np.linspace(0, 2 * np.pi, 40), indexing='ij')
        open_ = 0.0075 + 0.021 * step(0, 0.75, u) - 0.0015 * u
        puff = 0.0045 + 0.0085 * np.sin(np.pi * np.clip(u * 0.92 + 0.06, 0, 1))
        pleat = 0.0028 * np.cos(5 * a + s) * np.exp(-(((u - 0.12) / 0.22) ** 2)) + 0.0016 * np.sin(3 * a + 4 * u + s) * u
        x = s * (0.005 + 0.055 * u + 0.003 * np.cos(2 * a) * u)
        y = (open_ + pleat) * np.cos(a) + 0.002 * s * u - 0.003 * u
        z = (puff + pleat) * np.sin(a) - 0.013 * u**1.6
        wings.append(np.stack([x, y, z], -1) + f0)
        back = np.stack([s * (0.004 + 0.049 * u), (open_ * 0.94) * np.cos(a) - 0.004 - 0.004 * u, puff * 0.4 * np.sin(a) - 0.011 - 0.012 * u], -1) + f0
        parts[f'bow_under{s}'] = back
    parts['bow-1'], parts['bow1'] = wings
    u, a = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(0, 2 * np.pi, 30), indexing='ij')
    k = np.sqrt(np.maximum(0.0, 1 - np.abs(u) ** 5))
    parts['knot'] = np.stack([0.0095 * k * (1 + 0.14 * u) * np.sin(a) + 0.0006 * np.cos(3 * a), 0.0115 * u, 0.0098 * k * np.cos(a) + 0.002], -1) + f0

    # The front placket follows the shirt under the bow.
    ys = np.linspace(1.18, base[0] - 0.012, 60)
    zs = gaussian_filter1d(np.array([T.out([0, y, 0], [0, 0, 1], 0.4, 0.12) for y in ys]), 3)
    parts['placket'] = np.stack([np.stack([np.full_like(ys, x), ys, zs + h], 1) for x, h in ((-0.0165, 0.0), (-0.016, 0.0025), (0, 0.0032), (0.016, 0.0025), (0.0165, 0))], 1)
    meta['buttons'] = [np.array([0, y, np.interp(y, ys, zs) + 0.0035]) for y in (1.47, 1.40)]

    # Apron, laid around the body by angle and height, then simulated.
    top, waist, hem = 1.345, 1.055, 0.60
    H, W = 118, 96
    yy = np.linspace(hem, top, H)
    half = np.interp(yy, [hem, waist - 0.02, waist + 0.03, waist + 0.1, top], [1.5, 1.62, 1.45, 0.92, 0.7])
    A = np.linspace(-1, 1, W)[None] * half[:, None]
    rr = np.array([[T.out([0, y, 0.0], [np.sin(a), 0, np.cos(a)], 0.45, 0.16) for a in row] for y, row in zip(yy, A)])
    skirt = step(waist, hem, yy)[:, None]
    # A canvas bridges hollows, so take the wider of the shape and its blur.
    rr = np.maximum(rr, gaussian_filter(rr, (7, 7)))
    rr = np.maximum(rr, np.maximum.accumulate(np.where(yy[:, None] < waist, rr, 0)[::-1], 0)[::-1] * (yy[:, None] < waist))
    rr = gaussian_filter(rr, (3, 3)) + 0.012 + 0.018 * skirt + 0.007 * skirt * np.sin(A * 9 + 0.6)
    ap = np.stack([rr * np.sin(A), np.repeat(yy[:, None], W, 1), rr * np.cos(A)], -1)
    pin = np.zeros((H, W))
    pin[-2:, :4] = pin[-2:, -4:] = 1
    pin[-1:] = np.maximum(pin[-1:], 0.25)
    at_waist = np.abs(yy - waist) < 0.012
    pin[at_waist] = 0.75
    pin[np.ix_(np.abs(yy - waist) < 0.03, [0, 1, W - 2, W - 1])] = 1

    # Towel along a vertical slice through the right shoulder, clear of the arm.
    tx, tw = -0.103, 0.1
    th = np.linspace(np.radians(8), np.radians(172), 60)
    cast = lambda x, a: T.out([x, 1.38, 0.0], [0, np.sin(a), np.cos(a)], 0.4, 0.09)
    r = np.array([max(cast(tx + k, a) for k in (-0.045, -0.015, 0.015, 0.045)) for a in th])
    r = gaussian_filter1d(np.maximum(r, gaussian_filter1d(r, 5)), 3) + 0.016
    arc = np.stack([np.full(60, tx), 1.38 + r * np.sin(th), r * np.cos(th)], 1)
    fz = max(arc[0, 2], max(T.out([tx + k, y, 0], [0, 0, 1], 0.5, 0.1) for k in (-0.04, 0.0, 0.04) for y in np.linspace(1.16, 1.4, 9)) + 0.016)
    bz = arc[-1, 2] - 0.012
    down = lambda z, y1, y2, n: np.stack([np.full(n, tx), np.linspace(y1, y2, n), np.full(n, z)], 1)
    line = np.concatenate([down(fz, 1.135, arc[0, 1] - 0.012, 30), arc, down(bz, 1.02, arc[-1, 1] - 0.02, 40)[::-1]])
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    L = 120
    s = np.linspace(0, seg[-1], L)
    line = np.stack([gaussian_filter1d(np.interp(s, seg, line[:, k]), 3) for k in range(3)], 1)
    wide = np.linspace(-0.5, 0.5, 28)
    g = unit(np.gradient(line, axis=0))
    nrm = np.stack([np.zeros(L), -g[:, 2], g[:, 1]], 1)
    nrm *= np.sign(((line - [tx, 1.36, 0]) * nrm).sum(1, keepdims=True))
    tow = line[:, None] + wide[None, :, None] * np.array([tw, 0, 0]) + nrm[:, None] * (0.004 + 0.005 * np.sin(wide * 21 + 0.6))[None, :, None]

    bl.reset()
    solid = bl.mesh('solid', T.world(T.v), T.f)
    cloth.collider(solid, 0.004, 40)
    a_ob = smooth_ob(T.world(ap), 'apron')
    ap2 = cloth.run(a_ob, frames, pin.ravel(), grow=0.012, mass=0.45, stiff=30, bend=2.5, quality=6, gap=0.004)
    ap2 = iron(ap2, a_ob, 0.0022)
    print('apron', time.time() - t0)
    # The settled apron becomes part of what the towel lands on.
    hard = bl.mesh('apron2', ap2, bl.polys(a_ob))
    bpy.data.objects.remove(solid)
    solid = bl.mesh('solid2', T.world(T.v), T.f)
    cloth.collider(solid, 0.009, 40)
    bpy.data.objects.remove(a_ob)
    cloth.collider(hard, 0.009, 40)
    t_ob = smooth_ob(T.world(tow), 'towel')
    # The fold over the shoulder is held by its own weight.
    held = np.repeat((line[:, 1] > line[:, 1].max() - 0.035)[:, None] * 0.7, 28, 1)
    tow2 = cloth.run(t_ob, frames - 4, held.ravel(), grow=0.0, mass=0.3, stiff=12, bend=1.2, quality=6, gap=0.005, air=3)
    tow2 = iron(tow2, t_ob, 0.0035)
    print('towel', time.time() - t0)
    ap2, tow2 = T.local(ap2).reshape(H, W, 3), T.local(tow2).reshape(L, 28, 3)
    parts['apron'], parts['towel'] = ap2, tow2

    # Braces run from the bib over the shoulders and cross at the back.
    for s in (-1, 1):
        corner = ap2[-1, 3 if s < 0 else -4]
        a = np.linspace(0, np.pi * 0.98, 50)
        xs = s * np.interp(a, [0, 0.9, 1.6, np.pi], [abs(corner[0]) - 0.004, 0.105, 0.098, 0.02])
        path = []
        for t, x in zip(a, xs):
            o = np.array([x, 1.33, 0.0])
            d = np.array([0, np.sin(t), np.cos(t)])
            path.append(o + d * (max(T.out(o + [k, 0, 0], d, 0.4, 0.1) for k in (-0.014, 0, 0.014)) + 0.0065))
        path = gaussian_filter1d(np.array(path), 2.2, axis=0)
        path[:4] = corner + (path[:4] - path[0]) + [0, -0.004, 0.004]
        g = unit(np.gradient(path, axis=0))
        n = unit(path - np.array([0, 1.30, 0]) * 1.0)
        side = unit(np.cross(g, n))
        n = np.cross(side, g)
        parts[f'brace{s}'] = np.stack([path + side * w + n * h for w, h in ((-0.0165, -0.002), (-0.0165, 0.0015), (-0.008, 0.0026), (0.008, 0.0026), (0.0165, 0.0015), (0.0165, -0.002))], 1)
        meta.setdefault('buckles', []).append(np.stack([corner + [0, 0.012, 0.008], side[3], g[3], n[3]]))

    # Belt over the apron, then a pocket with room for a hand.
    a = np.linspace(-np.pi, np.pi, 121)
    d_ap = Torso(p, np.concatenate([T.world(T.v), T.world(ap2.reshape(-1, 3))]), T.f + [[i + len(T.v) for i in f] for f in grid(ap2)[1]])
    rr = np.array([max(d_ap.out([0, y, 0], [np.sin(t), 0, np.cos(t)], 0.45, 0.15) for y in (waist - 0.012, waist, waist + 0.012)) for t in a])
    rr = np.maximum(gaussian_filter1d(rr, 4, mode='wrap'), rr * 0.999) + 0.003
    parts['belt'] = np.stack([np.stack([(rr + h) * np.sin(a), np.full_like(a, waist + y), (rr + h) * np.cos(a)], 1) for y, h in ((-0.017, -0.004), (-0.016, 0.001), (0, 0.0022), (0.016, 0.001), (0.017, -0.004))])
    j0, j1, i0, i1 = np.searchsorted(yy, 0.80), np.searchsorted(yy, 0.945), 30, 66
    q = ap2[j0:j1, i0:i1]
    n = unit(np.cross(np.gradient(q, axis=1), np.gradient(q, axis=0)))
    n *= np.sign(n[..., 2:3].mean())
    v_ = np.linspace(0, 1, q.shape[0])[:, None]
    u_ = np.linspace(0, 1, q.shape[1])[None]
    puff = 0.003 + 0.014 * np.sin(np.pi * u_) ** 0.7 * v_**1.5
    parts['pocket'] = q + n * puff[..., None]

    # Trousers: a relaxed copy of the legs.
    legs = [f for f in body if p['v'][f, 1].max() < rigb['root']['head'][1] + 0.05 and p['v'][f, 1].min() > 0.07 and armw[f].max() < 0.2]
    used = sorted({i for f in legs for i in f})
    m = {j: k for k, j in enumerate(used)}
    ob = bl.mesh('trousers', p['posed'][used], [[m[i] for i in f] for f in legs])
    bl.apply(ob, 'SMOOTH', factor=0.6, iterations=14)
    nn = np.empty(len(used) * 3, np.float32)
    ob.data.vertices.foreach_get('normal', nn)
    tr = bl.coords(ob) + bl.from_b(nn.reshape(-1, 3)) * 0.012
    np.savez(work + '/outfit.npz', turn=T.turn, org=T.org, trousers=tr, trouserf=np.array([[m[i] for i in f] for f in legs]),
             buttons=np.array(meta['buttons']), buckles=np.array(meta['buckles']), **{'g_' + k: v for k, v in parts.items()})
    # Proof picture.
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    bl.world(strength=0.45)
    bl.light((-0.9, 0.8, 0.8), 2.8)
    cream, denim, red, terry, skin = bl.mat('c', (0.72, 0.62, 0.46), 0.9), bl.mat('d', (0.035, 0.075, 0.08), 0.8), bl.mat('r', (0.45, 0.02, 0.015), 0.4), bl.mat('t', (0.8, 0.74, 0.62), 1), bl.mat('s', (0.45, 0.2, 0.1))
    bl.mesh('b', p['posed'], body, None, skin)
    bl.mesh('s', sh['v'], sh['f'], None, cream)
    bl.mesh('t', tr, [[m[i] for i in f] for f in legs], None, denim)
    for k, g in parts.items():
        v, f = grid(T.world(g))
        bl.mesh(k, v, f, None, red if k[:3] in ('bow', 'kno') else denim if k[:3] in ('apr', 'bra', 'bel', 'poc') else terry if k == 'towel' else cream)
    bl.shot(work + '/outfit.png', (0, 1.45, 3.15), (-0.28, 1.25, 0), (800, 1000), fov=22, samples=8)
    bl.shot(work + '/outfit2.png', T.world([0.25, 1.62, 0.9]), T.world([0, 1.46, 0]), (800, 1000), fov=28, samples=8)
    print('all', time.time() - t0)


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]))
