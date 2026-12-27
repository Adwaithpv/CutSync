"""Monty in his working pose: arms raised, fingers in the shears and on the comb."""
import json
import sys
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation as R

import bl
import human
import pose

# Joint positions in millimetres in the frame of each hand. The shears and
# comb keep the exact places that the haircut choreography already uses.
CA = -0.72
def on_comb(u, h, z):
    return [95 + u * np.cos(CA) - h * np.sin(CA), -50 + u * np.sin(CA) + h * np.cos(CA), z]


GRIP = {
    'R': {
        1: [[32, 20, -4], [52, 32, -19], [82, 28, -33], [108, 6, -12]],
        2: [[80, 26, 11], [114, 32, 15], [134, 35, 0], [136, 30, -20]],
        3: [[80, 8, 14], [111, 10, 22], [133, 13, 7], [133, 10, -16]],
        4: [[74, -11, 12], [108, -12, 16], [131, -11, 3], [133, -11, -24]],
        5: [[66, -26, 5], [95, -28, 5], [111, -29, -5], [120, -29, -18]],
    },
    'L': {
        1: [[26, -4, 14], on_comb(-63, -3, 23), on_comb(-41, -14, 27), on_comb(5, -7, 13)],
        2: [[60, 0, 24], on_comb(-21, 22, 22), on_comb(11, 24, 14), on_comb(45, 13, 2)],
        3: [on_comb(-28, 28, 3), on_comb(6, 25, -7), on_comb(21, 7, -16), on_comb(13, -10, -12)],
        4: [on_comb(-36, 30, -16), on_comb(-10, 19, -26), on_comb(-6, 1, -23), on_comb(-13, -11, -12)],
        5: [on_comb(-50, 29, -30), on_comb(-34, 13, -31), on_comb(-32, -2, -21), on_comb(-39, -11, -10)],
    },
}
YAW = 0.48


def work_pose(work):
    work = Path(work)
    d = np.load(work / 'monty_fit.npz')
    v = d['v']
    bones, weights = human.skeleton(v)
    rig = pose.Rig(bones, weights, len(v))
    tools = json.load(open(Path(__file__).parent / 'tools.json'))
    ax = lambda *r: R.from_rotvec(r).as_matrix()
    local = {
        'spine03': ax(0.06, 0, 0), 'spine02': ax(0.05, 0.02, 0),
        'neck01': ax(0.05, 0, 0), 'neck03': ax(0.06, 0, 0), 'head': ax(0.05, 0, 0),
        'clavicle.R': ax(0, 0, 0) @ R.from_euler('yz', [0.2, -0.2]).as_matrix(),
        'shoulder01.R': R.from_euler('yz', [0.12, -0.12]).as_matrix(),
        'clavicle.L': R.from_euler('yz', [-0.18, 0.12]).as_matrix(),
        'shoulder01.L': R.from_euler('yz', [-0.1, 0.05]).as_matrix(),
    }
    shifts = {}
    for s in 'RL':
        g = {f: (np.array(p) / 1000) for f, p in GRIP[s].items()}
        fingers, shifts[s] = pose.grip(rig, s, g)
        local.update(fingers)
    turn = ax(0, YAW, 0)
    root = (turn, np.array([-0.325, 0, -0.195]))
    rot, pos = rig.solve(local, root=root)
    fixed, joints = {}, {}
    for s, name, pole in (('R', 'Scissor grip', (-0.37, -1, 0.78)), ('L', 'Comb grip', (0.15, -1, 0.35))):
        hand = R.from_quat(tools[name]['q']).as_matrix()
        at = np.array(tools[name]['p']) + hand @ shifts[s]
        f, joints[s] = pose.arm(rig, rot, pos, s, at, hand, np.array(pole))
        joints[s]['hand'] = hand
        joints[s]['tool'] = joints[s]['wrist'] - hand @ shifts[s]
        fixed.update(f)
    rot, pos = rig.solve(local, fixed, root)
    return dict(v=v, rig=rig, rot=rot, pos=pos, posed=rig.skin(v, rot, pos), joints=joints, tools=tools, eyes=d['eyes'], local=local, root=root)


def add_tools(p, mat):
    for k, t in p['tools'].items():
        if 'pts' not in t:
            continue
        s = 'R' if 'Sciss' in t['hand'] else 'L'
        j = p['joints'][s]
        bl.mesh(k, np.array(t['pts']) @ j['hand'].T + j['tool'], np.array(t['idx']).reshape(-1, 3), None, mat)


if __name__ == '__main__':
    work = sys.argv[1]
    p = work_pose(work)
    _, uv, faces, fuv, group = human.base()
    bl.reset()
    bl.world(strength=0.5)
    bl.light((-0.8, 0.8, 1), 2.6)
    o = bl.mesh('b', p['posed'], [f for f, g in zip(faces, group) if g == 'body'], None, bl.mat('s', (0.45, 0.2, 0.1)))
    bl.apply(o, 'SUBSURF', levels=1)
    add_tools(p, bl.mat('steel', (0.6, 0.6, 0.6), 0.3, 1))
    import bpy

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.1, location=bl.to_b([0.24, 1.383, 0.02]))
    r, l = p['joints']['R']['wrist'], p['joints']['L']['wrist']
    n = int(sys.argv[2]) if len(sys.argv) > 2 else -1
    views = [((0, 1.45, 3.15), (-0.1, 1.35, 0), 25), (r + [0.05, 0.05, 0.5], r + [0.1, 0, 0], 28), (l + [0.2, 0.3, 0.5], l + [0.06, 0, 0], 28), (r + [0.35, -0.35, 0.3], r + [0.1, 0, 0], 28)]
    for i, (e, a, f) in enumerate(views):
        bl.shot(f'{work}/m{i}.png', np.array(e), np.array(a), (600, 600), fov=f, samples=6)
