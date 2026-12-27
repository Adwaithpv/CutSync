"""Pose the fitted bodies, solving the arms and the grip of every finger."""
import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as R

unit = lambda a: a / np.linalg.norm(a)


def frame(x, up):
    x = unit(x)
    z = unit(np.cross(x, up))
    return np.stack([x, np.cross(z, x), z], 1)


def hand_frame(bones, s):
    """x runs to the knuckles. On the right hand z leaves the back and y points
    to the index finger. The left hand is drawn with y out of the back."""
    w = bones['wrist.' + s]['head']
    x = unit(bones[f'finger3-1.{s}']['head'] - w)
    y = bones[f'finger2-1.{s}']['head'] - bones[f'finger5-1.{s}']['head']
    y = unit(y - x * (x @ y))
    if s == 'L':
        return np.stack([x, np.cross(y, x), y], 1)
    return np.stack([x, y, np.cross(x, y)], 1)


class Rig:
    def __init__(self, bones, weights, count):
        self.bones = bones
        self.order = []
        while len(self.order) < len(bones):
            for b, k in bones.items():
                if b not in self.order and (k['parent'] is None or k['parent'] in self.order):
                    self.order.append(b)
        index = {b: i for i, b in enumerate(self.order)}
        self.w = np.zeros((count, len(self.order)), np.float32)
        for b, items in weights.items():
            for i, a in items:
                self.w[int(i), index[b]] += a
        total = self.w.sum(1, keepdims=True)
        self.w[total[:, 0] == 0, index['spine01']] = 1
        self.w /= self.w.sum(1, keepdims=True)

    def solve(self, local=None, fixed=None, root=None):
        """local: rotations about each joint. fixed: absolute rotations."""
        local, fixed = local or {}, fixed or {}
        rot, pos = {}, {}
        for b in self.order:
            k = self.bones[b]
            p = k['parent']
            if p is None:
                pr, pp, ph = (root[0], root[1], np.zeros(3)) if root else (np.eye(3), np.zeros(3), np.zeros(3))
            else:
                pr, pp, ph = rot[p], pos[p], self.bones[p]['head']
            pos[b] = pp + pr @ (k['head'] - ph)
            rot[b] = fixed[b] if b in fixed else pr @ local.get(b, np.eye(3))
        return rot, pos

    def skin(self, v, rot, pos):
        a = np.stack([rot[b] for b in self.order])
        t = np.stack([pos[b] - rot[b] @ self.bones[b]['head'] for b in self.order])
        m = np.einsum('vb,bij->vij', self.w, a)
        return np.einsum('vij,vj->vi', m, v) + self.w @ t


def arm(rig, rot, pos, s, wrist, hand, pole):
    """Two-bone solve. Returns absolute rotations for one arm."""
    j = lambda b: rig.bones[b + '.' + s]['head']
    a = pos['upperarm01.' + s]
    up, low = np.linalg.norm(j('lowerarm01') - j('upperarm01')), np.linalg.norm(j('wrist') - j('lowerarm01'))
    axis = wrist - a
    d = min(np.linalg.norm(axis), up + low - 0.002)
    if np.linalg.norm(axis) > d:
        print(s, 'short by mm', (np.linalg.norm(axis) - d) * 1000)
    axis = unit(axis)
    along = (up * up - low * low + d * d) / (2 * d)
    side = unit(pole - axis * (axis @ pole))
    elbow = a + axis * along + side * np.sqrt(max(0, up * up - along * along))
    end = a + axis * d
    n0 = np.cross(j('lowerarm01') - j('upperarm01'), j('wrist') - j('lowerarm01'))
    n1 = np.cross(elbow - a, end - elbow)
    r_up = frame(elbow - a, n1) @ frame(j('lowerarm01') - j('upperarm01'), n0).T
    r_low = frame(end - elbow, n1) @ frame(j('wrist') - j('lowerarm01'), n0).T
    r_hand = hand @ hand_frame(rig.bones, s).T
    axis = unit(end - elbow)
    q = R.from_matrix(r_hand @ r_low.T).as_quat()
    twist = 2 * np.arctan2(q[:3] @ axis, q[3])
    twist = (twist + np.pi) % (2 * np.pi) - np.pi
    spin = lambda k: R.from_rotvec(axis * twist * k).as_matrix()
    print(s, 'twist', round(np.degrees(twist)), 'elbow', elbow.round(3), 'wrist bend', round(np.degrees(np.arccos(np.clip(axis @ hand[:, 0], -1, 1)))))
    return {f'upperarm01.{s}': r_up, f'upperarm02.{s}': r_up, f'lowerarm01.{s}': spin(0.2) @ r_low,
            f'lowerarm02.{s}': spin(0.62) @ r_low, f'wrist.{s}': r_hand}, dict(shoulder=a, elbow=elbow, wrist=end)


