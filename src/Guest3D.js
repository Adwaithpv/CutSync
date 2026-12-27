import * as T from 'three'
import { fabric, swatch } from './Fabric3D'
import { fleshMaterial } from './Flesh3D'
import { asset } from './runtime'
import { makeBones, readBody } from './shop/body'

export async function loadBody() {
  const response = await fetch(asset('salon/cast/customer-body.bin'))
  if (!response.ok) throw new Error('The customer has nothing to wear')
  const plain = response.body.pipeThrough(new DecompressionStream('gzip'))
  return readBody(await new Response(plain).arrayBuffer())
}

export function dressGuest(guest, body) {
  const [skinMap, skinRelief] = swatch('skin')
  const plain = (color, roughness, more) =>
    new T.MeshPhysicalMaterial({ color, roughness, vertexColors: true, ...more })
  const cloth = {
    shirt: fabric('cotton', { color: 0x5f8ba3 }),
    trousers: fabric('cotton', { color: 0xa08a66 }),
    trim: plain(0xf3e2c4, 0.32, { clearcoat: 0.6 }),
    leather: plain(0x4a2313, 0.42, { clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    metal: plain(0xd9a35c, 0.28, { metalness: 0.9 }),
    skin: fleshMaterial(
      {
        map: skinMap,
        bumpMap: skinRelief,
        bumpScale: 0.5,
        roughness: 0.52,
        color: new T.Color().setRGB(...guest.info.tone, T.SRGBColorSpace),
      },
      { tint: true },
    ),
  }
  const rig = makeBones(body)
  const root = new T.Group()
  root.name = 'Clothes'
  root.add(rig.root)
  root.updateWorldMatrix(true, true)
  const skeleton = new T.Skeleton(rig.bones)
  const meshes = Object.entries(body.parts).map(([name, geometry]) => {
    const mesh = new T.SkinnedMesh(geometry, cloth[name])
    mesh.name = 'guest ' + name
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    root.add(mesh)
    mesh.bind(skeleton, new T.Matrix4())
    return mesh
  })
  trimNeck(guest.part('face').geometry, body.neck)
  guest.root.add(root)
  return {
    /** covered: the cape hides everything above the knees. */
    pose({ sit = 1, step = 0, pace = 0, covered = false }) {
      rig.pose(sit, step, pace)
      for (const mesh of meshes) {
        const { low } = mesh.geometry.userData
        mesh.visible = !covered || low > 0
        mesh.geometry.setDrawRange(0, covered ? low : Infinity)
        if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = 1 - sit
      }
    },
  }
}

/** The bust ended in a jagged edge that came out through the shirt. Keep what
 * the collar leaves open, lit as it is without the cape. */
function trimNeck(geometry, neck) {
  const { index } = geometry
  const light = new Uint8Array(neck.length * 3)
  neck.forEach((v, i) => light.fill(Math.max(0, v - 1), i * 3, i * 3 + 3))
  geometry.setAttribute('color', new T.BufferAttribute(light, 3, true))
  const kept = []
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    if (t.some((v) => neck[v])) kept.push(...t)
  }
  geometry.setIndex(new T.BufferAttribute(Uint16Array.from(kept), 1))
}
