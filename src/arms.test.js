import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Vector3 } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeArms } from './BarberArms3D.js'

async function rig() {
  const file = await readFile(new URL('../public/salon/cast/monty.glb', import.meta.url))
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '')
  const bones = {}
  scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o
  })
  const arms = makeArms({ bones, arms: scene.userData.arms })
  scene.add(arms.root)
  scene.updateMatrixWorld(true)
  return { scene, bones, ...arms }
}

test('the comb reaches the crown with a relaxed wrist and the fingers clear of the hair', async () => {
  const { scene, bones, root, update } = await rig()
  const comb = root.getObjectByName('Fine and wide teeth')
  const skin = scene.getObjectByName('arms')
  const head = new Vector3()
  const target = new Vector3()
  const point = new Vector3()
  const at = (bone) => bone.getWorldPosition(new Vector3())
  // Every fourth vertex that moves with a hand, by side.
  const joints = skin.geometry.attributes.skinIndex
  const names = skin.skeleton.bones.map((b) => b.name)
  const fingers = { R: [], L: [] }
  for (let i = 0; i < joints.count; i += 4) {
    const name = names[joints.getX(i)]
    if (/_(thumb|index|little|hand)/.test(name)) fingers[name[0]].push(i)
  }
  assert.ok(fingers.R.length > 500 && fingers.L.length > 500)

  // Check the animated mesh against a conservative ellipsoid around the hair.
  function clearance(mesh, list) {
    let min = Infinity
    const n = list?.length ?? mesh.geometry.attributes.position.count
    for (let k = 0; k < n; k++) {
      mesh
        .getVertexPosition(list ? list[k] : k, point)
        .applyMatrix4(mesh.matrixWorld)
        .sub(head)
      const r2 = (point.x / 0.115) ** 2 + (point.y / 0.163) ** 2 + (point.z / 0.116) ** 2
      min = Math.min(min, r2)
    }
    return Math.sqrt(min)
  }

  // The hand must stay on the end of the arm and on its tool.
  const grips = { R: root.getObjectByName('Scissor grip'), L: root.getObjectByName('Comb grip') }
  const { arms } = scene.userData
  const hold = (side) => {
    const wrist = at(bones[side + '_hand'])
    const tool = at(grips[side])
    return Math.abs(wrist.distanceTo(tool) - new Vector3(...arms[side].tool).length())
  }

  // Include the lean and nod from the live scene, plus the peak of the second stroke.
  for (const t of [3.78, ...Array.from({ length: 132 }, (_, i) => i / 20)]) {
    const lean = 0.008 * (1 + Math.cos((2 * Math.PI * t) / 6.6 - 0.44)) - 0.007
    scene.position.set(lean, 0.002 * Math.sin(2.3 * t), lean * 0.7)
    head.set(0.24, 1.383 + 0.0027 * Math.sin(1.65 * t), 0.02)
    update(t, target.copy(head).sub(scene.position))
    scene.updateMatrixWorld()
    skin.skeleton.update()
    for (const side of 'RL') {
      assert.ok(hold(side) < 0.002, `${side} hand left its tool at ${t}s`)
      const forearm = at(bones[side + '_hand']).sub(at(bones[side + '_lower']))
      const hand = new Vector3(1, 0, 0).applyQuaternion(grips[side].quaternion)
      const bend = (forearm.angleTo(hand) * 180) / Math.PI
      const limit = side === 'L' && t === 3.78 ? 12 : 40
      assert.ok(bend < limit, `${side} wrist bent ${bend} degrees at ${t}s`)
      assert.ok(
        clearance(skin, fingers[side]) > 1,
        `${side} fingers inside the hair at ${t}s: ${clearance(skin, fingers[side])}`,
      )
      if (process.env.DEBUG_ARMS)
        console.log(t, side, bend.toFixed(0), clearance(skin, fingers[side]).toFixed(2))
    }
    if (t === 3.78) assert.ok(clearance(comb) < 1, 'Comb should be touching the crown')
  }
})
