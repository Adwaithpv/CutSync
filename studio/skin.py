"""Bake a full head texture. The portrait covers what the camera saw, the
rest is grown outwards from it and finished with pores."""
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from scipy.interpolate import RBFInterpolator

import bl
import human
from hair import STYLE

HERE = Path(__file__).parent
SIZE = 2048


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def islands(tri_uv, faces_uv):
    parent = {}

    def find(a):
        while parent.setdefault(a, a) != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for f in faces_uv:
        for j in f[1:]:
            parent[find(j)] = find(f[0])
    return [find(f[0]) for f in faces_uv]


def head_faces(v, faces, fuv, group, cut):
    return [i for i, g in enumerate(group) if g == 'body' and v[faces[i], 1].min() > cut and np.abs(v[faces[i], 0]).max() < 0.17]


def unwrap(uv, faces_uv):
    """Stretch the head island over the page and stack the rest at the side."""
    isl = islands(uv, faces_uv)
    ids = sorted(set(isl), key=isl.count, reverse=True)
    out = [None] * len(faces_uv)
    y = 0.01
    for n, k in enumerate(ids):
        at = [i for i, q in enumerate(isl) if q == k]
        pts = np.concatenate([uv[faces_uv[i]] for i in at])
        lo, size = pts.min(0), np.ptp(pts, 0)
        if n == 0:
            box, org = np.array([0.84, 0.98]), np.array([0.01, 0.01])
        else:
            h = 0.115
            box, org = np.array([0.12, h]), np.array([0.865, y])
            y += h + 0.008
        for i in at:
            out[i] = (uv[faces_uv[i]] - lo) / np.maximum(size, 1e-6) * box + org
    return np.concatenate(out), len(ids)


def rasterise(uv, attrs, size):
    """uv (t,3,2) and attrs (t,3,k). Returns the interpolated map and a mask."""
    out = np.zeros((size, size, attrs.shape[-1]), np.float32)
    seen = np.zeros((size, size), bool)
    px = uv * [size, -size] + [-0.5, size - 0.5]
    lo = np.floor(px.min(1)).astype(int)
    hi = np.ceil(px.max(1)).astype(int) + 1
    for t in range(len(px)):
        (x0, y0), (x1, y1) = np.clip(lo[t], 0, size - 1), np.clip(hi[t], 1, size)
        a, b, c = px[t]
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        w1 = ((gx - a[0]) * (c[1] - a[1]) - (gy - a[1]) * (c[0] - a[0])) / d
        w2 = ((b[0] - a[0]) * (gy - a[1]) - (b[1] - a[1]) * (gx - a[0])) / d
        w0 = 1 - w1 - w2
        m = (w0 > -0.02) & (w1 > -0.02) & (w2 > -0.02)
        val = w0[..., None] * attrs[t, 0] + w1[..., None] * attrs[t, 1] + w2[..., None] * attrs[t, 2]
        out[y0:y1, x0:x1][m] = val[m]
        seen[y0:y1, x0:x1] |= m
    return out, seen