def grip(rig, s, goals, weights=(0.35, 0.5, 0.5, 1.3)):
    """goals: finger number to [knuckle, middle, last joint, tip] in the hand frame (metres).
    Returns rotations local to each parent bone."""
    base = hand_frame(rig.bones, s)
    w = rig.bones['wrist.' + s]['head']
    loc = lambda p: base.T @ (p - w)
    out = {}
    back = np.array([0, 0, 1.0] if s == 'R' else [0, 1.0, 0])
    first = np.array([0, 1.0, 0] if s == 'R' else [0, 0, 1.0])
    # Slide the palm along the tool until the knuckles sit where they were drawn.
    shift = np.mean([goals[f][0] - loc(rig.bones[f'finger{f}-1.{s}']['head']) for f in (2, 3, 4, 5)], 0)
    print(s, 'palm moves mm', (shift * 1000).round(1))
    for f, goal in goals.items():
        names = [f'finger{f}-{i}.{s}' for i in (1, 2, 3)]
        h = [loc(rig.bones[n]['head']) for n in names] + [loc(rig.bones[names[2]]['tail'])]
        seg = [h[i + 1] - h[i] for i in range(3)]
        d = unit(h[3] - h[0])
        # Hinges run across the finger. The thumb folds across the palm.
        hinge = unit(np.cross(back, d)) if f != 1 else unit(np.cross(unit(h[2] - h[0]), unit(0.35 * np.array([1.0, 0, 0]) - 0.8 * first - 0.35 * back)))

        def points(q):
            a = R.from_rotvec(q[:3])
            b = a * R.from_rotvec(hinge * q[3])
            c = b * R.from_rotvec(hinge * q[4])
            p1 = h[0] + a.apply(seg[0])
            p2 = p1 + b.apply(seg[1])
            return (a, b, c), [h[0], p1, p2, p2 + c.apply(seg[2])]

        g = np.asarray(goal) - shift

        def cost(q):
            _, p = points(q)
            e = [(p[i] - g[i]) * weights[i] * 1000 for i in range(1, 4)]
            limit = [max(0, -q[3]) * 30, max(0, q[3] - 1.55) * 60, max(0, -q[4]) * 30, max(0, q[4] - 0.95) * 60]
            along = q[:3] @ d
            return np.concatenate([*e, limit, [along * 12], q * 0.5])

        best = min((least_squares(cost, x0) for x0 in ([0, 0, 0, 0.4, 0.3], [*(hinge * 0.8), 0.8, 0.5], [*(hinge * -0.3), 0.8, 0.5])), key=lambda r: r.cost)
        a, b, c = points(best.x)[0]
        print(s, 'finger', f, 'tip off mm', np.round(np.linalg.norm(points(best.x)[1][3] - g[3]) * 1000, 1), 'bend', np.degrees(best.x[3:]).round())
        world = lambda r: base @ r.as_matrix() @ base.T
        A, B, C = world(a), world(b), world(c)
        out[names[0]], out[names[1]], out[names[2]] = A, A.T @ B, B.T @ C
    return out, shift
