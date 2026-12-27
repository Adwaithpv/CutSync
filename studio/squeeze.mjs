// Losslessly packs every buffer view of a GLB with EXT_meshopt_compression.
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder } from 'meshoptimizer'

await MeshoptEncoder.ready
const path = process.argv[2]
const file = readFileSync(path)
const size = file.readUInt32LE(12)
const gltf = JSON.parse(file.subarray(20, 20 + size))
const bin = file.subarray(28 + size)
const EXT = 'EXT_meshopt_compression'
const parts = []
let at = 0
gltf.bufferViews.forEach((view, i) => {
  const { count, componentType } = gltf.accessors.find((a) => a.bufferView === i)
  const triangles = view.target === 34963
  const stride = triangles ? (componentType === 5125 ? 4 : 2) : view.byteLength / count
  const raw = new Uint8Array(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength))
  const mode = triangles ? 'TRIANGLES' : 'ATTRIBUTES'
  const packed = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode)
  view.buffer = 1
  view.extensions = {
    [EXT]: { buffer: 0, byteOffset: at, byteLength: packed.length, byteStride: stride, count, mode },
  }
  const pad = -packed.length & 3
  parts.push(packed, new Uint8Array(pad))
  at += packed.length + pad
})
gltf.buffers = [
  { byteLength: at },
  { byteLength: bin.length, extensions: { [EXT]: { fallback: true } } },
]
for (const k of ['extensionsUsed', 'extensionsRequired']) gltf[k].push(EXT)
let json = Buffer.from(JSON.stringify(gltf))
json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)])
const head = Buffer.alloc(20)
head.write('glTF')
;[2, 28 + json.length + at, json.length, 0x4e4f534a].forEach((n, i) => head.writeUInt32LE(n, 4 + i * 4))
const mid = Buffer.alloc(8)
mid.writeUInt32LE(at)
mid.writeUInt32LE(0x004e4942, 4)
writeFileSync(path, Buffer.concat([head, json, mid, ...parts]))
console.log('packed', path, ((28 + json.length + at) / 1e6).toFixed(2), 'MB')
