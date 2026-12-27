"""Fit the anatomical head to the two studio portraits.

MediaPipe finds the same 468 points on the portrait and on a render of the
base head. Rays through the render turn the second set into surface points,
and a thin-plate spline then carries the whole head onto the portrait.
"""
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.interpolate import RBFInterpolator

import bl
import human

HERE = Path(__file__).parent
ARMS = [(f'armslegs/{s}-hand-{k}-incr', a) for s in 'lr' for k, a in (('fingers-length', 0.45), ('scale', 0.35))]
ARMS += [('measure/measure-upperarm-length-incr', 0.35), ('measure/measure-lowerarm-length-incr', 0.35)]
PEOPLE = {
    'monty': dict(age=0.22, muscle=0.62, weight=0.62, asian=0.2, height=0.1, extra=ARMS),
    'customer': dict(age=0.0, muscle=0.5, weight=0.42, asian=0.25, height=0.0),
}
LIDS = [
    # right eye (image left), then left eye: closed contour
    [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
    [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249],
]


# Rays at the lips can land inside the mouth. Take their depth from the skin around them.
LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 95, 88, 178, 87, 14, 317, 402, 318, 324, 62, 183, 42, 41, 38, 12,
        268, 271, 272, 407, 292, 96, 89, 179, 86, 15, 316, 403, 319, 325, 76, 184, 74, 73, 72, 11, 302, 303, 304, 408, 306,
        77, 90, 180, 85, 16, 315, 404, 320, 307, 61, 291, 185, 409, 146, 375, 57, 287, 43, 273, 186, 410]


INNER = [(191, 95), (80, 88), (81, 178), (82, 87), (13, 14), (312, 317), (311, 402), (310, 318), (415, 324)]


def detect(python, *pairs):
    subprocess.run([python, str(HERE / 'landmarks.py'), *map(str, pairs)], check=True, capture_output=True)


def similarity(a, b):
    """Rotation, scale and offset that carry a onto b."""
    ca, cb = a.mean(0), b.mean(0)
    u, s, vt = np.linalg.svd((b - cb).T @ (a - ca))
    d = np.diag([1, 1, np.sign(np.linalg.det(u @ vt))])
    r = u @ d @ vt
    k = (s * np.diag(d)).sum() / ((a - ca) ** 2).sum()
    return k, r, cb - k * r @ ca