def grow(img, w):
    """Pull-push: fill where w is 0 with ever broader averages."""
    if min(w.shape) <= 2:
        return np.broadcast_to((img * w[..., None]).sum((0, 1)) / max(w.sum(), 1e-6), img.shape).copy()
    h, k = w.shape
    small_w = cv2.resize(w, (k // 2, h // 2), interpolation=cv2.INTER_AREA)
    small = cv2.resize(img * w[..., None], (k // 2, h // 2), interpolation=cv2.INTER_AREA) / np.maximum(small_w, 1e-6)[..., None]
    up = cv2.resize(grow(small, np.minimum(1, small_w * 2)), (k, h), interpolation=cv2.INTER_CUBIC)
    return img * w[..., None] + up * (1 - w[..., None])


def pores(size, seed=4):
    r = np.random.default_rng(seed)
    n = r.standard_normal((size, size)).astype(np.float32)
    a = cv2.GaussianBlur(n, (0, 0), 1.1) - cv2.GaussianBlur(n, (0, 0), 2.6)
    b = cv2.GaussianBlur(r.standard_normal((size, size)).astype(np.float32), (0, 0), 22)
    return a / a.std(), b / b.std()


def triangles(ob):
    ob.data.calc_loop_triangles()
    n = len(ob.data.loop_triangles)
    v, l = np.empty(n * 3, np.int32), np.empty(n * 3, np.int32)
    ob.data.loop_triangles.foreach_get('vertices', v)
    ob.data.loop_triangles.foreach_get('loops', l)
    return v.reshape(-1, 3), l.reshape(-1, 3)


def normals(ob):
    n = np.empty(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get('normal', n)
    return bl.from_b(n.reshape(-1, 3))


def build(name, work, python):
    work = Path(work)
    _, uv, faces, fuv, group = human.base()
    d = np.load(work / f'{name}_fit.npz')
    v = d['v']
    bones, _ = human.skeleton(v)
    keep = head_faces(v, faces, fuv, group, bones['neck01']['head'][1] - 0.055)
    corner, n = unwrap(uv, [fuv[i] for i in keep])
    used = sorted({j for i in keep for j in faces[i]})
    remap = {j: k for k, j in enumerate(used)}
    bl.reset()
    ob = bl.mesh('head', v[used], [[remap[j] for j in faces[i]] for i in keep], corner)
    bl.apply(ob, 'SUBSURF', levels=1)
    pos, nor, (tv, tl) = bl.coords(ob), normals(ob), triangles(ob)
    cuv = bl.corner_uv(ob)
    print(name, 'islands', n, 'vertices', len(pos), 'triangles', len(tv))

    photo = cv2.imread(str(work / f'{name}_photo.png')).astype(np.float32) / 255
    seg_file = work / f'{name}_seg.npy'
    if not seg_file.exists():
        subprocess.run([python, str(HERE / 'segment.py'), str(work / f'{name}_photo.png'), str(seg_file)], check=True, capture_output=True)
    seg = np.load(seg_file)
    good = ~np.isnan(d['goal'][:, 0])
    to_photo = RBFInterpolator(d['goal'][good], d['photo'][:468][good][:, :2], smoothing=1e-7)
    at = to_photo(pos)
    look = nor @ d['r'][:, 2]  # facing of every vertex towards the portrait camera

    maps, seen = rasterise(cuv[tl], np.concatenate([at, look[:, None], pos], 1)[tv], SIZE)
    x, y, face = maps[..., 0], maps[..., 1], maps[..., 2]
    if name == 'monty':
        # The curled tips stand clear of the cheek. They return as real hair.
        tips = np.zeros(photo.shape[:2], np.uint8)
        for q in ([[300, 515], [345, 515], [352, 552], [376, 585], [340, 592], [303, 570]], [[590, 515], [640, 512], [640, 565], [606, 588], [576, 584], [592, 552]]):
            cv2.fillPoly(tips, [np.array(q)], 255)
        photo = cv2.inpaint((photo * 255).astype(np.uint8), tips, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255
    # Lift single dark strands off the forehead before taking its colour.
    brow = int(d['photo'][[105, 334, 107, 336], 1].min()) - 34
    ramp = np.clip((brow - np.arange(photo.shape[0])) / 12, 0, 1)[:, None, None]
    clean = cv2.GaussianBlur(cv2.morphologyEx(photo, cv2.MORPH_CLOSE, np.ones((17, 17))), (0, 0), 4)
    photo = (photo * (1 - ramp) + clean * ramp).astype(np.float32)
    # Even out part of the studio light so the salon can light the face.
    lab = cv2.cvtColor(photo, cv2.COLOR_BGR2LAB)
    skin = ((seg[2] + seg[3]) > 0.8).astype(np.float32)
    wide = cv2.GaussianBlur(lab[..., 0] * skin, (0, 0), 55) / np.maximum(cv2.GaussianBlur(skin, (0, 0), 55), 1e-3)
    ref = (lab[..., 0] * skin).sum() / skin.sum()
    lab[..., 0] = np.clip(lab[..., 0] * (ref / np.maximum(wide, 20)) ** (0.6 * (skin.max())), 0, 100)
    even = np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2BGR), 0, 1)
    solid = cv2.erode((seg[1] + seg[0] + seg[4] < 0.35).astype(np.uint8), np.ones((25, 25))).astype(np.float32)
    solid = cv2.GaussianBlur(solid, (0, 0), 6)
    grab = lambda im, how=cv2.INTER_CUBIC: cv2.remap(im, x, y, how, borderMode=cv2.BORDER_CONSTANT)
    w = grab(solid, cv2.INTER_LINEAR) * step(0.22, 0.6, face) * seen
    main = np.zeros_like(seen)
    main[:, : int(SIZE * 0.855)] = True
    w *= main
    colour = grab(even)
    flat = grow(colour, np.minimum(1, w).astype(np.float32))
    # Broad tone for hidden skin: drop features such as stubble by blurring.
    tone = np.median(even[(skin > 0) & (lab[..., 0] > 45)], axis=0)
    soft = cv2.GaussianBlur(flat, (0, 0), 40)
    far = grow(np.where(w[..., None] > 0.9, soft, 0).astype(np.float32), (w > 0.9).astype(np.float32))
    base = far * 0.35 + tone * 0.65
    fine, blotch = pores(SIZE)
    base = base * (1 + 0.016 * fine[..., None] + 0.018 * blotch[..., None])
    out = colour * w[..., None] + base * (1 - w[..., None])
    # Roots show through as a soft shadow that starts behind the hairline.
    c, line = np.array([0, d['eyes'][:, 1].mean() + 0.028, d['eyes'][:, 2].mean() - 0.085]), np.array(STYLE[name]['line']).T
    q = maps[..., 3:6]
    ang = np.degrees(np.abs(np.arctan2(q[..., 0], q[..., 2] - c[2])))
    above = q[..., 1] - d['eyes'][:, 1].mean() - np.interp(ang, *line) + 0.0016 * fine + 0.0012 * blotch
    root = (step(-0.002, 0.011, above) * main * seen)[..., None].astype(np.float32)
    out = out * (1 - root * (1 - np.array([0.2, 0.17, 0.17])))
    out[~seen] = 0
    out = grow(out.astype(np.float32), seen.astype(np.float32))
    cv2.imwrite(str(work / f'{name}_skin.png'), np.clip(out * 255, 0, 255).astype(np.uint8))
    # Relief from the finest detail of the photograph plus generated pores.
    grey = cv2.cvtColor(colour, cv2.COLOR_BGR2GRAY)
    detail = np.clip((cv2.GaussianBlur(grey, (0, 0), 1) - cv2.GaussianBlur(grey, (0, 0), 7)) * 5, -1, 1) * w + 0.12 * fine
    cv2.imwrite(str(work / f'{name}_relief.png'), np.clip(128 + 80 * detail, 0, 255).astype(np.uint8))
    hair = cv2.remap(seg[1], *(at.T.astype(np.float32)[:, :, None]), cv2.INTER_LINEAR).ravel()
    np.savez(work / f'{name}_head.npz', pos=pos, nor=nor, tri=tv, uv=cuv[tl], quads=np.array(bl.polys(ob)), corner=cuv, look=look, hair=hair, at=at,
             used=used, tone=tone[::-1])
    return ob


if __name__ == '__main__':
    name, work, python = sys.argv[1:4]
    ob = build(name, work, python)
    if len(sys.argv) > 4:
        import bpy

        d = np.load(f'{work}/{name}_fit.npz')
        bl.world(strength=0.5)
        bl.light((-0.8, 0.6, 1), 2.6, (1, 0.93, 0.85))
        ob.data.materials.append(bl.mat('s', rough=0.5, image=f'{work}/{name}_skin.png'))
        for e in d['eyes']:
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0125, location=bl.to_b(e))
        c = np.array([0, d['eyes'][0][1] - 0.02, 0.02])
        for k, a in enumerate((0, 0.7, 1.5)):
            bl.shot(f'{work}/{name}_s{k}.png', c + [2 * np.sin(a), 0, 2 * np.cos(a)], c, (600, 600), 0.32, samples=6)
