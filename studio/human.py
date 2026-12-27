"""Reads the CC0 MakeHuman base mesh, its shape targets and its skeleton.

Everything is returned in metres with Y up and Z towards the viewer.
"""
import json
import os
from pathlib import Path

import numpy as np

DATA = Path(os.environ['MAKEHUMAN']) / 'makehuman/data'


def base():
    verts, uvs, faces, face_uv, group, name = [], [], [], [], [], ''
    for line in open(DATA / '3dobjs/base.obj'):
        p = line.split()
        if not p:
            continue
        if p[0] == 'v':
            verts.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt':
            uvs.append([float(x) for x in p[1:3]])
        elif p[0] == 'g':
            name = p[1]
        elif p[0] == 'f':
            ids = [q.split('/') for q in p[1:]]
            faces.append([int(q[0]) - 1 for q in ids])
            face_uv.append([int(q[1]) - 1 if len(q) > 1 and q[1] else 0 for q in ids])
            group.append(name)
    return np.array(verts), np.array(uvs), faces, face_uv, group


def target(v, name, amount):
    for line in open(DATA / 'targets' / (name + '.target')):
        p = line.split()
        if len(p) == 4 and p[0][0] != '#':
            v[int(p[0])] += amount * np.array([float(x) for x in p[1:]])


def person(age=0.0, muscle=0.5, weight=0.5, asian=0.35, height=0.0, extra=()):
    """age 0 is about 25 and 1 is about 70. muscle and weight run from 0 to 1."""
    v, *rest = base()
    v = v.copy()

    def split(x):
        return {'min': max(0, 1 - 2 * x), 'average': 1 - abs(2 * x - 1), 'max': max(0, 2 * x - 1)}

    for stage, a in (('young', 1 - age), ('old', age)):
        if not a:
            continue
        for race, r in (('caucasian', 1 - asian), ('asian', asian)):
            target(v, f'macrodetails/{race}-male-{stage}', a * r)
        for m, mw in split(muscle).items():
            for w, ww in split(weight).items():
                k = a * mw * ww
                if not k:
                    continue
                target(v, f'macrodetails/universal-male-{stage}-{m}muscle-{w}weight', k)
                if height:
                    side = 'maxheight' if height > 0 else 'minheight'
                    target(v, f'macrodetails/height/male-{stage}-{m}muscle-{w}weight-{side}', k * abs(height))
    for name, k in extra:
        target(v, name, k)
    v *= 0.1
    v[:, 1] -= v[:13380, 1].min()
    return v, *rest


def skeleton(v):
    """Joint positions, parents and vertex weights for the given body."""
    rig = json.load(open(DATA / 'rigs/default.mhskel'))
    joints = {k: v[ids].mean(0) for k, ids in rig['joints'].items()}
    bones = {
        k: dict(head=joints[b['head']], tail=joints[b['tail']], parent=b['parent'])
        for k, b in rig['bones'].items()
    }
    weights = json.load(open(DATA / 'rigs/default_weights.mhw'))['weights']
    return bones, weights
