import * as T from 'three'

// The clothes and arms of the customer, sewn by studio/guest.py. The cloth
// was hung on the body twice, once seated and once standing. Bones carry it
// from one to the other and a blend shape puts the folds in place.
const { sin, max, PI } = Math
const KNEE = 0.5 // Below this the legs show under the hem of the cape.

/** Points are stored as steps from the last one, low bytes first. */
function unpack(bytes, count, size, signed) {
  const out = new (signed ? Int16Array : Uint16Array)(count * size)
  for (let k = 0; k < size; k++) {
    const low = k * 2 * count,
      high = low + count
    let value = 0
    for (let i = 0; i < count; i++) {
      value += bytes[low + i] | (bytes[high + i] << 8)
      out[i * size + k] = value
    }
  }
  return out
}

/** The clothes and arms as geometry, from the file of the studio. */
export function readBody(buffer) {
  const size = new DataView(buffer).getUint32(0, true)
  const book = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)))
  const read = ([at, length], wide = 1) => new Uint8Array(buffer, 4 + size + at, length * wide)
  const parts = {}
  for (const [name, p] of Object.entries(book.parts)) {
    const n = p.count
    const g = new T.BufferGeometry()
    const q = unpack(read(p.position), n, 3)
    const position = Float32Array.from(q, (v, i) => (v / 65535) * p.span + p.low[i % 3])
    g.setAttribute('position', new T.BufferAttribute(position, 3))
    let stood = null
    if (p.stand) {
      const d = unpack(read(p.stand), n, 3, true)
      const move = Float32Array.from(d, (v) => (v / 32767) * p.reach)
      g.morphAttributes.position = [new T.BufferAttribute(move, 3)]
      g.morphTargetsRelative = true
      stood = read(p.openStanding)
    }
    const uv = unpack(read(p.uv), n, 2, true)
    g.setAttribute(
      'uv',
      new T.BufferAttribute(
        Float32Array.from(uv, (v) => v / 20000),
        2,
      ),
    )
    // Contact shadow. Skin keeps it in alpha, next to its own tone.
    const open = read(p.open),
      tone = p.tone && read(p.tone),
      wide = tone ? 4 : 3
    const color = new Uint8Array(n * wide)
    for (let i = 0, light = 0; i < n; i++) {
      light = (light + open[i]) & 255
      for (let k = 0; k < 3; k++) color[i * wide + k] = tone ? tone[k * n + i] : light
      if (tone) color[i * 4 + 3] = light
    }
    g.setAttribute('color', new T.BufferAttribute(color, wide, true))
    if (stood) {
      const more = new Float32Array(n * 3)
      for (let i = 0, light = 0; i < n; i++) {
        light = (light + stood[i]) & 255
        more.fill((light - color[i * 3]) / 255, i * 3, i * 3 + 3)
      }
      g.morphAttributes.color = [new T.BufferAttribute(more, 3)]
    }
    const joint = read(p.joint),
      weight = read(p.weight)
    const joints = new Uint8Array(n * 4),
      weights = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        joints[i * 4 + k] = joint[k * n + i]
        weights[i * 4 + k] = weight[k * n + i]
      }
    g.setAttribute('skinIndex', new T.BufferAttribute(joints, 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4, true))
    const m = p.triangles * 3,
      step = read(p.index)
    const corners = new Uint16Array(m)
    for (let i = 0, value = 0; i < m; i++) {
      const z = step[i] | (step[m + i] << 8) | (step[2 * m + i] << 16)
      value += (z >>> 1) ^ -(z & 1)
      corners[i] = value
    }
    // Everything below the knee comes first, so that it can be drawn alone.
    const index = new Uint16Array(m)
    let shown = 0
    for (const wanted of [true, false]) {
      let at = wanted ? 0 : shown
      for (let i = 0; i < m; i += 3) {
        const top = max(...[0, 1, 2].map((k) => position[corners[i + k] * 3 + 1]))
        if (top < KNEE !== wanted) continue
        index.set(corners.subarray(i, i + 3), at)
        at += 3
      }
      if (wanted) shown = at
    }
    g.setIndex(new T.BufferAttribute(index, 1))
    g.userData.low = shown
    g.computeVertexNormals()
    if (stood) standNormals(g, book)
    parts[name] = g
  }
  return { ...book, parts, neck: read(book.neck) }
}

