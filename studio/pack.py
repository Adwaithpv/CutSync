"""Collect the simulated parts, bake contact shadows and write one GLB each."""
import sys
import time

import bpy
import cv2
import numpy as np
from scipy.spatial.transform import Rotation as R

import bl
import cloth
import face
import human
from glb import Glb
from outfit import grid
from skin import head_faces, triangles, normals

OUT = str(__import__('pathlib').Path(__file__).parents[1] / 'public/salon/cast')


def cloth_step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tris(faces):
    out = []
    for f in faces:
        f = list(map(int, f))
        out.append(f[:3])
        if len(f) == 4:
            out.append([f[0], f[2], f[3]])
    return np.array(out)


def normal_of(v, t):
    n = np.zeros_like(v, dtype=float)
    c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3):
        np.add.at(n, t[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def fibre_uv(rest, scale=1.0):
    """Metres in the plane of the cloth, close enough for a weave."""
    return np.stack([rest[:, 0] + 0.62 * rest[:, 2], rest[:, 1] + 0.21 * rest[:, 2]], 1) * scale


def bake(objects, samples=20, distance=0.16):
    """Ambient occlusion for every vertex, traced against the whole figure."""
    s = bpy.context.scene
    s.cycles.samples = samples
    s.world.light_settings.distance = distance
    s.render.bake.target = 'VERTEX_COLORS'
    out = {}
    for name, ob in objects.items():
        a = ob.data.color_attributes.new(name='ao', type='FLOAT_COLOR', domain='POINT')
        ob.data.color_attributes.active_color = a
        if not ob.data.materials:
            ob.data.materials.append(bl.mat('m'))
        bl.select(ob)
        bpy.ops.object.bake(type='AO')
        c = np.empty(len(ob.data.vertices) * 4, np.float32)
        a.data.foreach_get('color', c)
        out[name] = c.reshape(-1, 4)[:, 0].copy()
        # Loose cloth is a single layer. Keep the side that faces the room.
        if name not in ('arms', 'head', 'shirt'):
            ob.data.flip_normals()
            bpy.ops.object.bake(type='AO')
            a.data.foreach_get('color', c)
            out[name] = np.maximum(out[name], c.reshape(-1, 4)[:, 0])
        # Few rays are enough once neighbours share them.
        e = np.array([list(k.vertices) for k in ob.data.edges])
        for _ in range(3):
            total, n = out[name].copy(), np.ones(len(c) // 4)
            for i, j in ((0, 1), (1, 0)):
                np.add.at(total, e[:, i], out[name][e[:, j]])
                np.add.at(n, e[:, i], 1)
            out[name] = total / n
    return out


def reduce(rig, w, table):
    """Sum the weights of the full skeleton into the joints kept for the web."""
    names = list(table)
    out = np.zeros((len(w), len(names)), np.float32)
    for i, b in enumerate(rig.order):
        k = b
        while k is not None:
            hit = [n for n in names if k in table[n]]
            if hit:
                break
            k = rig.bones[k]['parent']
        out[:, names.index(hit[0]) if k else 0] += w[:, i]
    return out


def split_uv(pos, tri, corner, *per_vertex):
    """Duplicate vertices along texture seams."""
    key = np.concatenate([tri.reshape(-1, 1), np.round(corner.reshape(-1, 2) * 8192).astype(int)], 1)
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return u[:, 0], corner.reshape(-1, 2)[first], inv.reshape(-1, 3)


def strands(g, h, move, name='hair'):
    pts = np.concatenate([h['pts'], h['fpts']])
    shade = np.concatenate([h['shade'], h['fshade']])
    tone = np.concatenate([h['tone'], h['ftone']])
    kind = np.r_[np.zeros(len(h['pts'])), np.ones(len(h['fpts']))]
    kind[len(kind) - int(h['lashes']):] = 0.5
    q = move(pts.reshape(-1, 3))
    unit = 0.25
    raw = np.round(np.clip(q / unit, -1, 1) * 32767).astype(np.int16)
    n = pts.shape[1]
    col = np.stack([shade.ravel(), np.repeat(tone / 2, n), np.repeat(kind, n)], 1)
    g.mesh(name, 'hair', raw, color=col, points=True, extras=dict(points=n, unit=unit, strands=len(h['pts'])))


def save_textures(name, work):
    skin = cv2.imread(f'{work}/{name}_skin.png')
    cv2.imwrite(f'{OUT}/{name}-skin.webp', skin, [cv2.IMWRITE_WEBP_QUALITY, 88])
    relief = cv2.imread(f'{work}/{name}_relief.png', 0)
    cv2.imwrite(f'{OUT}/{name}-relief.webp', cv2.resize(relief, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 80])


def head_part(name, work, p):
    fit, head = np.load(f'{work}/{name}_fit.npz'), np.load(f'{work}/{name}_head.npz')
    base, eyes, morphs = face.expressions(fit, head)
    rig = p['rig']
    w = cloth.follow(p, p['v'][:13380], base)
    posed = cloth.skin(rig, w, base, p['rot'], p['pos'])
    a = np.stack([p['rot'][b] for b in rig.order])
    turn = np.einsum('vb,bij->vij', w, a)
    morphs = {k: np.einsum('vij,vj->vi', turn, d) for k, d in morphs.items()}
    hr, hp, hb = p['rot']['head'], p['pos']['head'], rig.bones['head']['head']
    move = lambda q: (q - hb) @ hr.T  # rest space to the frame of the head joint
    return dict(pos=posed, w=w, morphs=morphs, eyes=move(eyes), move=move, head=head, turn=hr, joint=hp)


def monty(work):
    import monty as m

    t0 = time.time()
    p = m.work_pose(work)
    rig = p['rig']
    h = head_part('monty', work, p)
    table = {
        'body': {'root'}, 'neck': {'neck02'}, 'head': {'head'},
        **{k: v for s in 'RL' for k, v in {
            s + '_upper': {'upperarm01.' + s}, s + '_lower': {'lowerarm01.' + s}, s + '_twist': {'lowerarm02.' + s}, s + '_hand': {'wrist.' + s},
            s + '_thumb1': {f'finger1-1.{s}'}, s + '_thumb2': {f'finger1-2.{s}'}, s + '_thumb3': {f'finger1-3.{s}'}, s + '_index': {f'finger2-1.{s}'}, s + '_little': {f'finger5-1.{s}'}}.items()},
    }
    P = p['pos']
    parent = {'neck': 'body', 'head': 'neck', '_upper': 'body', '_lower': '_upper', '_twist': '_lower', '_hand': '_twist', '_thumb1': '_hand', '_thumb2': '_thumb1', '_thumb3': '_thumb2', '_index': '_hand', '_little': '_hand'}
    g = Glb()
    joints = {}
    for n, b in table.items():
        k = n[1:] if n[1:] in parent else n
        q = parent.get(k)
        q = (n[0] + q if q and q[0] == '_' else q)
        joints[n] = (q, P[next(iter(b))] if n != 'body' else np.array([P['root'][0], 0, P['root'][2]]))
    skin = g.skeleton(joints)
    _, uv, faces, fuv, group = human.base()
    body = [f for f, k in zip(faces, group) if k == 'body']
    red = reduce(rig, rig.w, table)
    armj = [i for i, n in enumerate(table) if n[1] == '_']
    aw = red[:, armj].sum(1)
    # Forearms and hands, subdivided together with their weights.
    along = {}
    for s in 'RL':
        a, e = rig.bones['upperarm01.' + s]['head'], rig.bones['lowerarm01.' + s]['head']
        along[s] = (p['v'] - a) @ (e - a) / ((e - a) @ (e - a))
    arm = [f for f in body if aw[f].min() > 0.9 and along['L' if p['v'][f[0], 0] > 0 else 'R'][f].min() > 0.55]
    used = sorted({i for f in arm for i in f})
    mp = {j: k for k, j in enumerate(used)}
    bl.reset()
    ob = bl.mesh('arms', p['posed'][used], [[mp[i] for i in f] for f in arm])
    for k, n in enumerate(table):
        vg = ob.vertex_groups.new(name=n)
        for i in used:
            if red[i, k] > 0.002:
                vg.add([mp[i]], float(red[i, k]), 'REPLACE')
    bl.apply(ob, 'SUBSURF', levels=1)
    av, (at, _) = bl.coords(ob), triangles(ob)
    awt = np.zeros((len(av), len(table)), np.float32)
    for i, q in enumerate(ob.data.vertices):
        for e in q.groups:
            awt[i, e.group] = e.weight
    tint = arm_colour(p, av)
    sh, o = np.load(work + '/shirt.npz'), np.load(work + '/outfit.npz')
    world = lambda q: q.reshape(-1, 3) @ o['turn'].T + o['org']
    parts = {'arms': (av, at), 'head': (h['pos'], h['head']['tri'])}
    # Press the fine crumple out of the cotton, the folds stay.
    from shirt import relax

    f = sh['f']
    e = np.unique(np.sort(np.concatenate([f[:, [k, (k + 1) % 4]] for k in range(4)]), 1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    sleeve = cloth_step(0.14, 0.18, np.abs(sh['start'][:, 0]))[:, None]
    parts['shirt'] = (relax(sh['v'].astype(float), e, 0.3 + 0.5 * sleeve, 10), tris(f))
    extra = {}
    for k in o.files:
        if k.startswith('g_'):
            v, f = grid(o[k])
            parts[k[2:]] = (world(v), tris(f))
            r, c = o[k].shape[:2]
            extra[k[2:]] = np.stack(np.meshgrid(np.linspace(0, 1, c), np.linspace(0, 1, r)), -1).reshape(-1, 2)
    parts['trousers'] = (o['trousers'].astype(float), tris(o['trouserf']))
    cuffs(parts, extra, sh, rig, p)
    for x in list(bpy.data.objects):
        bpy.data.objects.remove(x)
    obs = {k: bl.mesh(k, v, t) for k, (v, t) in parts.items()}
    hair_volume = np.load(f'{work}/monty_hair.npz')
    ao = bake(obs)
    print('baked', time.time() - t0)
    put(g, 'face', 'skin', h, ao['head'], reduce(rig, h['w'], table), skin)
    v, t = parts['arms']
    n = normal_of(v, t)
    g.mesh('arms', 'arms', v, t, n, fibre_uv(v), np.concatenate([tint[:, :3], ao['arms'][:, None]], 1), awt, skin)
    v, t = parts['shirt']
    g.mesh('shirt', 'cotton', v, t, normal_of(v, t), fibre_uv(sh['start']), ao['shirt'], reduce(rig, sh['w'], table), skin)
    groups = {'cotton': ['collar', 'stand', 'placket'], 'silk': ['bow_under-1', 'bow_under1', 'bow-1', 'bow1', 'knot'], 'denim': ['apron', 'belt', 'pocket', 'brace-1', 'brace1'],
              'terry': ['towel'], 'wool': ['trousers']}
    one = np.zeros((1, len(table)), np.float32)
    one[0, 0] = 1
    for matname, names in groups.items():
        V, T_, N, U, C, off = [], [], [], [], [], 0
        for k in names:
            v, t = parts[k]
            loc = (v - o['org']) @ o['turn']
            e = extra.get(k)
            col = np.repeat(ao[k][:, None], 3, 1)
            if matname == 'denim':
                # Worn, paler edges.
                edge = np.minimum(np.minimum(e[:, 0], 1 - e[:, 0]) * (0.6 if k in ('apron', 'pocket') else 0.034 if 'brace' not in k else 0.03), np.minimum(e[:, 1], 1 - e[:, 1]) * (0.75 if k == 'apron' else 0.15 if k == 'pocket' else 0.034))
                col = np.concatenate([col[:, :1], np.exp(-((edge / 0.006) ** 2))[:, None], np.zeros((len(v), 1))], 1)
            if matname == 'terry':
                col = np.concatenate([col[:, :1], e[:, 1:2], e[:, :1]], 1)
            V.append(v), T_.append(t + off), N.append(normal_of(v, t)), U.append(fibre_uv(loc)), C.append(col)
            off += len(v)
        V = np.concatenate(V)
        g.mesh(matname, matname, V, np.concatenate(T_), np.concatenate(N), np.concatenate(U), np.concatenate(C), np.repeat(one, len(V), 0), skin)
    for k in ('cuffR', 'cuffL'):
        v, t = parts[k]
        g.mesh(k, 'cotton', v, t, normal_of(v, t), extra[k], ao[k], reduce(rig, cloth.follow(dict(rig=rig), p['posed'], v), table), skin)
    strands(g, hair_volume, h['move'])
    js = p['joints']
    r6 = lambda a: np.round(np.asarray(a, float), 6).tolist()
    arms = {s: dict(shoulder=r6(js[s]['shoulder']), elbow=r6(js[s]['elbow']), wrist=r6(js[s]['wrist']), tool=r6((js[s]['tool'] - js[s]['wrist']) @ js[s]['hand']),
                    hand=r6(R.from_matrix(js[s]['hand']).as_quat())) for s in 'RL'}
    g.save(OUT + '/monty.glb', dict(tone=r6(h['head']['tone']), eyes=r6(h['eyes']), eyeRadius=face.RADIUS, eyeTurn=r6(R.from_matrix(h['turn']).as_quat()), arms=arms,
           buttons=r6(world(o['buttons'])), buckles=[r6(np.concatenate([world(b[:1]), b[1:] @ o['turn'].T])) for b in o['buckles'][1:]], front=r6(o['turn'][:, 2]),
           hairCentre=r6(h['move'](hair_volume['centre'][None])[0])))
    save_textures('monty', work)
    print('all', time.time() - t0)


def put(g, name, material, h, ao, w, skin):
    at, uv, tri = split_uv(h['pos'], h['head']['tri'], h['head']['uv'])
    n = normal_of(h['pos'], h['head']['tri'])
    g.mesh(name, material, h['pos'][at], tri, n[at], uv, ao[at], w[at], skin, {k: d[at] for k, d in h['morphs'].items()})


def arm_colour(p, v):
    """Warm knuckles, paler palms, tanned forearms and rosy nails. Linear RGB
    multipliers around the skin tone, packed around one half."""
    col = np.full((len(v), 3), 0.5)
    P = p['pos']
    for s in 'RL':
        hand = p['joints'][s]['hand']
        back = hand[:, 2] if s == 'R' else hand[:, 1]
        for f in range(1, 6):
            tip = p['rot'][f'finger{f}-3.{s}'] @ (p['rig'].bones[f'finger{f}-3.{s}']['tail'] - p['rig'].bones[f'finger{f}-3.{s}']['head']) + P[f'finger{f}-3.{s}']
            for j in (1, 2, 3):
                q = P[f'finger{f}-{j}.{s}']
                d = np.linalg.norm(v - q, axis=1)
                col += np.exp(-((d / 0.011) ** 2))[:, None] * [0.045, -0.045, -0.05]
            d = np.linalg.norm(v - tip, axis=1)
            col += np.exp(-((d / 0.012) ** 2))[:, None] * [0.06, -0.01, 0.01]
        e = np.linalg.norm(v - P['lowerarm01.' + s], axis=1)
        col += np.exp(-((e / 0.04) ** 2))[:, None] * [0.0, -0.04, -0.05]
        near = np.linalg.norm(v - P['wrist.' + s] - hand[:, 0] * 0.05, axis=1) < 0.09
        palm = np.clip(-((v - P['wrist.' + s]) @ back) / 0.02, 0, 1) * near
        col += palm[:, None] * [0.05, 0.05, 0.045]
    return np.clip(col, 0, 1)


def cuffs(parts, extra, sh, rig, p):
    """Sleeves rolled twice, built on the open ends of the simulated shirt."""
    v, f = sh['v'].astype(float), sh['f']
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]]), 1)
    u, c = np.unique(e, axis=0, return_counts=True)
    rim = np.unique(u[c == 1])
    for s, sgn in (('R', -1), ('L', 1)):
        r = v[rim[(sh['start'][rim, 0] * sgn > 0.17)]]
        a = p['joints'][s]['elbow'] - p['joints'][s]['shoulder']
        a /= np.linalg.norm(a)
        mid = r.mean(0)
        x = np.cross(a, [0, 0, 1.0])
        x /= np.linalg.norm(x)
        y = np.cross(a, x)
        th = np.arctan2((r - mid) @ y, (r - mid) @ x)
        rad = np.hypot((r - mid) @ y, (r - mid) @ x)
        order = np.argsort(th)
        t = np.linspace(-np.pi, np.pi, 73)
        rr = np.interp(t, th[order], rad[order], period=2 * np.pi)
        from scipy.ndimage import gaussian_filter1d

        rr = gaussian_filter1d(np.maximum(rr, 0.046), 5, mode='wrap')
        rr[-1] = rr[0]
        prof = [(0.006, -0.006), (0.0085, 0.0), (0.0075, 0.0055), (0.0, 0.0082), (-0.012, 0.0078), (-0.021, 0.0068), (-0.0235, 0.0062), (-0.025, 0.0092), (-0.032, 0.0098), (-0.046, 0.0085), (-0.052, 0.0062), (-0.053, 0.0005)]
        rows = []
        for k, (d, h) in enumerate(prof):
            wob = 0.0016 * np.sin(t * 5 + k * 0.5 + sgn) + 0.0011 * np.sin(t * 9 - k * 0.8)
            q = mid + np.cos(t)[:, None] * x * (rr + h + wob * (0 < k < 11))[:, None] + np.sin(t)[:, None] * y * (rr + h + wob * (0 < k < 11))[:, None] + a * (d + 0.0025 * np.sin(2 * t + k * 0.1) + 0.0015 * np.sin(5 * t))[:, None]
            rows.append(q)
        gr = np.stack(rows)
        q, fc = grid(gr)
        parts['cuff' + s] = (q, tris(fc))
        extra['cuff' + s] = np.stack(np.meshgrid(t * 0.055, [d for d, _ in prof]), -1).reshape(-1, 2)


def customer(work):
    import customer as c

    t0 = time.time()
    p = c.seated(work)
    rig = p['rig']
    h = head_part('customer', work, p)
    table = {'body': {'root'}, 'neck': {'neck02'}, 'head': {'head'}}
    P = p['pos']
    g = Glb()
    skin = g.skeleton({'body': (None, np.zeros(3)), 'neck': ('body', P['neck02']), 'head': ('neck', P['head'])})
    o = np.load(work + '/customer_outfit.npz')
    cape, band, strip = o['cape'], o['band'], o['strip']
    parts = {'head': (h['pos'], h['head']['tri'])}
    for k, q in (('cape', cape), ('band', band), ('strip', strip)):
        v, f = grid(q.astype(float), True)
        parts[k] = (v, tris(f))
    bl.reset()
    obs = {k: bl.mesh(k, v, t) for k, (v, t) in parts.items()}
    ao = bake(obs)
    print('baked', time.time() - t0)
    put(g, 'face', 'skin', h, ao['head'], reduce(rig, h['w'], table), skin)
    v, t = parts['cape']
    g.mesh('cape', 'linen', v, t, normal_of(v, t), o['flat'].reshape(-1, 2), ao['cape'])
    for k in ('band', 'strip'):
        v, t = parts[k]
        r, n = o[k].shape[:2]
        # Close the texture seam by mirroring at the nape.
        a = np.abs(np.linspace(-np.pi, np.pi, n, endpoint=False)) * 0.065
        u = np.stack(np.meshgrid(a, np.linspace(0, 0.04, r)), -1).reshape(-1, 2)
        g.mesh(k, k, v, t, normal_of(v, t), u, ao[k])
    hair = np.load(f'{work}/customer_hair.npz')
    strands(g, hair, h['move'])
    r6 = lambda a: np.round(np.asarray(a, float), 6).tolist()
    g.save(OUT + '/customer.glb', dict(tone=r6(h['head']['tone']), eyes=r6(h['eyes']), eyeRadius=face.RADIUS, eyeTurn=r6(R.from_matrix(h['turn']).as_quat()), pivot=c.HEAD.tolist(),
           hairCentre=r6(h['move'](hair['centre'][None])[0])))
    save_textures('customer', work)
    print('all', time.time() - t0)


if __name__ == '__main__':
    __import__('os').makedirs(OUT, exist_ok=True)
    globals()[sys.argv[1]](sys.argv[2])
