"""A compact binary glTF writer for rigged meshes with morph targets."""
import json
import struct
import subprocess
from pathlib import Path

import numpy as np

KIND = {np.dtype('float32'): 5126, np.dtype('uint32'): 5125, np.dtype('uint16'): 5123, np.dtype('int16'): 5122, np.dtype('uint8'): 5121, np.dtype('int8'): 5120}
NAMES = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}


def snap(a, steps):
    """Drop digits nobody can see, so that the file packs tightly."""
    return (np.round(a * steps) / steps).astype(np.float32)


class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.j = dict(asset=dict(version='2.0', generator='CutSync studio'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[],
                      accessors=[], bufferViews=[], materials=[], extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
        self.mats = {}

    def acc(self, a, normalized=False, target=None, bounds=False):
        a = np.ascontiguousarray(a)
        if a.ndim == 1:
            a = a[:, None]
        n, k = a.shape
        size = a.dtype.itemsize * k
        stride = (size + 3) // 4 * 4
        view = dict(buffer=0, byteOffset=len(self.bin))
        if stride != size and target != 34963:
            raw = np.zeros((n, stride), np.uint8)
            raw[:, :size] = a.view(np.uint8).reshape(n, size)
            data = raw.tobytes()
            view['byteStride'] = stride
        else:
            data = a.tobytes()
        view['byteLength'] = len(data)
        if target:
            view['target'] = target
        self.bin += data + b'\0' * (-len(data) % 4)
        self.j['bufferViews'].append(view)
        if target == 34962:
            view['byteStride'] = stride
        out = dict(bufferView=len(self.j['bufferViews']) - 1, componentType=KIND[a.dtype], count=n, type=NAMES[k])
        if normalized:
            out['normalized'] = True
        if bounds:
            out['min'], out['max'] = a.min(0).tolist(), a.max(0).tolist()
        self.j['accessors'].append(out)
        return len(self.j['accessors']) - 1

    def material(self, name):
        if name not in self.mats:
            self.mats[name] = len(self.mats)
            self.j['materials'].append(dict(name=name))
        return self.mats[name]

    def node(self, **k):
        self.j['nodes'].append(k)
        return len(self.j['nodes']) - 1

    def root(self, i):
        self.j['scenes'][0]['nodes'].append(i)

    def skeleton(self, joints):
        """joints: name to (parent, position). Returns the skin index."""
        ids = {}
        for name, (parent, pos) in joints.items():
            rel = np.asarray(pos) - (np.asarray(joints[parent][1]) if parent else 0)
            ids[name] = self.node(name=name, translation=[round(float(x), 6) for x in rel])
            if parent:
                self.j['nodes'][ids[parent]].setdefault('children', []).append(ids[name])
            else:
                self.root(ids[name])
        inv = np.tile(np.eye(4, dtype=np.float32), (len(joints), 1, 1))
        for k, (_, pos) in enumerate(joints.values()):
            inv[k, 3, :3] = -np.asarray(pos)
        self.j.setdefault('skins', []).append(dict(joints=list(ids.values()), inverseBindMatrices=self.acc(inv.reshape(-1, 16))))
        return len(self.j['skins']) - 1

    def mesh(self, name, material, pos, tri=None, normal=None, uv=None, color=None, weights=None, skin=None, morphs=None, points=False, extras=None):
        at = {}
        if points:
            at['POSITION'] = self.acc(pos, True, 34962, True)
        else:
            at['POSITION'] = self.acc(snap(pos, 32768), target=34962, bounds=True)
        if normal is not None:
            at['NORMAL'] = self.acc(np.round(np.clip(normal, -1, 1) * 127).astype(np.int8), True, 34962)
        if uv is not None:
            at['TEXCOORD_0'] = self.acc(snap(uv, 8192), target=34962)
        if color is not None:
            c = np.clip(color, 0, 1)
            if c.ndim == 1:
                c = np.repeat(c[:, None], 3, 1)
            at['COLOR_0'] = self.acc(np.round(c * 255).astype(np.uint8), True, 34962)
        if weights is not None:
            top = np.argsort(-weights, 1)[:, :4]
            w = np.take_along_axis(weights, top, 1)
            if w.shape[1] < 4:
                pad = 4 - w.shape[1]
                w, top = np.pad(w, ((0, 0), (0, pad))), np.pad(top, ((0, 0), (0, pad)))
            w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
            q = np.round(w * 255).astype(int)
            q[:, 0] += 255 - q.sum(1)
            at['JOINTS_0'] = self.acc(np.where(q > 0, top, 0).astype(np.uint8), target=34962)
            at['WEIGHTS_0'] = self.acc(q.astype(np.uint8), True, 34962)
        prim = dict(attributes=at, material=self.material(material))
        if points:
            prim['mode'] = 0
        if tri is not None:
            t = np.asarray(tri).ravel()
            prim['indices'] = self.acc(t.astype(np.uint16 if len(pos) < 65535 else np.uint32), target=34963)
        mesh = dict(name=name, primitives=[prim])
        if morphs:
            prim['targets'] = [dict(POSITION=self.acc(np.round(d * 32767).astype(np.int16), True, 34962, True)) for d in morphs.values()]
            mesh['extras'] = dict(targetNames=list(morphs))
        self.j['meshes'].append(mesh)
        node = dict(name=name, mesh=len(self.j['meshes']) - 1)
        if skin is not None:
            node['skin'] = skin
        if extras:
            node['extras'] = extras
        self.root(self.node(**node))

    def save(self, path, extras=None):
        if extras:
            self.j['scenes'][0]['extras'] = extras
        self.j['buffers'] = [dict(byteLength=len(self.bin))]
        js = json.dumps(self.j, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(self.bin)))
            f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942) + self.bin)
        subprocess.run(['node', str(Path(__file__).parent / 'squeeze.mjs'), path], check=True)
        print(path, round((28 + len(js) + len(self.bin)) / 1e6, 2), 'MB')
