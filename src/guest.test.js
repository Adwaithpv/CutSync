import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { Group, Matrix4, MeshBasicMaterial, Skeleton, SkinnedMesh, Vector3 } from 'three'
import { makeBones, readBody } from './shop/body.js'

const file = gunzipSync(
  await readFile(new URL('../public/salon/cast/customer-body.bin', import.meta.url)),
)
const body = readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))
const rig = makeBones(body)
const root = new Group()
root.add(rig.root)
root.updateMatrixWorld(true)
const skeleton = new Skeleton(rig.bones)
const parts = {}
for (const [name, geometry] of Object.entries(body.parts)) {
  parts[name] = new SkinnedMesh(geometry, new MeshBasicMaterial())
  parts[name].bind(skeleton, new Matrix4())
}
const v = new Vector3()
/** The box around the points that pass, in one pose. */
function box(name, sit, step, pace, wanted = () => true) {
  const mesh = parts[name]
  rig.pose(sit, step, pace)
  root.updateMatrixWorld(true)
  if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = 1 - sit
  const min = new Vector3(Infinity, Infinity, Infinity),
    max = min.clone().negate()
  const { count } = mesh.geometry.attributes.position
  for (let i = 0; i < count; i++) {
    mesh.getVertexPosition(i, v)
    assert.ok(Number.isFinite(v.x + v.y + v.z), name + ' has a broken point')
    if (!wanted(v)) continue
    min.min(v)
    max.max(v)
  }
  return { min, max }
}

test('the customer rests both hands on the arm rests', () => {
  for (const side of [-1, 1]) {
    const hand = box('skin', 1, 0, 0, (p) => p.x * side > 0.1 && p.z > 0.28)
    // The pad ends at z .333 and its top is at .8945.
    assert.ok(hand.max.z > 0.36 && hand.max.z < 0.48, 'fingers over the end of the rest')
    assert.ok(hand.max.y > 0.9 && hand.max.y < 1, 'the back of the hand above the leather')
  }
})

test('the feet stand on the foot rest when seated and on the floor when walking', () => {
  const seated = box('leather', 1, 0, 0, (p) => p.y < 0.5)
  assert.ok(Math.abs(seated.min.y - 0.1735) < 0.012, 'on the rubber: ' + seated.min.y)
  for (let step = 0; step < 6.3; step += 0.3) {
    // The shop lifts the customer by this much, see path().
    const lift = 0.24 - 0.05 * Math.sin(step) ** 2
    const foot = box('leather', 0, step, 1, (p) => p.y < 0.5).min.y + lift
    assert.ok(Math.abs(foot) < 0.03, `step ${step.toFixed(1)}: ${foot.toFixed(3)} m from the floor`)
  }
})

test('the shirt stays tucked in and covers the shoulders', () => {
  for (const sit of [0, 1]) {
    const shirt = box('shirt', sit, 0, 0)
    const belt = box('leather', sit, 0, 0, (p) => p.y > 0.7)
    assert.ok(shirt.min.y < belt.max.y, 'no gap above the belt')
  }
  // Skin below the collar is not drawn, and the face is.
  const { neck } = body
  const hidden = neck.reduce((n, x) => n + !x, 0)
  assert.ok(hidden > 100 && hidden < neck.length / 4)
})
