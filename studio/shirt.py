"""The barber's cotton shirt: cut from the body, simulated, then saved."""
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import bl
import cloth
import human
import monty

def relax(q, e, w, rounds):
    """Taubin smoothing, which keeps the volume of the garment."""
    deg = np.bincount(e.ravel(), minlength=len(q))[:, None]
    q = q.astype(float)

    def mean(q):
        s = np.zeros_like(q)
        np.add.at(s, e[:, 0], q[e[:, 1]])
        np.add.at(s, e[:, 1], q[e[:, 0]])
        return s / deg

    for _ in range(rounds):
        q = q + 0.6 * w * (mean(q) - q)
        q = q - 0.45 * w * (mean(q) - q)
    return q


if __name__ == '__main__':
    work = sys.argv[1]
    t0 = time.time()
    p = monty.work_pose(work)
    _, uv, faces, fuv, group = human.base()
    body = [f for f, g in zip(faces, group) if g == 'body']
    v = p['v']
    b = p['rig'].bones
    print('collar', b['neck01']['head'], b['neck02']['head'], 'hip', b['root']['head'])
    keep = []
    for f in body:
        c = v[f].mean(0)
        s = 'L' if c[0] > 0 else 'R'
        a, e = b['upperarm01.' + s]['head'], b['lowerarm01.' + s]['head']
        t = (c - a) @ (e - a) / ((e - a) @ (e - a))
        neck = b['neck01']['head'] + [0, 0.012, 0]
        slope = 0.35 * (c[2] - neck[2])
        if c[1] > neck[1] - slope and abs(c[0]) < 0.12:
            continue
        if abs(c[0]) > 0.16 and t > 0.9:
            continue
        if c[1] < b['root']['head'][1] - 0.02:
            continue
        keep.append(f)
    used = sorted({i for f in keep for i in f})
    m = {j: k for k, j in enumerate(used)}
    bl.reset()
    # Start the cut on the first body pose, relaxed so no anatomy shows through.
    ob = bl.mesh('shirt', v[used], [[m[i] for i in f] for f in keep], None)
    bl.apply(ob, 'SMOOTH', factor=0.6, iterations=12)
    bl.apply(ob, 'SUBSURF', levels=2)
    q = bl.coords(ob)
    n = np.empty(len(q) * 3, np.float32)
    ob.data.vertices.foreach_get('normal', n)
    n = bl.from_b(n.reshape(-1, 3))
    flat = q.copy()
    sleeve = np.clip((np.abs(flat[:, 0]) - 0.17) / 0.05, 0, 1)
    q = q + n * (0.021 * (1 - sleeve) + 0.017 * sleeve)[:, None]
    hip, top = b['root']['head'][1], b['neck01']['head'][1]
    pin = np.zeros(len(q))
    pin[flat[:, 1] < hip + 0.02] = 1
    pin[(np.abs(flat[:, 0]) < 0.1) & (flat[:, 1] > top - 0.02 - 0.35 * flat[:, 2])] = 0.9
    for side, sgn in (('L', 1), ('R', -1)):
        a, e = b['upperarm01.' + side]['head'], b['lowerarm01.' + side]['head']
        t = (flat - a) @ (e - a) / ((e - a) @ (e - a))
        cuff = (flat[:, 0] * sgn > 0.16) & (t > 0.8)
        pin[cuff] = np.maximum(pin[cuff], 0.7)
    w = cloth.follow(p, v[:13380], q)
    # Cut for the working pose, so that nothing is squeezed over the shoulders.
    rot, pos = p['rot'], p['pos']
    q = cloth.skin(p['rig'], w, q, rot, pos)
    e = np.array([list(k.vertices) for k in ob.data.edges])
    q = relax(q, e, np.ones((len(q), 1)) * 0.7, 26)
    tree = BVHTree.FromPolygons([Vector(x) for x in p['posed']], body)
    for _ in range(3):
        for i, x in enumerate(q):
            at, n, _, d = tree.find_nearest(Vector(x))
            inside = (Vector(x) - at).dot(n) < 0
            if inside or d < 0.011:
                q[i] = np.array(at + n * 0.0125)
        q = relax(q, e, np.ones((len(q), 1)) * 0.5, 3)
    bl.set_coords(ob, q)
    low = p['rig'].w[:, [i for i, n in enumerate(p['rig'].order) if any(k in n for k in ('lowerarm', 'finger', 'metac', 'wrist'))]].sum(1)
    bodyob = bl.mesh('body', p['posed'], [f for f in body if low[f].max() < 0.75])
    cloth.collider(bodyob, 0.005)
    print('verts', len(q), 'setup', time.time() - t0)
    out = cloth.run(ob, int(sys.argv[2]), pin, grow=0.045, mass=0.22, stiff=15, bend=0.55, quality=5)
    print('sim', time.time() - t0)
    np.savez(work + '/shirt.npz', v=out, start=flat, f=np.array(bl.polys(ob)), pin=pin, w=w)
    bl.world(strength=0.45)
    bl.light((-0.9, 0.8, 0.8), 2.8)
    s = bl.mesh('done', out, bl.polys(ob), None, bl.mat('c', (0.75, 0.68, 0.55), 0.9))
    bpy.data.objects.remove(ob)
    body2 = bl.mesh('b2', p['posed'], body, None, bl.mat('s', (0.45, 0.2, 0.1)))
    bpy.data.objects.remove(bodyob)
    bl.shot(work + '/shirt.png', (0, 1.45, 3.15), (-0.28, 1.3, 0), (900, 900), fov=22, samples=8)