def fit(name, work, python):
    work = Path(work)
    v, uv, faces, fuv, group = human.person(**PEOPLE[name])
    body = [i for i, g in enumerate(group) if g == 'body']
    print(name, 'height', v[:13380, 1].max())
    bones, weights = human.skeleton(v)
    eyes = [np.mean(v[sorted({j for i, g in enumerate(group) if g == f'helper-{s}-eye' for j in faces[i]})], 0) for s in 'rl']
    bl.reset()
    bl.world(strength=0.7)
    bl.light((-0.4, 0.6, 1), 2.5)
    o = bl.mesh('b', v, [faces[i] for i in body], None, bl.mat('s', (0.5, 0.24, 0.13)))
    for e in eyes:
        for r, c, z in ((0.0145, (0.9, 0.88, 0.85), 0), (0.006, (0.05, 0.02, 0.01), 0.0098)):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=bl.to_b(e + [0, 0, z]))
            bpy.context.object.data.materials.append(bl.mat('e', c, 0.4))
    centre = np.array([0, eyes[0][1] - 0.01, 0])
    size, span = 900, 0.34
    if not (work / f'{name}_base.png').exists():
        bl.shot(str(work / f'{name}_base.png'), centre + [0, 0, 2], centre, (size, size), span, samples=4)
    from PIL import Image

    atlas = Image.open(HERE.parent / 'public/salon/heads.webp').convert('RGB')
    half = 887 * (name == 'customer')
    atlas.crop((half, 0, half + 887, 887)).save(work / f'{name}_photo.png')
    if not (work / f'{name}_photo.npy').exists():
        detect(python, work / f'{name}_base.png', work / f'{name}_base.npy', work / f'{name}_photo.png', work / f'{name}_photo.npy')
    px, photo = np.load(work / f'{name}_base.npy'), np.load(work / f'{name}_photo.npy')
    tree = BVHTree.FromPolygons([Vector(p) for p in v], [faces[i] for i in body])
    k = span / size
    src = []
    for x, y, _ in px[:468]:
        p = Vector(((x - size / 2) * k, centre[1] - (y - size / 2) * k, 0.6))
        hit = tree.ray_cast(p, Vector((0, 0, -1)))[0]
        src.append(hit if hit and hit.z > -0.02 else (np.nan,) * 3)
    src = np.array(src, float)
    ok = ~np.isnan(src[:, 0])
    print(name, 'landmarks on the surface', ok.sum())
    dst = photo[:468] * [1, -1, -1]
    s, r, t = similarity(dst[ok], src[ok])
    clean = ok.copy()
    clean[LIPS] = False
    # Depth from a single photograph is a guess. Trust the anatomy more.
    goal = s * dst @ r.T + t
    goal[:, 2] = src[:, 2] + 0.55 * (goal[:, 2] - src[:, 2])
    for a, b in INNER:
        goal[[a, b]] = goal[[a, b]].mean(0)
        src[[a, b]] = src[[a, b]].mean(0)
    off = goal - src
    smooth = RBFInterpolator(src[clean, :2], np.c_[src[clean, 2], off[clean]], smoothing=3e-5, neighbors=None)
    trend = smooth(np.nan_to_num(src[:, :2]))
    lips = [i for i in LIPS if ok[i]]
    src[lips, 2] = trend[lips, 0] + 0.002
    off[lips, 2] = trend[lips, 3]
    # A landmark that disagrees with all its neighbours is a bad ray.
    wild = np.linalg.norm(off - trend[:, 1:], axis=1) > 0.0045
    print(name, 'rejected', np.flatnonzero(wild & ok).tolist())
    ok &= ~wild
    goal = src + off
    head = np.zeros(len(v))
    for b, w in weights.items():
        top = b
        while top and top not in ('head', 'neck03', 'neck02', 'neck01'):
            top = bones[top]['parent']
        if top:
            for i, a in w:
                head[int(i)] += a * {'head': 1, 'neck03': 0.75, 'neck02': 0.4, 'neck01': 0.1}[top]
    head = np.clip(head, 0, 1)
    used = sorted({j for i in body for j in faces[i]})
    back = [i for i in used if head[i] > 0.02 and (v[i, 2] < 0.035 or v[i, 1] < 1.0 * bones['neck03']['head'][1])]
    ctrl = np.concatenate([src[ok], v[back][::9]])
    # The rest of the skull follows the change in width and height of the face.
    wide = np.ptp(goal[ok, 0]) / np.ptp(src[ok, 0])
    anchor = v[back][::9] * [0.5 * (wide - 1), 0, 0]
    warp = RBFInterpolator(ctrl, np.concatenate([off[ok], anchor]), smoothing=4e-6, kernel='thin_plate_spline')
    near = np.array([i for i in range(len(v)) if head[i] > 0.02 or v[i, 1] > bones['head']['head'][1]])
    out = v.copy()
    out[near] += warp(v[near]) * np.maximum(head[near], (v[near, 1] > bones['head']['head'][1]) * 1.0)[:, None]
    err = np.linalg.norm(src[ok] + warp(src[ok]) - goal[ok], axis=1)
    print(name, 'fit mm', err.mean() * 1000, err.max() * 1000, 'scale', s, 'width', wide)
    np.savez(work / f'{name}_fit.npz', v=out, s=s, r=r, t=t, goal=goal, photo=photo, head=head,
             eyes=np.array([e + warp(np.array([e]))[0] for e in eyes]))
    return out


if __name__ == '__main__':
    fit(sys.argv[1], sys.argv[2], sys.argv[3])
