import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Vector3 } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeArms } from './BarberArms3D.js'
import { makeStance } from './shop/stance.js'
import { tieSleeves } from './Sleeves3D.js'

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
    scene.position.set(lean - 0.08, 0.002 * Math.sin(2.3 * t), lean * 0.7)
    head.set(0.24, 1.383 + 0.0027 * Math.sin(1.65 * t), 0.02)
    update(t, target.copy(head).sub(scene.position))
    scene.updateMatrixWorld()
    skin.skeleton.update()
    for (const side of 'RL') {
      assert.ok(hold(side) < 0.002, `${side} hand left its tool at ${t}s`)
      const forearm = at(bones[side + '_hand']).sub(at(bones[side + '_lower']))
      const hand = new Vector3(1, 0, 0).applyQuaternion(grips[side].quaternion)
      const bend = (forearm.angleTo(hand) * 180) / Math.PI
      const limit = side === 'L' && t === 3.78 ? 22 : 40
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

const degrees = 180 / Math.PI
// Monty faces his customer at an angle, turned about his own middle.
const front = new Vector3(Math.sin(0.48), 0, Math.cos(0.48))
const left = new Vector3(front.z, 0, -front.x)
const middle = new Vector3(-0.355, 0, -0.252)

test('both arms stay within the range of human joints, at work, at rest and in between', async () => {
  const { scene, bones, root, update } = await rig()
  const at = (name) => bones[name].getWorldPosition(new Vector3())
  const grips = { R: root.getObjectByName('Scissor grip'), L: root.getObjectByName('Comb grip') }
  const before = {}
  const seconds = 1 / 60
  for (const work of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1])
    for (let i = 0; i < 6.6 / seconds; i += work === 1 ? 1 : 9) {
      const t = i * seconds
      const x = -0.08 * work - 0.3 * (1 - work)
      scene.position.set(x, 0, 0)
      update(t, new Vector3(0.24 - x, 1.383, 0.02), work)
      scene.updateMatrixWorld()
      for (const side of 'RL') {
        const where = `${side} at ${t.toFixed(2)}s, work ${work}`
        const shoulder = at(side + '_upper'),
          elbow = at(side + '_lower'),
          wrist = at(side + '_hand')
        const upper = elbow.clone().sub(shoulder).normalize()
        const forearm = wrist.clone().sub(elbow).normalize()
        const axis = (...v) => new Vector3(...v).applyQuaternion(grips[side].quaternion)
        const fingers = axis(1, 0, 0),
          back = side === 'R' ? axis(0, 0, 1) : axis(0, 1, 0),
          thumb = side === 'R' ? axis(0, 1, 0) : axis(0, 0, 1)
        const inRange = (value, low, high, what) =>
          assert.ok(value > low && value < high, `${what} ${value.toFixed(0)} degrees, ${where}`)

        inRange(upper.angleTo(forearm) * degrees, 5, 145, 'Elbow bent')
        inRange(Math.atan2(-forearm.dot(back), forearm.dot(fingers)) * degrees, -45, 40, 'Wrist lifted')
        inRange(Math.asin(-forearm.dot(thumb)) * degrees, -28, 24, 'Wrist tilted')
        // With the thumb on the side of the shoulder the forearm is relaxed.
        const hinge = upper.clone().cross(forearm).normalize()
        const inward = hinge.multiplyScalar(side === 'R' ? -1 : 1)
        const toShoulder = upper
          .clone()
          .addScaledVector(forearm, -upper.dot(forearm))
          .normalize()
          .negate()
        inRange(
          Math.atan2(thumb.dot(inward), thumb.dot(toShoulder)) * degrees,
          -60,
          70,
          'Forearm turned',
        )

        // From elbow to wrist the arm keeps clear of the chest and the apron.
        for (let k = 0; k <= 6; k++) {
          const p = elbow
            .clone()
            .lerp(wrist, k / 6)
            .sub(scene.position)
            .sub(middle)
          if (p.y > 1.5) continue
          const girth = Math.hypot(p.dot(left) / 0.2, (p.dot(front) - 0.115) / 0.135)
          assert.ok(girth > 1.35, `Arm inside the body: ${girth.toFixed(2)}, ${where}`)
        }
        // No jumps from one frame to the next.
        if (work === 1 && i) {
          const speed = grips[side].getWorldPosition(new Vector3()).distanceTo(before[side]) / seconds
          assert.ok(speed < 1.2, `Hand moves at ${speed.toFixed(1)} m/s, ${where}`)
        }
        before[side] = grips[side].getWorldPosition(new Vector3())
      }
    }
})

test('the sleeves move with the arms and leave the shirt on the body', async () => {
  const { scene } = await rig()
  const part = (name) => scene.getObjectByName(name)
  const cuffs = { R: part('cuffR'), L: part('cuffL') }
  tieSleeves(part('shirt'), cuffs, scene.userData.arms)
  const { skinIndex, skinWeight, position } = part('shirt').geometry.attributes
  const names = part('shirt').skeleton.bones.map((b) => b.name)
  for (let i = 0; i < position.count; i++) {
    let sum = 0,
      arm = 0
    for (let k = 0; k < 4; k++) {
      sum += skinWeight.getComponent(i, k)
      if (/_/.test(names[skinIndex.getComponent(i, k)])) arm += skinWeight.getComponent(i, k)
    }
    assert.ok(Math.abs(sum - 1) < 0.02, 'Weights add up')
    if (position.getY(i) < 1.1) assert.ok(arm < 0.05, 'The waist stays on the body')
  }
  for (const side of 'RL') {
    const { skinIndex: joint } = cuffs[side].geometry.attributes
    for (let i = 0; i < joint.count; i++) assert.equal(names[joint.getX(i)], side + '_upper')
  }
})

test('coming to the chair and leaving it, no tool crosses the face of the customer', async () => {
  const { scene, root, update } = await rig()
  const head = new Vector3(0.24, 1.383, 0.02)
  const tools = ['Shears fixed edge', 'Fine and wide teeth'].map((name) => root.getObjectByName(name))
  const p = new Vector3()
  for (const cutting of [true, false])
    for (let from = 0; from < 6.6; from += 1.1) {
      const stance = makeStance()
      for (let i = 0; i < 300; i++) stance(!cutting, 0.7, 1 / 30)
      for (let i = 0; i < 70; i++) {
        const { work, step } = stance(cutting, 0.7, 1 / 30)
        // At the chair the tools are meant to touch the hair.
        if (work > 0.9 && step < 0.1) continue
        const x = -0.3 * step - 0.08 * work
        scene.position.set(x, 0, -0.14 * step)
        update(from + i / 30, new Vector3(head.x + 0.08, head.y, head.z), work)
        scene.updateMatrixWorld()
        for (const tool of tools)
          for (let k = 0; k < tool.geometry.attributes.position.count; k += 7) {
            p.fromBufferAttribute(tool.geometry.attributes.position, k)
              .applyMatrix4(tool.matrixWorld)
              .sub(head)
            const reach = Math.hypot(p.x / 0.115, p.y / 0.163, p.z / 0.116)
            assert.ok(reach > 0.95, `${tool.name} in the head, work ${work.toFixed(2)}`)
          }
      }
    }
})
