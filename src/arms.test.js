import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { makeArms } from './BarberArms3D.js'

test('the comb reaches the crown with a neutral wrist and the fingers clear of the hair', () => {
  const { root, update } = makeArms()
  const arm = root.getObjectByName('Left forearm')
  const grip = root.getObjectByName('Comb grip')
  const hand = grip.getObjectByName('Left hand and thumb')
  const comb = grip.getObjectByName('Fine and wide teeth')
  const head = new Vector3()
  const target = new Vector3()
  const point = new Vector3()
  const direction = (joint) => new Vector3(1, 0, 0).applyQuaternion(joint.quaternion)

  // Check the animated mesh against a conservative ellipsoid around the hair.
  function clearance(mesh) {
    let min = Infinity
    for (let i = 0; i < mesh.geometry.attributes.position.count; i += 3) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).sub(head)
      const r2 = (point.x / 0.115) ** 2 + (point.y / 0.163) ** 2 + (point.z / 0.116) ** 2
      min = Math.min(min, r2)
    }
    return Math.sqrt(min)
  }

  // Include the lean and nod from the live scene, plus the peak of the second stroke.
  for (const t of [3.78, ...Array.from({ length: 132 }, (_, i) => i / 20)]) {
    const lean = 0.008 * (1 + Math.cos((2 * Math.PI * t) / 6.6 - 0.44)) - 0.007
    root.position.set(lean, 0.002 * Math.sin(2.3 * t), lean * 0.7)
    head.set(0.24, 1.383 + 0.0027 * Math.sin(1.65 * t), 0.02)
    update(t, target.copy(head).sub(root.position))
    root.updateMatrixWorld()
    const bend = (direction(arm).angleTo(direction(grip)) * 180) / Math.PI
    assert.ok(bend < 22, `Wrist bent ${bend} degrees at ${t}s`)
    assert.ok(clearance(hand) > 1, `Fingers inside the hair at ${t}s`)
    if (t === 3.78) {
      assert.ok(bend < 12)
      assert.ok(clearance(comb) < 1, 'Comb should be touching the crown')
    }
  }
})
