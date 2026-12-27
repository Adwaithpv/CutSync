"""Small helpers around Blender. Game data is Y up, Blender is Z up."""
import math

import bpy
import numpy as np


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    return s


def to_b(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def from_b(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def mesh(name, verts, faces, uv=None, material=None, smooth=True):
    """uv is one pair per face corner."""
    m = bpy.data.meshes.new(name)
    m.from_pydata(to_b(verts).tolist(), [], [list(map(int, f)) for f in faces])
    if uv is not None:
        layer = m.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    m.polygons.foreach_set('use_smooth', [smooth] * len(m.polygons))
    m.update()
    ob = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(ob)
    if material:
        m.materials.append(material)
    return ob


def coords(ob, evaluated=False):
    if evaluated:
        ob = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ob.data
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    return from_b(a.reshape(-1, 3))


def set_coords(ob, v):
    ob.data.vertices.foreach_set('co', to_b(v).astype(np.float32).ravel())
    ob.data.update()


def polys(ob):
    return [list(p.vertices) for p in ob.data.polygons]


def corner_uv(ob):
    a = np.empty(len(ob.data.loops) * 2, np.float32)
    ob.data.uv_layers.active.data.foreach_get('uv', a)
    return a.reshape(-1, 2)


def select(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def apply(ob, kind, **kw):
    select(ob)
    m = ob.modifiers.new(kind, kind)
    for k, v in kw.items():
        setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)


def mat(name, color=(0.5, 0.3, 0.2), rough=0.6, metal=0, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes['Principled BSDF']
    n.inputs['Base Color'].default_value = (*color, 1)
    n.inputs['Roughness'].default_value = rough
    n.inputs['Metallic'].default_value = metal
    if image:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = image if not isinstance(image, str) else bpy.data.images.load(image)
        m.node_tree.links.new(t.outputs['Color'], n.inputs['Base Color'])
    return m


def light(direction, energy, color=(1, 1, 1), angle=0.2):
    d = bpy.data.lights.new('sun', 'SUN')
    d.energy, d.color, d.angle = energy, color, angle
    o = bpy.data.objects.new('sun', d)
    from mathutils import Vector

    o.rotation_euler = Vector(to_b(direction)).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)


def world(color=(0.6, 0.62, 0.65), strength=0.6):
    n = bpy.context.scene.world.node_tree.nodes['Background']
    n.inputs[0].default_value = (*color, 1)
    n.inputs[1].default_value = strength


def shot(path, eye, at, size=(768, 768), ortho=None, fov=30, samples=24, clear=False):
    from mathutils import Vector

    s = bpy.context.scene
    c = bpy.data.cameras.new('c')
    o = bpy.data.objects.new('c', c)
    s.collection.objects.link(o)
    e, a = to_b(eye), to_b(at)
    o.location = e
    o.rotation_euler = Vector(e - a).to_track_quat('Z', 'Y').to_euler()
    if ortho:
        c.type, c.ortho_scale = 'ORTHO', ortho
    else:
        c.angle = math.radians(fov)
    c.clip_start = 0.01
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = size
    s.render.film_transparent = clear
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(o)
