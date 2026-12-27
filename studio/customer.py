"""The customer: seated in the chair, arms on the rests, under a cotton cape."""
import sys
import time

import bpy
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as R

import bl
import cloth
import human
import pose
from outfit import Torso, grid, step

HEAD = np.array([0, 1.383, 0])  # pivot of the head in the frame of the chair


def seated(work):
    d = np.load(work + '/customer_fit.npz')
    v = d['v']
    bones, weights = human.skeleton(v)
    rig = pose.Rig(bones, weights, len(v))
    ax = lambda *r: R.from_rotvec(r).as_matrix()
    local = {'spine05': ax(-0.05, 0, 0), 'spine03': ax(-0.04, 0, 0), 'spine01': ax(0.04, 0, 0), 'neck01': ax(0.05, 0, 0)}
    for s, k in (('L', 1), ('R', -1)):
        local['upperleg01.' + s] = ax(-1.42, 0, 0) @ ax(0, k * 0.1, 0)
        local['lowerleg01.' + s] = ax(1.3, 0, 0)
        local['clavicle.' + s] = ax(0, 0, -k * 0.08)
    eyes = d['eyes'].mean(0)
    pivot = eyes - [0, 0.006, 0.08]
    rot, pos = rig.solve(local, root=(np.eye(3), np.zeros(3)))
    # Seat the body so that the head arrives at the pivot used by the scene.
    head = pos['head'] + rot['head'] @ (pivot - bones['head']['head'])
    root = (np.eye(3), HEAD - head)
    rot, pos = rig.solve(local, root=root)
    fixed = {}
    for s, k in (('L', 1), ('R', -1)):
        x = np.array([-k * 0.12, -0.02, 1.0])
        x /= np.linalg.norm(x)
        up = np.array([0, 1.0, 0])
        inn = np.cross(x, up) if s == 'L' else np.cross(up, x)
        hand = np.stack([x, up, inn], 1) if s == 'L' else np.stack([x, inn, up], 1)
        q, _ = np.linalg.qr(hand)
        hand = q * np.sign((q * hand).sum(0))
        f, _ = pose.arm(rig, rot, pos, s, np.array([k * 0.315, 0.935, 0.2]), hand, np.array([k * 0.6, -1, -0.7]))
        fixed.update(f)
    rot, pos = rig.solve(local, fixed, root)
    return dict(v=v, rig=rig, rot=rot, pos=pos, posed=rig.skin(v, rot, pos), root=root, pivot=pivot, local=local)


def main(work, frames):
    t0 = time.time()
    p = seated(work)
    _, uv, faces, fuv, group = human.base()
    body = [list(map(int, f)) for f, g in zip(faces, group) if g == 'body']
    T = Torso(dict(root=(np.eye(3), np.zeros(3))), p['posed'], body)
    n1, n2 = p['pos']['neck01'], p['pos']['neck02']
    print('neck', n1, n2, 'shoulder', p['pos']['upperarm01.L'], 'hip', p['pos']['root'], 'head', p['pos']['head'])
    N = 224
    ph = np.linspace(-np.pi, np.pi, N, endpoint=False)
    yb = n1[1] + 0.022 - 0.02 * np.cos(ph)
    o = lambda y: [0, y, n2[2] + 0.004]
    neck = np.array([T.out(o(y), [np.sin(a), 0, np.cos(a)], 0.25) for a, y in zip(ph, yb + 0.012)])
    neck = gaussian_filter1d(np.clip(neck, 0.045, 0.09), 6, mode='wrap')
    ring = lambda r, y: np.stack([r * np.sin(ph), y, o(0)[2] + r * np.cos(ph)], 1)
    strip = np.stack([ring(neck + h, yb + y) for y, h in ((0.0, 0.003), (0.012, 0.0032), (0.025, 0.0036), (0.0268, 0.0022), (0.02, 0.001))])
    band = np.stack([ring(neck + h, yb + y) for y, h in ((-0.024, 0.012), (-0.021, 0.0095), (-0.012, 0.0085), (0.0, 0.0078), (0.0125, 0.0075), (0.0148, 0.0062), (0.013, 0.0035), (0.004, 0.003))])

    M = 92
    t = np.linspace(0, 1, M)
    back = step(1.75, 2.75, np.abs(ph))
    reach = 0.8 * (1 - back) + 0.12 * back
    rr = (neck + 0.009)[None] + (t[:, None] ** 1.12) * reach[None]
    pleat = np.sin(ph * 31 + 1.7 * np.sin(ph * 3)) * (0.6 + 0.4 * np.sin(ph * 7 + 1))
    lift = 0.0085 * np.exp(-t[:, None] * 5.5) * np.minimum(1, t[:, None] * 16) * pleat[None] * (1 - 0.8 * back)
    y = (yb - 0.016)[None] - 0.05 * t[:, None] ** 0.8 * reach[None] + lift
    cape = np.stack([rr * np.sin(ph), y, o(0)[2] + rr * np.cos(ph)], -1)
    flat = np.stack([rr * np.sin(ph), rr * np.cos(ph)], -1)
    pin = np.zeros((M, N))
    pin[:2] = 1

    bl.reset()
    # Hands become one smooth block with the arm rests, so nothing snags.
    hand = p['rig'].w[:, [i for i, b in enumerate(p['rig'].order) if any(k in b for k in ('finger', 'metac', 'wrist'))]].sum(1)
    solid = bl.mesh('solid', p['posed'], [f for f in body if hand[f].max() < 0.5])
    cloth.collider(solid, 0.006, 8)
    boxes = [((0.33, 0.66, 0.1), (0.14, 0.5, 0.56)), ((-0.33, 0.66, 0.1), (0.14, 0.5, 0.56)), ((0.318, 0.9, 0.24), (0.095, 0.09, 0.24)), ((-0.318, 0.9, 0.24), (0.095, 0.09, 0.24)), ((0, 1.238, -0.18), (0.4, 0.2, 0.124)), ((0, 0.85, -0.21), (0.57, 0.5, 0.115))]
    for c, s in boxes:
        bpy.ops.mesh.primitive_cube_add(size=1, location=bl.to_b(c))
        b = bpy.context.object
        b.scale = (s[0], s[2], s[1])
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bl.apply(b, 'BEVEL', width=0.035, segments=4)
        cloth.collider(b, 0.004, 8)
    v, f = grid(cape, True)
    ob = bl.mesh('cape', v, f)
    out = cloth.run(ob, frames, pin.ravel(), grow=0.0, mass=0.32, stiff=16, bend=1.0, quality=5, gap=0.005, air=1.5)
    print('cape', time.time() - t0)
    np.savez(work + '/customer_outfit.npz', cape=out.reshape(M, N, 3), flat=flat, strip=strip, band=band)
    for x in list(bpy.data.objects):
        bpy.data.objects.remove(x)
    bl.world(strength=0.45)
    bl.light((-0.9, 0.8, 0.8), 2.8)
    cream, skin = bl.mat('c', (0.72, 0.62, 0.46), 0.9), bl.mat('s', (0.45, 0.2, 0.1))
    bl.mesh('b', p['posed'], body, None, skin)
    bl.mesh('cape', out, f, None, cream)
    for g in (strip, band):
        bl.mesh('n', *grid(g, True), None, cream)
    bl.shot(work + '/cape.png', (0, 1.45, 3.15), (0, 1.05, 0), (800, 800), fov=20, samples=8)
    bl.shot(work + '/cape2.png', (0.6, 1.6, 1.0), (0, 1.15, 0), (800, 800), fov=30, samples=8)
    print('all', time.time() - t0)


if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]))
