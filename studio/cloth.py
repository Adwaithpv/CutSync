"""Cloth simulation. The body moves from its rest pose into the working pose
while the garment, cut a little larger than the body, falls and creases."""
import bpy
import numpy as np
from scipy.spatial.transform import Rotation as R

import bl


def part(a, t):
    return R.from_rotvec(R.from_matrix(a).as_rotvec() * t).as_matrix()


def follow(p, body, points):
    """Skin weights for loose points, taken from the closest body surface."""
    from scipy.spatial import cKDTree

    d, i = cKDTree(body).query(points, 8)
    w = 1 / (d + 0.004) ** 2
    return np.einsum('ij,ijb->ib', w / w.sum(1, keepdims=True), p['rig'].w[i])


def skin(rig, w, v, rot, pos):
    a = np.stack([rot[b] for b in rig.order])
    t = np.stack([pos[b] - rot[b] @ rig.bones[b]['head'] for b in rig.order])
    return np.einsum('vb,bij,vj->vi', w, a, v, optimize=True) + w @ t


def moves(p, count=10, extra=None):
    """Body vertices on the way from rest to the pose in p. extra is an
    optional (weights, rest points) pair that is carried along."""
    rig, turn = p['rig'], p['root'][0]
    out, more = [], []
    for t in np.linspace(0, 1, count):
        t = t * t * (3 - 2 * t)
        local = {b: part(m, t) for b, m in p['local'].items()}
        arms = {b: turn @ part(turn.T @ p['rot'][b], t) for b in p['rot'] if b[:-2] in ('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist')}
        rot, pos = rig.solve(local, arms, p['root'])
        out.append(rig.skin(p['v'], rot, pos))
        if extra:
            more.append(skin(rig, *extra, rot, pos))
    return (out, more) if extra else out


def moving(ob, shapes, last):
    ob.shape_key_add(name='Basis')
    for i, s in enumerate(shapes[1:], 1):
        k = ob.shape_key_add(name=str(i))
        k.data.foreach_set('co', bl.to_b(s).astype(np.float32).ravel())
    keys = ob.data.shape_keys
    span = last / (len(shapes) - 1)
    for i in range(1, len(shapes)):
        k = keys.key_blocks[str(i)]
        for f, val in (((i - 1) * span, 0), (i * span, 1), ((i + 1) * span, 0)):
            if i == len(shapes) - 1 and f > last:
                continue
            k.value = val
            k.keyframe_insert('value', frame=1 + f)
    action = ob.data.shape_keys.animation_data.action
    curves = action.fcurves if hasattr(action, 'fcurves') else action.layers[0].strips[0].channelbags[0].fcurves
    for c in curves:
        for q in c.keyframe_points:
            q.interpolation = 'LINEAR'


def collider(ob, outer=0.004, friction=12):
    ob.modifiers.new('Collision', 'COLLISION')
    ob.collision.thickness_outer = outer
    ob.collision.cloth_friction = friction


def run(ob, frames, pin=None, mass=0.25, stiff=18, bend=0.35, grow=0.0, quality=7, gap=0.004, itself=False, air=1.0, gravity=1.0):
    """pin is a weight per vertex. grow enlarges the rest shape so it creases."""
    m = ob.modifiers.new('Cloth', 'CLOTH')
    c = m.settings
    c.quality, c.mass, c.air_damping = quality, mass, air
    c.tension_stiffness = c.compression_stiffness = stiff
    c.shear_stiffness, c.bending_stiffness = stiff * 0.4, bend
    c.tension_damping = c.compression_damping = c.shear_damping = 8
    c.shrink_min = -grow
    c.effector_weights.gravity = gravity
    if pin is not None:
        g = ob.vertex_groups.new(name='pin')
        for i in np.flatnonzero(pin > 0):
            g.add([int(i)], float(pin[i]), 'REPLACE')
        c.vertex_group_mass = 'pin'
        c.pin_stiffness = 5
    k = m.collision_settings
    k.distance_min, k.collision_quality = gap, 3
    k.use_self_collision, k.self_distance_min = itself, 0.003
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    s = bpy.context.scene
    s.frame_start, s.frame_end = 1, frames
    for f in range(1, frames + 1):
        s.frame_set(f)
    return bl.coords(ob, True)
