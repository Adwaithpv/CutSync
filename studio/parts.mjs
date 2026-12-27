// Unpacks the figures for the tailor: node parts.mjs work
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Vector3 } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const work = process.argv[2]
await mkdir(work, { recursive: true })
for (const [figure, name] of [
  ['customer', 'face'],
  ['monty', 'arms'],
]) {
  const file = await readFile(new URL(`../public/salon/cast/${figure}.glb`, import.meta.url))
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '')
  scene.updateMatrixWorld(true)
  const mesh = scene.getObjectByName(name)
  const { position, color, uv, skinIndex, skinWeight } = mesh.geometry.attributes
  const save = (kind, data) => writeFile(join(work, `${name}.${kind}`), data)
  const all = (a, Kind) =>
    Kind.from({ length: a.count * a.itemSize }, (_, i) =>
      a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize),
    )
  const at = new Float32Array(position.count * 3)
  const v = new Vector3()
  for (let i = 0; i < position.count; i++)
    mesh
      .getVertexPosition(i, v)
      .applyMatrix4(mesh.matrixWorld)
      .toArray(at, i * 3)
  await save('pos', at)
  await save('col', all(color, Float32Array))
  await save('uv', all(uv, Float32Array))
  await save('idx', Uint32Array.from(mesh.geometry.index.array))
  await save('jnt', all(skinIndex, Uint32Array))
  await save('wgt', all(skinWeight, Float32Array))
  const bones = mesh.skeleton.bones.map((b) => [b.name, b.getWorldPosition(new Vector3()).toArray()])
  await save('bones.json', JSON.stringify(bones))
}