/** Normals for the standing cloth. They are measured on the standing figure
 * and turned back, because the bones will turn them again. */
function standNormals(g, book) {
  const { bones, pose } = makeBones(book)
  bones[0].updateWorldMatrix(true, true)
  const rest = bones.map((b) => b.matrixWorld.clone().invert())
  pose(0)
  bones[0].updateWorldMatrix(true, true)
  const move = bones.map((b, i) => new T.Matrix4().multiplyMatrices(b.matrixWorld, rest[i]).elements)
  const at = g.getAttribute('position').array,
    fold = g.morphAttributes.position[0].array,
    joint = g.getAttribute('skinIndex').array,
    weight = g.getAttribute('skinWeight').array
  const n = at.length / 3
  const blend = new Float32Array(n * 9),
    up = new Float32Array(n * 3),
    p = new T.Vector3()
  for (let i = 0; i < n; i++) {
    p.fromArray(at, i * 3)
    for (let c = 0; c < 3; c++) p.setComponent(c, p.getComponent(c) + fold[i * 3 + c])
    for (let k = 0; k < 4; k++) {
      const w = weight[i * 4 + k] / 255
      if (!w) continue
      const m = move[joint[i * 4 + k]]
      for (let r = 0; r < 3; r++) {
        up[i * 3 + r] += w * (m[r] * p.x + m[r + 4] * p.y + m[r + 8] * p.z + m[r + 12])
        for (let c = 0; c < 3; c++) blend[i * 9 + c * 3 + r] += w * m[c * 4 + r]
      }
    }
  }
  const stood = new T.BufferGeometry()
  stood.setAttribute('position', new T.BufferAttribute(up, 3))
  stood.setIndex(g.index)
  stood.computeVertexNormals()
  const now = g.getAttribute('normal').array,
    then = stood.getAttribute('normal').array
  const back = new T.Matrix3(),
    out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    p.fromArray(then, i * 3).applyMatrix3(back.fromArray(blend, i * 9).invert())
    if (!(p.lengthSq() > 0)) p.fromArray(now, i * 3)
    p.normalize()
    out.set([p.x - now[i * 3], p.y - now[i * 3 + 1], p.z - now[i * 3 + 2]], i * 3)
  }
  g.morphAttributes.normal = [new T.BufferAttribute(out, 3)]
}

/** The bones of the seated customer, and how they turn when standing. */
export function makeBones({ bones: names, parent, head, stand }) {
  const bones = names.map((name) => Object.assign(new T.Bone(), { name: 'guest_' + name }))
  const at = head.map((p) => new T.Vector3(...p))
  bones.forEach((b, i) => {
    b.position.copy(at[i])
    if (parent[i] < 0) return
    b.position.sub(at[parent[i]])
    bones[parent[i]].add(b)
  })
  const up = stand.map((q) => new T.Quaternion(...q))
  const by = Object.fromEntries(names.map((name, i) => [name, bones[i]]))
  const still = new T.Quaternion(),
    swing = new T.Quaternion(),
    x = new T.Vector3(1, 0, 0)
  const turn = (name, angle) => by[name].quaternion.premultiply(swing.setFromAxisAngle(x, angle))
  return {
    root: bones[0],
    bones,
    /** sit: 1 in the chair, 0 on both feet. step: the phase of the walk,
     * pace: how far the legs swing. */
    pose(sit, step = 0, pace = 0) {
      bones.forEach((b, i) => b.quaternion.slerpQuaternions(up[i], still, sit))
      if (!pace) return
      for (const [side, s] of [
        ['R', sin(step)],
        ['L', -sin(step)],
      ]) {
        const lift = 0.5 * max(0, sin(step + (side === 'R' ? PI / 2 : -PI / 2)))
        turn('thigh' + side, -0.36 * s * pace)
        turn('shin' + side, lift * pace)
        turn('foot' + side, (0.36 * s - lift) * pace * 0.8)
        turn('upper' + side, 0.3 * s * pace)
        turn('lower' + side, -0.12 * pace)
      }
    },
  }
}
