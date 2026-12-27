import { Vector3 } from 'three'

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Ties each sleeve to its own arm. The shirt was fitted with the arms folded
 * against the ribs, where cloth picks up the movement of whatever is nearest.
 * Measured along the cloth from the cuff, a sleeve and the side of the shirt
 * are far apart, however close they hang.
 * @param shirt skinned mesh
 * @param cuffs skinned meshes by side
 * @param arms rest joints by side */
export function tieSleeves(shirt, cuffs, arms) {
  const bones = shirt.skeleton.bones.map((b) => b.name)
  const p = new Vector3()
  const { position, skinIndex, skinWeight } = shirt.geometry.attributes
  const count = position.count
  // Only the cloth round the arms matters. Vertices are doubled along seams,
  // so join them again by position.
  const limbs = ['R', 'L'].map((s) =>
    new Vector3(...arms[s].shoulder).lerp(p.set(...arms[s].elbow), 0.4),
  )
  const first = new Map(),
    same = new Int32Array(count).fill(-1),
    points = []
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(position, i)
    if (p.distanceTo(limbs[0]) > 0.27 && p.distanceTo(limbs[1]) > 0.27) continue
    const key = (Math.round(p.x * 2e4) * 40009 + Math.round(p.y * 2e4)) * 40009 + Math.round(p.z * 2e4)
    if (!first.has(key)) {
      first.set(key, points.length)
      points.push(i)
    }
    same[i] = first.get(key)
  }
  // Neighbours along the cloth, listed point after point.
  const index = shirt.geometry.index.array
  const pairs = []
  const start = new Uint32Array(points.length + 2)
  for (let i = 0; i < index.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = same[index[i + k]],
        b = same[index[i + ((k + 1) % 3)]]
      if (a < 0 || b < 0) continue
      pairs.push(a, b, b, a)
      start[a + 2]++
      start[b + 2]++
    }
  for (let a = 2; a < start.length; a++) start[a] += start[a - 1]
  const near = new Uint32Array(pairs.length / 2)
  for (let k = 0; k < pairs.length; k += 2) near[start[pairs[k] + 1]++] = pairs[k + 1]
  const xyz = new Float32Array(points.length * 3)
  points.forEach((i, a) => p.fromBufferAttribute(position, i).toArray(xyz, a * 3))

  for (const side of 'RL') {
    const upper = bones.indexOf(side + '_upper')
    const shoulder = new Vector3(...arms[side].shoulder)
    const bone = new Vector3(...arms[side].elbow).sub(shoulder)
    const length = bone.length()
    bone.normalize()
    // The cuff is rolled up above the elbow and stays on the upper arm.
    const cuff = cuffs[side].geometry.attributes
    const own = cuffs[side].skeleton.bones.findIndex((b) => b.name === side + '_upper')
    for (let i = 0; i < cuff.position.count; i++) {
      cuff.skinIndex.setXYZW(i, own, 0, 0, 0)
      cuff.skinWeight.setXYZW(i, 1, 0, 0, 0)
    }
    const share = (i, wanted) => {
      let sum = 0
      for (let k = 0; k < 4; k++)
        if (wanted(bones[skinIndex.getComponent(i, k)])) sum += skinWeight.getComponent(i, k)
      return sum
    }
    const ofArm = (name) => name.startsWith(side + '_')
    const distance = new Float32Array(points.length).fill(1)
    let edge = []
    points.forEach((i, a) => {
      p.fromArray(xyz, a * 3).sub(shoulder)
      const along = p.dot(bone)
      if (along < 0.72 * length || p.addScaledVector(bone, -along).length() > 0.075) return
      if (share(i, ofArm) < 0.97) return
      distance[a] = 0
      edge.push(a)
    })
    while (edge.length) {
      const next = []
      for (const a of edge)
        for (let k = start[a]; k < start[a + 1]; k++) {
          const b = near[k]
          const e =
            distance[a] +
            Math.hypot(
              xyz[a * 3] - xyz[b * 3],
              xyz[a * 3 + 1] - xyz[b * 3 + 1],
              xyz[a * 3 + 2] - xyz[b * 3 + 2],
            )
          if (e > 0.3 || e >= distance[b] - 0.004) continue
          distance[b] = e
          next.push(b)
        }
      edge = next
    }
    // How much each point follows the arm, evened out through the armpit so
    // that the folds there open together.
    const follow = new Float32Array(points.length).fill(-1)
    const loose = []
    points.forEach((i, a) => {
      const d = distance[a]
      if (d === 1) return
      const hold = 1 - smooth(0.07, 0.19, d)
      follow[a] = hold + (1 - hold) * share(i, ofArm)
      if (d > 0.05 && d < 0.27) loose.push(a)
    })
    for (let round = 0; round < 12; round++)
      for (const a of loose) {
        let sum = 0,
          n = 0
        for (let k = start[a]; k < start[a + 1]; k++)
          if (follow[near[k]] >= 0) {
            sum += follow[near[k]]
            n++
          }
        if (n) follow[a] = sum / n
      }
    for (let i = 0; i < count; i++) {
      const mine = same[i] < 0 ? -1 : follow[same[i]]
      if (mine < 0) continue
      const others = []
      for (let k = 0; k < 4; k++) {
        const b = skinIndex.getComponent(i, k)
        if (!bones[b].startsWith(side + '_')) others.push([b, skinWeight.getComponent(i, k)])
      }
      others.sort((a, b) => b[1] - a[1])
      others.length = Math.min(others.length, 3)
      let total = others.reduce((s, o) => s + o[1], 0)
      if (total < 0.01) {
        others[0] = [bones.indexOf('body'), 1]
        total = 1
      }
      while (others.length < 3) others.push([0, 0])
      skinIndex.setXYZW(i, upper, ...others.map((o) => o[0]))
      skinWeight.setXYZW(i, mine, ...others.map((o) => (o[1] / total) * (1 - mine)))
    }
  }
}
