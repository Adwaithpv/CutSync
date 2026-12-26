import * as THREE from 'three'

// Coordinates are in metres. All parts sharing a material and a moving joint
// are batched into a single indexed mesh, including tools, fingernails and seams.
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const tau = 2 * Math.PI
const { sin, cos, sqrt } = Math
const skin = 0xa96039
const linen = 0xf8e4be
const thread = 0xbf9d6d

const steel = 0xbec9ce
const upper = 0.302
const lower = 0.272
const pivot = v(0.155, 0.053, -0.013)
const shearAngle = 1.01
// The comb lies below the knuckles, between the thumb and the fingers.
// Both the hand sculpt and the teeth follow this local tool coordinate frame.
const combGrip = v(0.095, -0.05, 0)
const combAngle = -0.72

class Surface {
  p = []
  c = []
  i = []
  point(p, color, k = 1) {
    const index = this.p.length / 3
    this.p.push(p.x, p.y, p.z)
    this.c.push(color.r * k, color.g * k, color.b * k)
    return index
  }
  // A string of cross sections with outward-facing quads, ordered along X.
  loft(rows, count, color, fn, closed = false) {
    const start = this.p.length / 3
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < count; j++) {
        const [p, k = 1, col = color] = fn(i, (j * tau) / count)
        this.point(p, new THREE.Color(col), k)
        if (i === rows - 1 && !closed) continue
        const a = start + i * count + j
        const b = start + i * count + ((j + 1) % count)
        const d = start + ((i + 1) % rows) * count + j
        const c = start + ((i + 1) % rows) * count + ((j + 1) % count)
        this.i.push(a, b, c, a, c, d)
      }
    }
    return this
  }
  // Ellipsoids can be oriented along the nail or tool rather than world axes.
  oval(center, radii, color, angles = [0, 0, 0], n = 12) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...angles))
    const rings = Math.ceil(n * 0.65)
    return this.loft(rings + 1, n, color, (i, a) => {
      const h = Math.PI * (i / rings - 0.5)
      return [
        v(radii[0] * sin(h), radii[1] * cos(h) * cos(a), radii[2] * cos(h) * sin(a))
          .applyQuaternion(q)
          .add(center),
      ]
    })
  }
  // Sweep a tapered section down a curved centreline. Parallel transport of
  // the radial frame keeps the skin smooth around a bent finger.
  sweep(points, radii, color, count = 9, closed = false, shades = null) {
    const frame = v()
    const cross = v()
    const last = points.length - 1
    return this.loft(last + 1, count, color, (i, a) => {
      if (a === 0) {
        const tangent = v()
          .subVectors(
            points[i === last ? (closed ? 0 : last) : i + 1],
            points[i === 0 ? (closed ? last : 0) : i - 1],
          )
          .normalize()
        if (i === 0) frame.copy(Math.abs(tangent.z) > 0.85 ? v(0, 1, 0) : v(0, 0, 1))
        frame.addScaledVector(tangent, -frame.dot(tangent)).normalize()
        cross.crossVectors(tangent, frame).normalize()
      }
      const r = typeof radii === 'number' ? radii : radii[i]
      return [
        points[i]
          .clone()
          .addScaledVector(frame, r * cos(a))
          .addScaledVector(cross, r * sin(a)),
        shades?.[i],
      ]
    })
  }
  band(x, y, z, r, color) {
    const path = Array.from({ length: 36 }, (_, i) =>
      v(x, y * cos((i * tau) / 36), z * sin((i * tau) / 36)),
    )
    return this.sweep(path, r, color, 7, true)
  }
  mesh(root, material, name) {
    const g = new THREE.BufferGeometry()
    if (material.map) {
      // Planar projection in local space keeps the grain attached to both
      // sides as the arm turns, even where the elbow flexes.
      const uv = []
      for (let i = 0; i < this.p.length; i += 3) {
        const [x, y, z] = [this.p[i], this.p[i + 1], this.p[i + 2]]
        uv.push((x + 0.21 * z) * 5.25, (y + 0.47 * z) * 5.25)
      }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.setIndex(this.i)
    g.computeVertexNormals()
    const obj = new THREE.Mesh(g, material)
    obj.name = name
    obj.castShadow = obj.receiveShadow = true
    root.add(obj)
    return obj
  }
}

function grain(fabric, hairs = 0, n = 256) {
  const clamp = (x) => Math.max(0, Math.min(255, x))

  const pixels = new Uint8Array(n * n * 4)
  let seed = 18756
  const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const p = (x + y * n) * 4
      const warp = sin((tau * (x + y)) / 4) * cos((tau * y) / 2)
      const weft = 0.55 * cos((tau * x) / 4) + 0.85 * cos((tau * (x - y)) / 8)
      const long =
        0.6 * sin((tau * (x + y)) / 32) + 0.42 * cos((tau * y) / 16) + 0.42 * cos((tau * (x - y)) / 128)
      const speckle = 0.62 * sin((tau * (x + y)) / 8) * cos((tau * y) / 4)
      const shade = fabric
        ? 237 + 9 * (warp + weft) + (rand() - 0.5) * 38 + 3 * long
        : 235 +
          7 * sin((tau * 3 * x) / n) * cos((tau * 5 * y) / n) +
          (rand() - 0.45) * 35 +
          5 * long +
          3 * speckle
      const fleck = fabric ? 0 : (rand() - 0.5) * 11 + long * 2

      pixels[p] = clamp(shade + fleck)
      pixels[p + 1] = clamp(shade)
      pixels[p + 2] = clamp(shade - fleck)
      pixels[p + 3] = 255
    }
  // Fine hairs are below a pixel in the wide shot. Bake their curved traces
  // into the map so mipmaps soften them and they never cast speckled shadows.
  for (let i = 0; i < hairs; i++) {
    const hand = hairs < 200
    const x = hand ? (0.11 + 0.43 * rand()) * n : rand() * n
    const y = hand ? (0.05 + 0.23 * (rand() - 0.5)) * n : rand() * n
    const length = (hand ? 3.3 : 5.4) * (1 + rand()),
      slope = (rand() - 0.5) * 0.63
    const curl = (rand() - 0.5) * 2
    for (let j = 0; j < length; j++) {
      const at = j / length,
        yy = y + slope * j + curl * sin(Math.PI * at)
      const index = (Math.floor(x + j) + n) % n
      const fade = 0.16 * (1 - 0.8 * at)
      for (let q = 0; q < 2; q++) {
        const row = (Math.floor(yy) + q + n) % n
        const k = (row * n + index) * 4
        const amount = fade * (1 - Math.abs(Math.floor(yy) + q - yy))
        for (let c = 0; c < 3; c++) pixels[k + c] *= 1 - amount
      }
    }
  }
  const tex = new THREE.DataTexture(pixels, n, n)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: tex,
    bumpMap: tex,
    bumpScale: fabric ? 0.00055 : 0.00056,
    roughness: fabric ? 0.88 : 0.49,
  })
}

const bell = (x) => Math.exp(-x * x)
const foldPair = (x) => bell(x - 0.66) - 0.71 * bell(x + 0.62)

function sleeve(root, cloth) {
  const s = new Surface()
  // Shoulder, softly rumpled upper arm, then two overlapping rolled cuffs.
  const profile = [
    [-0.083, 0.001, 0.8],
    [-0.076, 0.034, 0.89],
    [-0.061, 0.057, 0.9],
    [-0.039, 0.074, 0.95],
    [-0.014, 0.079, 0.9],
    [0.009, 0.085, 1],
    [0.045, 0.086, 1],
    [0.078, 0.081, 0.97],
    [0.104, 0.078, 0.92],
    [0.119, 0.079, 1],
    [0.133, 0.074, 0.88],
    [0.139, 0.076, 0.98],
    [0.146, 0.075, 0.94],
    [0.159, 0.071, 0.86],
    [0.168, 0.078, 1],
    [0.178, 0.073, 0.92],
    [0.186, 0.07, 0.79],
    [0.198, 0.079, 1],
    [0.208, 0.078, 0.96],
    [0.217, 0.068, 0.65],
    [0.222, 0.077, 0.9],
    [0.229, 0.081, 1.09],
    [0.239, 0.08, 0.99],
    [0.245, 0.077, 0.82],
    [0.249, 0.073, 0.72],
    [0.251, 0.079, 0.95],
    [0.257, 0.081, 1.04],
    [0.267, 0.077, 0.96],
    [0.274, 0.071, 0.83],
    [0.276, 0.061, 0.59],
    [0.269, 0.046, 0.45],
    [0.266, 0, 0.55],
  ]
  function fold(i, a, lift = 0) {
    const before = profile[Math.floor(i)],
      after = profile[Math.ceil(i)]
    const [x, r, light] = before.map((v, j) => mix(v, after[j], i - Math.floor(i)))
    // Compression below the deltoid forms slanted drapes. Local creases
    // converge on the inner elbow and gradually flatten at the upper seam.
    const mid = bell((x - 0.129) / 0.087),
      bicep = bell((x - 0.14) / 0.049)
    const tuck = sin(a) * 0.5 + 0.5
    const fan =
      0.0036 * foldPair((a - 2.05 + 0.8 * x) / 0.14) * mid +
      0.0039 * foldPair((a - 0.65 + 3 * x) / 0.15) * mid +
      0.0023 * foldPair((a - 1.74 - 4 * x) / 0.15) * mid
    const pinch =
      0.0054 * foldPair((x - 0.157 + 0.043 * cos(a)) / 0.01) * mid +
      0.0048 * foldPair((x - 0.178 + 0.023 * sin(a - 0.18)) / 0.009) * mid +
      0.0038 * foldPair((x - 0.114 - 0.039 * cos(a - 0.62)) / 0.007) * bicep +
      0.0026 * foldPair((x - 0.089 - 0.049 * cos(a * 1.37)) / 0.005) * mid
    const rumple = fan + pinch * tuck
    const w = i >= 20 ? 0.24 : Math.min(1, Math.max(0, i - 2) * 0.125)
    const dr =
      rumple +
      w *
        (0.0035 * sin(5 * a + x * 23) +
          0.004 * cos(7 * a - x * 10) +
          0.0028 * sin(9 * a + x * 44) +
          0.0016 * cos(a * 13 - x * 57))
    const rolled = ease((i - 18) / 3)
    const curl =
      rolled * (0.0052 * sin(a + 1.1) + 0.0022 * cos(3 * a + 0.8)) +
      (i < 8 ? 0.15 : i < 20 ? 1 : 0.72) * (0.009 * sin(2 * a + x * 37) + 0.007 * cos(a - 19 * x))
    return [
      v(x + curl, (r + dr + lift) * cos(a), (r * 0.96 + dr + lift) * sin(a)),
      light * (1 + dr * 16 + rumple * 14),
    ]
  }

  const rings = [0, 1, 2, 3]
  for (let i = 4; i < profile.length - 1; i++) {
    const segments = Math.max(1, Math.ceil((profile[i + 1][0] - profile[i][0]) / 0.004))
    for (let n = 0; n < segments; n++) rings.push(i + n / segments)
  }
  rings.push(profile.length - 1)
  s.loft(rings.length, 48, linen, (i, a) => fold(rings[i], a))
  for (const i of [21, 27]) {
    s.sweep(
      Array.from({ length: 56 }, (_, j) => fold(i, (j * tau) / 56, 0.00032)[0]),
      0.00073,
      thread,
      5,
      true,
    )
  }
  for (const a of [1.24, 1.292]) {
    const path = rings
      .filter((i) => i >= 4 && i < 19)
      .map((i) => fold(i, a + 0.12 * cos(i * 0.16), 0.00037)[0])
    s.sweep(path, 0.00068, thread, 5)
  }
  s.mesh(root, cloth, 'Rolled cotton sleeve')
}

function forearm(upperRoot, lowerRoot, materials, right) {
  const arm = new Surface()
  const profile = [
    [-0.078, 0.042, 0, 0.55],
    [-0.059, 0.049, 0, 0.57],
    [-0.045, 0.052, 0, 0.65],
    [-0.032, 0.0515, 0, 0.8],
    [-0.02, 0.05, 0, 0.92],
    [-0.009, 0.0495, 0, 0.93],
    [0, 0.0493, 0, 0.92],
    [0.009, 0.049, 0, 0.94],
    [0.02, 0.0495, 0.0005, 0.96],
    [0.033, 0.0505, 0.001, 1],
    [0.052, 0.051, 0.002, 1],
    [0.071, 0.051, 0.003, 0.99],
    [0.094, 0.047, 0.003, 1],
    [0.124, 0.041, 0.003, 0.98],
    [0.167, 0.035, 0.001, 1],
    [0.185, 0.032, 0.001, 0.99],
    [0.202, 0.03, 0.0, 0.98],
    [0.221, 0.028, 0.0, 1],
    [0.235, 0.0275, 0, 0.95],
    [0.244, 0.0285, 0, 0.91],
    [0.252, 0.028, 0, 1],
    [0.261, 0.0278, 0.0003, 0.99],
    [0.268, 0.027, 0.0003, 0.9],
    [0.272, 0.02675, 0, 1],
  ]

  const rings = []
  for (let i = 0; i < profile.length - 1; i++) {
    const divisions = Math.ceil((profile[i + 1][0] - profile[i][0]) / 0.008)
    for (let n = 0; n < divisions; n++)
      rings.push(profile[i].map((value, j) => mix(value, profile[i + 1][j], n / divisions)))
  }
  rings.push(profile.at(-1))
  const segments = 44
  const vein = new THREE.Color(0x765b43),
    flush = new THREE.Color(0xa94f31),
    neutral = new THREE.Color(skin)
  function surface(i, a) {
    const [x, radius, offset, k] = rings[i]
    // The raised arm turns its narrower edge toward the camera.
    const r = right ? radius : radius * (1 - 0.127 * bell((x - 0.046) / 0.096))
    const muscle = 0.068 * bell((x - 0.091) / 0.073) * cos(2 * a - 10 * x)
    const peak = 0.003 * bell((x - 0.097) / 0.06) * foldPair((a - 0.91 - 3 * x) / 0.39)
    const extensor = 0.0018 * bell((x - 0.131) / 0.072) * foldPair((a - 2.13 + 0.47 * x) / 0.2)
    const longitudinal = bell((a - 1.24 - 0.16 * sin(47 * x) - 0.49 * x - 0.04 * cos(x * 127)) / 0.081)
    const fork = bell((a - 2.1 + 1.66 * x - 0.096 * sin(69 * x)) / 0.086)
    const blood = (longitudinal + fork * 0.77) * bell((x - 0.173) / 0.082) * ease((0.229 - x) / 0.021)
    const dimple = 0.0017 * bell((a - 1.7) / 0.55) * bell((x + 0.005) / 0.014)
    const tendon = 0.00145 * bell((x - 0.204) / 0.02) * foldPair((a - 1.17) / 0.28)
    const sunburn = bell(x / 0.052)
    const color = neutral
      .clone()
      .lerp(flush, sunburn * 0.62)
      .lerp(vein, blood * 0.31)
    const pronation = right ? 0 : ease((x - 0.045) / 0.19)
    const width = r * (0.92 - 0.142 * ease((x - 0.17) / 0.096) + 0.222 * pronation)
    const ridge =
      peak +
      extensor +
      blood * 0.00105 -
      dimple +
      tendon +
      0.0016 * sin(a * 5 - 13 * x) * sin(Math.PI * ease((x - 0.03) / 0.22))
    return [
      v(
        x,
        offset + (r * (1 + muscle - 0.22 * pronation) + ridge) * cos(a),
        (width + r * muscle + ridge) * sin(a),
      ),
      k * (1 + 0.078 * cos(3 * a + x * 8) - 0.09 * sunburn - 0.12 * bell((x - 0.232) / 0.008)),
      color,
    ]
  }
  arm.loft(rings.length, segments, skin, (i, a) => surface(i, a))
  const mesh = arm.mesh(lowerRoot, materials.forearm, 'Forearm and elbow')
  mesh.frustumCulled = false
  const geometry = mesh.geometry
  const position = geometry.attributes.position
  position.setUsage(THREE.DynamicDrawUsage)
  const rest = position.array.slice(),
    inverse = new THREE.Quaternion(),
    bend = new THREE.Quaternion()
  const toArm = new THREE.Quaternion(),
    toHand = new THREE.Quaternion(),
    node = v()
  if (right) {
    const cord = new Surface()
    cord.band(0.228, 0.029, 0.024, 0.002, 0x91271d).band(0.232, 0.029, 0.024, 0.0017, 0xd9792b)
    cord.band(0.236, 0.029, 0.024, 0.0019, 0x8c261c)
    cord.oval(v(0.232, 0.002, 0.024), [0.006, 0.004, 0.004], 0x90291b)
    cord.mesh(lowerRoot, materials.cloth, 'Braided wrist thread')
  }
  // Warp only the skin rings near a joint. Interpolate orientations instead
  // of positions so that a tightly bent elbow keeps its natural volume.
  return (hand) => {
    inverse.copy(lowerRoot.quaternion).invert()
    toArm.multiplyQuaternions(inverse, upperRoot.quaternion)
    toHand.multiplyQuaternions(inverse, hand.quaternion)
    for (let i = 0; i < rings.length; i++) {
      const x = rings[i][0]
      if (x > 0.059 && x < 0.245) continue
      const wrist = x > 0.22
      const about = wrist ? lower : 0
      const w = wrist ? ease((x - 0.245) / 0.026) : 1 - ease((x + 0.059) / 0.118)
      bend.identity().slerp(wrist ? toHand : toArm, w)
      for (let j = 0; j < segments; j++) {
        const index = i * segments + j,
          k = index * 3
        node.set(rest[k] - about, rest[k + 1], rest[k + 2]).applyQuaternion(bend)
        position.setXYZ(index, node.x + about, node.y, node.z)
      }
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
}

const ease = (x) => {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}
const mix = (a, b, x) => a + (b - a) * x
const Y = v(0, 1, 0)
const Z = v(0, 0, 1)

function makeLimb(root, materials, right) {
  const a = new THREE.Group(),
    b = new THREE.Group(),
    hand = new THREE.Group()
  a.name = right ? 'Right upper arm' : 'Left upper arm'
  b.name = right ? 'Right forearm' : 'Left forearm'
  hand.name = right ? 'Scissor grip' : 'Comb grip'
  root.add(a, b, hand)
  const start = v(right ? -0.182 : 0.182, 1.461, 0)
    .applyAxisAngle(Y, 0.48)
    .add(v(-0.31, 0, -0.17))
  const axis = v(),
    pole = v(),
    ex = v(),
    ey = v(),
    ez = v()
  const matrix = new THREE.Matrix4()
  const euler = new THREE.Euler(0, 0, 0, 'YZX')
  const desired = v(),
    offset = v()
  sleeve(a, materials.cloth)
  const shapeArm = forearm(a, b, materials, right)
  const action = makeGrip(hand, materials, right)

  function align(joint, end, length) {
    ex.subVectors(end, joint.position)
    joint.scale.x = ex.length() / length
    ex.normalize()
    ey.crossVectors(Z, ex).normalize()
    ez.crossVectors(ex, ey)
    joint.quaternion.setFromRotationMatrix(matrix.makeBasis(ex, ey, ez))
  }
  function solve(t, target, anchor, angle, yaw, roll, opening) {
    hand.quaternion.setFromEuler(euler.set(roll, yaw, angle))
    desired.copy(target).sub(offset.copy(anchor).applyQuaternion(hand.quaternion))
    a.position.copy(start)
    a.position.y += 0.002 * sin(2.8 * t)
    axis.subVectors(desired, a.position)
    const d = THREE.MathUtils.clamp(axis.length(), 0.099, upper + lower - 0.006)
    axis.normalize()
    hand.position.copy(a.position).addScaledVector(axis, d)
    // Law of cosines gives the joint's projection and its perpendicular
    // distance from the shoulder-to-wrist line. Keep both elbows low.
    const along = (upper * upper - lower * lower + d * d) / (2 * d)
    if (right) pole.set(-0.37, -1, 0.78)
    else {
      // Choose the point on the elbow circle nearest a neutral wrist.
      // A small downward bias keeps the shoulder relaxed between strokes.
      pole.set(-1, 0, 0).applyQuaternion(hand.quaternion)
      pole.y -= 0.14
    }
    pole.addScaledVector(axis, -axis.dot(pole)).normalize()
    b.position
      .copy(a.position)
      .addScaledVector(axis, along)
      .addScaledVector(pole, sqrt(Math.max(0, upper * upper - along * along)))
    align(a, b.position, upper)
    align(b, hand.position, lower)
    shapeArm(hand)
    action(opening)
  }
  return solve
}

export function makeArms() {
  const root = new THREE.Group()
  root.name = 'Monty’s arms'
  const mat = (roughness, metalness = 0) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness })
  const materials = {
    forearm: grain(false, 630),
    cloth: grain(true),
    ebonite: mat(0.25, 0.08),
    metal: mat(0.23, 0.76),
  }
  const clip = makeLimb(root, materials, true)
  const brush = makeLimb(root, materials, false)
  const point = v(),
    gate = v(),
    tip = v(),
    guide = v()
  const cutAnchor = pivot.clone().add(v(0.052 * cos(shearAngle), 0.052 * sin(shearAngle), 0))
  const combAnchor = combGrip.clone().add(v(0.096, -0.026, 0).applyAxisAngle(Z, combAngle))
  const center = v(0.24, 1.383, 0.02)
  function update(t, target = center) {
    // A pass up the temple, retreat with the blades closed, then sweep the
    // comb over the crown. Reversing the reach starts the next pass.
    const phase = (t + 0.89) % 6.6
    const cutting = 1 - ease((phase - 2.75) / 0.9) + ease((phase - 5.25) / 1.35)
    const pass = ease(phase / 3) - ease((phase - 3.35) / 1.5)
    const feed = 0.5 - 0.5 * cos(tau * phase * 2.1 + 2.7 + 0.5 * sin(2.3 * t))
    const opening = feed * (1 - ease((phase - 2.68) / 0.25)) * ease(phase / 0.2)
    const arc = 0.29 + 0.57 * pass + 0.05 * sin(t * 1.51) + 0.045 * sin(0.46 * t)
    const angle = Math.atan2(0.161 * cos(arc), 0.117 * sin(arc))
    tip.set(
      -0.126 * cos(arc) - 0.004 * opening,
      0.165 * sin(arc) + 0.002 * sin(9 * t),
      0.031 + 0.011 * sin(2.26 * t),
    )
    gate.set(-0.236 + 0.011 * sin(2 * t), -0.095 + 0.014 * cos(t * 1.61), 0.083)
    point.copy(target).add(gate.lerp(tip, cutting))
    clip(
      t,
      point,
      cutAnchor,
      mix(-0.1, angle - shearAngle + 0.11, cutting),
      0.2,
      mix(-0.3, -0.813, cutting) + 0.12 * sin(t * 1.6),
      opening,
    )
    // Let the elbow start the lift before the teeth leave the temple.
    // The wrist rolls back as the comb lifts free of the crown.
    const reach = ease((phase - 2.44) / 0.93) * (1 - ease((phase - 5.02) / 1.15))
    const brushing = ease((phase - 2.55) / 0.93) * (1 - ease((phase - 5.08) / 1.15))
    const stroke = ((phase - 3.18) * tau) / 1.13
    const swing = 0.5 - 0.5 * cos(stroke)
    const rising = ease((sin(stroke) + 0.25) / 0.75)
    tip.set(-0.022 + 0.034 * swing, 0.18 - 0.025 * rising - 0.006 * swing, -0.063 + 0.094 * swing)
    guide.set(-0.063 + 0.009 * cos(2 * t), 0.105 + 0.012 * sin(1.9 * t), -0.141)
    point.copy(target).add(guide.lerp(tip, brushing))
    const lift = sin(Math.PI * brushing)
    point.x -= 0.007 * lift
    point.y += 0.009 * lift
    brush(
      t,
      point,
      combAnchor,
      mix(0.39, 0.03 + 0.106 * cos(stroke), reach) - combAngle,
      mix(0.17, 0.21 - 0.16 * swing, reach),
      mix(-0.19, -0.42 + 0.064 * cos(stroke + 0.35), brushing) - 0.086 * sin(t * 2.85),
      brushing * rising,
    )
  }
  update(0)
  return { root, update }
}

// Build a continuous hand from a smooth signed-distance union of the palm,
// pads and tapered phalanges. The field exists only at construction time.
// Sampling in millimetres keeps the grip dimensions readable.
function handShell(s, right, map) {
  const h = 2.28,
    nx = 74,
    ny = right ? 57 : 69,
    nz = 44,
    plane = nx * ny,
    N = plane * nz
  const value = new Float32Array(N).fill(90),
    thumb = new Float32Array(N)
  const id = new Int32Array(N).fill(-1)
  const x0 = -14,
    y0 = right ? -58 : -91,
    z0 = -51
  const clamp = (q, hi) => Math.min(hi, Math.max(0, q))
  const creases = [],
    nails = [],
    raised = []
  // Smooth only a few mm between adjacent surfaces, preserving finger gaps.
  function field(center, bounds, fn, k, flex = 0) {
    const [x, y, z] = center,
      [w, d, r] = bounds
    const ix = clamp(Math.floor((x - x0 - w - k - 4) / h), nx - 1)
    const iy = clamp(Math.floor((y - y0 - d - k - 4) / h), ny - 1)
    const iz = clamp(Math.floor((z - z0 - r - k - 4) / h), nz - 1)
    const ex = clamp(Math.ceil((x - x0 + w + k + 4) / h), nx - 1)
    const ey = clamp(Math.ceil((y - y0 + d + k + 4) / h), ny - 1)
    const ez = clamp(Math.ceil((z - z0 + r + k + 4) / h), nz - 1)
    for (let jz = iz; jz <= ez; jz++)
      for (let jy = iy; jy <= ey; jy++) {
        let q = jz * plane + jy * nx + ix
        for (let jx = ix; jx <= ex; jx++, q++) {
          const v = fn(x0 + jx * h - x, y0 + jy * h - y, z0 + jz * h - z)
          const blend = clamp(0.5 + (0.5 * (value[q] - v)) / k, 1)
          value[q] = mix(value[q], v, blend) - k * blend * (1 - blend)
          if (right) thumb[q] = mix(thumb[q], flex, blend)
        }
      }
  }
  function pad(x, y, z, a, b, c, angle = 0, k = 7, flex = 0) {
    const u = cos(angle),
      w = sin(angle)
    field(
      [x, y, z],
      [Math.abs(a * u) + Math.abs(b * w), Math.abs(a * w) + Math.abs(b * u), c],
      (p, q, r) =>
        c * (sqrt(((u * p + w * q) / a) ** 2 + ((u * q - w * p) / b) ** 2 + (r / c) ** 2) - 1),
      k,
      flex,
    )
  }
  // Bake fine creases following each knuckle's local bend into the same
  // projected coordinates as the skin. The grip morph carries them with it.
  function line(path, depth, samples = 32) {
    const { data, width: n } = map.image
    for (let i = 0; i <= samples; i++) {
      const t = (i * 2) / samples - 1,
        [x, y, z] = path(t)
      const u = (x + 0.21 * z) * 0.00525 * n,
        w = (y + 0.47 * z) * 0.00525 * n
      for (let a = Math.floor(u) - 1; a <= Math.floor(u) + 1; a++)
        for (let b = Math.floor(w) - 1; b <= Math.floor(w) + 1; b++) {
          const k = (((a + n) % n) + ((b + n) % n) * n) * 4
          const weight = depth * (1 - t * t) * Math.exp(-1.6 * ((u - a - 0.5) ** 2 + (w - b - 0.5) ** 2))
          for (let c = 0; c < 3; c++) data[k + c] *= 1 - weight
        }
    }
  }
  if (!right) {
    // Short flexion creases at the thumb web and ulnar wrist.
    line((t) => [52 + t * 12, -4 + 5 * t + 4 * t * t, 34], 0.057)
    line((t) => [9 + 4 * t + 2 * t * t, 14 * t, 25], 0.042)
  }
  function digit(points, width, normal, mobile = false) {
    for (let j = 2; j <= 3; j++) {
      const p = v(...points[j]),
        before = v(...points[j - 1]),
        after = v(...points[j + 1])
      const along = after.clone().sub(before).normalize()
      const out = p.clone().multiplyScalar(2).sub(before).sub(after)
      out.addScaledVector(along, -out.dot(along)).normalize()
      const side = v().crossVectors(along, out)
      const r = width * (j === 2 ? 0.966 : 0.85)
      for (const offset of [-1.6, 0, 1.7]) {
        line(
          (t) =>
            p
              .clone()
              .addScaledVector(out, r * cos(0.92 * t))
              .addScaledVector(side, r * sin(0.92 * t))
              .addScaledVector(along, offset + 1.3 * t * t + 0.17 * sin(7 * t + offset))
              .toArray(),
          offset === 0 ? 0.136 : 0.078,
          42,
        )
      }
    }
    const radius = [1.07, 1.03, 0.95, 0.836, 0.765]
    for (let j = 0; j < 4; j++) {
      const a = points[j],
        b = points[j + 1]
      const heading = b.map((n, k) => n - a[k])
      const [dx, dy, dz] = heading
      const den = dx * dx + dy * dy + dz * dz
      const r = radius[j] * width
      field(
        a.map((n, k) => (n + b[k]) / 2),
        heading.map((u) => Math.abs(u) * 0.5 + r),
        (x, y, z) => {
          const t = clamp(0.5 + (x * dx + y * dy + z * dz) / den, 1) - 0.5
          const q = t + 0.5
          return (
            sqrt((x - t * dx) ** 2 + (y - t * dy) ** 2 + (z - t * dz) ** 2) -
            mix(r, radius[j + 1] * width, q) +
            sin(q * Math.PI) * (j === 0 ? 0.02 : j === 1 ? 0.84 : 0.38)
          )
        },
        j === 0 ? 4.5 : 2.5,
        mobile ? [0.09, 0.46, 0.81, 1][j] : 0,
      )
    }
    if (!mobile) {
      raised.push(points[1], points[2])
      creases.push([points[2], points[3]], [points[3], points[4]])
    }
    nails.push([points[3], points[4], normal, width, mobile])
  }
  // The short end of the field lies inside the wrist.
  pad(16, 0, 0, 27, right ? 27 : 21, right ? 20.5 : 27)
  if (right) {
    // Dorsal prominence over each metacarpal head and the fleshy thenar pad.
    pad(46, 0, 0.5, 38, 35, 18.6, 0.03, 9)
    pad(56, -18, 1, 25, 18, 16.2, 0.05)
    pad(59, 16, 3, 27, 20, 16.5, 0.13)
    pad(36, 19, -8, 25, 19, 17, 0.48)
    pad(78, 27, 9, 15, 10.8, 12.2, 0.09, 4)
    pad(79, 8, 14, 15, 11.3, 13.1, 0.06, 4)
    pad(74, -11, 12, 14, 10.4, 12.6, 0, 4)
    pad(65, -26, 6, 14, 10.1, 11.3, -0.06, 4)
    // The first two pads lie on the shank. The third digit passes through
    // the fixed eye, with the shorter little finger resting on the tang.
    digit(
      [
        [50, 21, 3],
        [80, 26, 11],
        [114, 32, 15],
        [134, 35, 0],
        [136, 30, -20],
      ],
      10.2,
      [0.93, 0.28, 0.4],
    )
    digit(
      [
        [50, 8, 5],
        [80, 8, 14],
        [111, 10, 22],
        [133, 13, 7],
        [133, 10, -16],
      ],
      10.7,
      [1, 0.09, 0.34],
    )
    digit(
      [
        [49, -8, 3],
        [74, -11, 12],
        [108, -12, 16],
        [131, -11, 3],
        [133, -11, -24],
      ],
      10.1,
      [1, -0.08, 0.15],
    )
    digit(
      [
        [46, -20, 0],
        [66, -26, 5],
        [95, -28, 5],
        [111, -29, -5],
        [120, -29, -18],
      ],
      8.72,
      [0.92, -0.35, 0.31],
    )
    // The distal thumb approaches the plane of the other ring from behind.
    digit(
      [
        [32, 20, -4],
        [52, 32, -19],
        [82, 28, -33],
        [104, 8, -27],
        [108, 5, -4],
      ],
      11.7,
      [0.6, -0.83, 0.1],
      true,
    )
  } else {
    // Overhand pinch. The index steadies the spine, the thumb opposes
    // the middle finger and the shorter fingers curl behind the handle.
    const grip = (u, h, z) => [
      combGrip.x * 1000 + u * cos(combAngle) - h * sin(combAngle),
      combGrip.y * 1000 + u * sin(combAngle) + h * cos(combAngle),
      z,
    ]
    pad(46, -2, -1, 38, 19.5, 36, -0.02, 8)
    pad(64, 0, -4, 31, 17, 32, -0.09, 7)
    pad(46, -12, 16, 32, 17.5, 19, -0.65)
    pad(46, 1, -20, 26, 14, 15, 0.16)
    pad(78, -8, 11, 21, 18, 17, -0.43)
    pad(66, -22, 15, 23, 9, 10, -0.14)
    digit(
      [[55, -6, 17], grip(-21, 22, 22), grip(11, 24, 14), grip(33, 15, 6), grip(49, 11.5, 0)],
      10.25,
      [0.08, 1, 0.45],
    )
    digit(
      [[52, 1, 5], grip(-28, 28, 3), grip(6, 25, -7), grip(21, 7, -16), grip(13, -10, -11)],
      10.6,
      [0.83, 0.09, -0.5],
    )
    digit(
      [[45, 3, -11], grip(-36, 30, -16), grip(-10, 19, -26), grip(-6, 1, -23), grip(-13, -11, -10.5)],
      9.8,
      [0.62, 0.1, -0.81],
    )
    digit(
      [[39, 6, -20], grip(-50, 29, -30), grip(-34, 13, -31), grip(-32, -2, -21), grip(-39, -11, -9)],
      8.32,
      [0.41, 0.1, -0.9],
    )
    digit(
      [[26, -4, 14], grip(-63, -3, 23), grip(-41, -14, 27), grip(-15, -12, 21), grip(7, -7, 12.5)],
      12.5,
      [0.2, -0.22, 1],
    )
  }

  // Match the forearm's elliptical cuff, then ease away into the heel of
  // the palm. The slim overlap is internal, even at a bent wrist.
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x0 + x * h < 18; x++) {
        const px = x0 + x * h,
          py = y0 + y * h,
          pz = z0 + z * h,
          index = z * plane + y * nx + x
        const wrist =
          (Math.hypot(py / (right ? 27 : 21), pz / (right ? 21 : 27)) - 1) * 21 + 2 * ease(-px / 6)
        value[index] = mix(wrist, value[index], ease((px - 1) / 17))
      }
  const base = new THREE.Color(skin),
    warm = new THREE.Color(0xb85a35)
  const vein = new THREE.Color(0x755d43)
  const offsets = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1]
  const edges = [1, nx, plane]
  const flexes = []
  const midpoint = v()
  // Surface nets share a single vertex per crossed cell, so the back of
  // the hand runs cleanly into each knuckle, with no joint seams.
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        const o = z * plane + y * nx + x
        const inside = value[o] < 0
        let mixed = false
        for (let i = 1; i < 8; i++)
          if (value[o + offsets[i]] < 0 !== inside) {
            mixed = true
            break
          }
        if (!mixed) continue
        let px = 0,
          py = 0,
          pz = 0,
          weight = 0,
          count = 0
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 3; j++) {
            if ((i >> j) & 1) continue
            const a = o + offsets[i],
              b = a + edges[j]
            if (value[a] < 0 === value[b] < 0) continue
            const f = value[a] / (value[a] - value[b])
            px += (i & 1) + (j === 0 ? f : 0)
            py += ((i >> 1) & 1) + (j === 1 ? f : 0)
            pz += (i >> 2) + (j === 2 ? f : 0)
            weight += mix(thumb[a], thumb[b], f)
            count++
          }
        px = x0 + (x + px / count) * h
        py = y0 + (y + py / count) * h
        pz = z0 + (z + pz / count) * h
        let light = 1,
          warmth = 0,
          blue = 0
        // Subtle relief and warmth on the joints, fine extensor tendons visible
        // between the wrist and knuckles on the back of the scissor hand.
        for (const [a, b, c] of raised) {
          const d = (px - a) ** 2 + (py - b) ** 2 + (pz - c) ** 2
          if (d < 410) warmth += 0.78 * Math.exp(-d / 225)
        }
        if (right && pz > 10 && px < 82) {
          const ext = ease((pz - 10) / 8) * sin(Math.PI * ease((px - 6) / 76))
          const gap = 12 + px * 0.099
          const ridge = Math.pow(0.5 - 0.5 * cos((tau * (py + 1.1 * sin(px * 0.09))) / gap), 4)
          pz += ext * (1.74 * ridge - 0.54)
          light += ext * (0.21 * ridge - 0.104)
        }

        if (right && pz > 15) {
          // Low subcutaneous veins, constrained to the dorsal side.
          const branch = py - (5 + 6 * sin(px * 0.115) + 0.23 * (px - 33))
          const split = py - (6 - 0.4 * (px - 27) + 2 * cos(px * 0.25))
          const blood = Math.max(
            Math.exp((-branch * branch) / 11),
            Math.exp((-split * split) / 8) * ease((px - 17) / 21),
          )
          const weight = ease((pz - 15) / 5) * sin(Math.PI * ease(px / 65))
          blue = blood * weight * 0.38
          pz += blood * weight * 0.95
        }
        // Two folds across each interphalangeal joint. Pigmentation darkens
        // slightly at the flexion creases and shifts warm at the knuckles.
        for (const [a, b] of creases) {
          const x = px - a[0],
            y = py - a[1],
            z = pz - a[2]
          const r = x * x + y * y + z * z
          if (r > 165) continue
          const ax = b[0] - a[0],
            ay = b[1] - a[1],
            az = b[2] - a[2]
          const dist = (x * ax + y * ay + z * az) / sqrt(ax * ax + ay * ay + az * az)
          const groove = Math.exp(-((dist - 1) ** 2) / 1.5) + 0.38 * Math.exp(-((dist - 4) ** 2) / 1.9)
          light *= 1 - 0.27 * groove
        }
        if (!right && pz > 17 && px > 8 && px < 86) {
          const u = (px - 8) / 78
          const tension = ease((pz - 17) / 8) * sin(u * Math.PI)
          const ridge = bell((py - 2 + 7 * u + 3 * sin(6 * u)) / 4)
          const hollow = bell((py + 5 + 7 * u + 3 * sin(6 * u)) / 6)
          pz += tension * (1.32 * ridge - 0.92 * hollow)
          light += tension * (0.13 * ridge - 0.16 * hollow)
          blue = 0.32 * tension * bell((py - 1 - 5 * u + 2 * sin(11 * u)) / 2)
        }
        // Approximate the contact darkening in the gaps between fingers from
        // the curvature of the same field used for the surface.
        if (y > 2 && z > 2 && x > 2 && y < ny - 3 && z < nz - 3 && x < nx - 3) {
          const lap =
            value[o + 2] +
            value[o - 2] +
            value[o + 2 * nx] +
            value[o - 2 * nx] +
            value[o + 2 * plane] +
            value[o - 2 * plane] -
            6 * value[o]
          light *= 1 - clamp(-lap * 0.058, 0.4)
        }
        const col = base.clone().lerp(warm, clamp(warmth, 1)).lerp(vein, blue)
        midpoint.set(px * 0.001, py * 0.001, pz * 0.001)
        id[o] = s.point(midpoint, col, light)
        flexes.push(weight / count)
        for (let j = 0; j < 3; j++) {
          if (value[o + edges[j]] < 0 === inside) continue
          const u = edges[(j + 1) % 3],
            w = edges[(j + 2) % 3]
          const a = id[o],
            b = id[o - u],
            c = id[o - u - w],
            d = id[o - w]
          if (b < 0 || c < 0 || d < 0) continue
          if (inside) s.i.push(a, b, c, a, c, d)
          else s.i.push(a, d, c, a, c, b)
        }
      }
  for (const [p, q, n, w, mobile] of nails) {
    const tip = v(...q)
    const axis = v(...q)
      .sub(v(...p))
      .normalize()
    const normal = v(...n)
    normal.addScaledVector(axis, -normal.dot(axis)).normalize()
    const side = v().crossVectors(normal, axis).normalize()
    // Gently convex nail plates follow the distal phalanx, with radiused
    // corners, a darker cuticle and the pale, slightly translucent free edge.

    const rows = [0, 0.04, 0.09, 0.23, 0.48, 0.74, 0.86, 0.91, 0.965, 1]
    const columns = 10
    for (let j = 0; j < rows.length; j++) {
      const t = rows[j]
      for (let i = 0; i <= columns; i++) {
        const f = (i / columns) * 2 - 1
        const half = w * (0.46 + 0.065 * sin(t * Math.PI))
        const sideStep = f * half
        const d = w * (-0.865 + 1.19 * t + f * f * (0.25 - 0.41 * t))
        const thickness = w * (0.771 + 0.048 * Math.max(0, -d / 10))
        const dome =
          sqrt(Math.max(0, thickness * thickness - sideStep * sideStep - Math.max(0, d) ** 2)) + 0.23
        const pos = tip
          .clone()
          .addScaledVector(axis, d)
          .addScaledVector(normal, dome)
          .addScaledVector(side, sideStep)
        const shade = 1 - 0.13 * f * f
        const color =
          t < 0.04 ? 0x985136 : t < 0.09 ? 0xb26e58 : t > 0.9 ? 0xe4bc94 : t > 0.84 ? 0xd7a481 : 0xc38772
        const k = s.point(pos.multiplyScalar(0.001), new THREE.Color(color), shade)
        flexes.push(mobile ? 1 : 0)
        if (i > 0 && j > 0) {
          const a = k - columns - 2,
            b = k - columns - 1
          s.i.push(a, k - 1, k, a, k, b)
        }
      }
    }
  }
  return flexes
}

function shears(root, m) {
  const tool = new THREE.Group()
  tool.name = 'Forged shears'
  tool.position.copy(pivot)
  tool.rotation.z = shearAngle
  root.add(tool)
  const moving = new THREE.Group()
  moving.name = 'Thumb blade'
  tool.add(moving)
  for (const side of [-1, 1]) {
    const body = new Surface()
    const z = side === -1 ? -0.0016 : 0.0016
    const y = 0.014 * side
    const path = Array.from({ length: 36 }, (_, i) =>
      v(
        -0.066 + (side === -1 ? 0.0129 : 0.014) * cos((i * tau) / 36),
        y + (side === -1 ? 0.0116 : 0.012) * sin((i * tau) / 36),
        z,
      ),
    )
    body.sweep(path, 0.00254, steel, 10, true)
    const shaft = [
      [-0.055, y],
      [-0.048, y],
      [-0.031, 0.005 * side],
      [-0.012, 0.002 * side],
      [0.002, 0],
    ]
    body.sweep(
      shaft.map(([x, y]) => v(x, y, z)),
      [0.0025, 0.003, 0.0033, 0.004, 0.0034],
      steel,
      10,
    )
    if (side === -1) {
      body.sweep(
        [
          v(-0.076, y - 0.007, z),
          v(-0.081, y - 0.009, z),
          v(-0.089, y - 0.009, z + 0.001),
          v(-0.094, y - 0.006, z + 0.004),
        ],
        [0.0025, 0.002, 0.002, 0.0021],
        steel,
        8,
      )
      body.oval(v(-0.094, y - 0.006, z + 0.004), [0.0025, 0.0024, 0.0024], steel)
    }
    // Each offset blade narrows to a fine point with a polished bevel.
    const blade = [
      [-0.009, 0.003, 0.001],
      [0, 0.005, 0.0016],
      [0.008, 0.0055, 0.0015],
      [0.026, 0.0049, 0.0014],
      [0.055, 0.0033, 0.001],
      [0.074, 0.0015, 0.00065],
      [0.078, 0, 0],
    ]
    body.loft(blade.length, 8, steel, (i, a) => {
      const [x, w, h] = blade[i]
      return [
        v(x, w * (cos(a) - side * 0.8), z + h * sin(a)),
        0.8 + 0.2 * cos(a),
        Math.abs(sin(a)) > 0.5 ? steel : 0xf2f6ff,
      ]
    })
    body.sweep(
      blade.slice(1).map(([x, w]) => v(x, 0.12 * side * w, z + 0.0008)),
      0.0006,
      0xfffdfa,
      6,
    )
    body.mesh(
      side === 1 ? moving : tool,
      m.metal,
      side === 1 ? 'Shears moving edge' : 'Shears fixed edge',
    )
  }
  const screw = new Surface()
  screw.oval(v(0, 0, 0.004), [0.0055, 0.0055, 0.003], 0xd6a654)
  screw.sweep([v(-0.003, -0.001, 0.0068), v(0.003, 0.001, 0.0068)], 0.00064, 0x413928, 6)
  screw.mesh(tool, m.metal, 'Pivot and screw')
  return moving
}

function makeComb(root, m) {
  const holder = new THREE.Group()
  holder.name = 'Barber comb'
  holder.position.copy(combGrip)
  holder.rotation.z = combAngle
  root.add(holder)
  const c = new Surface()
  const ebony = 0x211b16
  c.loft(5, 8, ebony, (i, a) => {
    const x = [-0.044, -0.041, 0.134, 0.137, 0.138][i]
    const w = [0.001, 0.004, 0.004, 0.003, 0.001][i]
    return [v(x, w * cos(a), w * 0.62 * sin(a))]
  })
  // A rounded solid handle leaves a real contact surface under the pads.
  const handle = [
    [-0.044, 0.001],
    [-0.041, 0.007],
    [-0.035, 0.01],
    [0.02, 0.01],
    [0.026, 0.009],
    [0.029, 0.006],
    [0.03, 0.001],
  ]
  c.loft(handle.length, 20, ebony, (i, a) => {
    const [x, h] = handle[i]
    const round = (n) => Math.sign(n) * Math.sqrt(Math.abs(n))
    return [v(x, -0.006 + h * round(cos(a)), 0.003 * round(sin(a)))]
  })
  for (let i = 0; i <= 29; i++) {
    const x = i < 10 ? 0.029 + 0.0047 * i : 0.076 + 0.00314 * (i - 10)
    const r = i === 0 || i === 29 ? 0.0022 : i < 10 ? 0.00124 : 0.00092
    c.sweep(
      [v(x, 0, 0), v(x, -0.006, 0), v(x, -0.022, 0), v(x, -0.026, 0), v(x, -0.027, 0)],
      [r, r, 0.8 * r, 0.53 * r, 0.06 * r],
      ebony,
      6,
    )
  }
  c.sweep([v(-0.035, 0.002, 0.00175), v(0.134, 0.002, 0.00175)], 0.0005, 0x906f45, 6)
  c.mesh(holder, m.ebonite, 'Fine and wide teeth')
}

function makeGrip(root, m, right) {
  const hand = new Surface()
  const skinMaterial = grain(false, right ? 93 : 0, 512)
  const flex = handShell(hand, right, skinMaterial.map)
  const obj = hand.mesh(
    root,
    skinMaterial,
    right ? 'Right hand and resting fingers' : 'Left hand and thumb',
  )
  if (!right) makeComb(root, m)
  const moving = right ? shears(root, m) : null
  const geom = obj.geometry
  const rest = geom.attributes.position
  const open = rest.clone()
  const p = v()
  for (let i = 0; i < rest.count; i++) {
    p.fromBufferAttribute(rest, i)
    if (right) {
      // Pivot the thumb with the second eye. The little finger responds
      // slightly to the grip pressure while the ring finger stays planted.
      if (flex[i])
        p.sub(pivot)
          .applyAxisAngle(Z, -0.318 * flex[i])
          .add(pivot)
      else p.y -= 0.0028 * ease((-p.y - 0.02) / 0.013) * ease((p.x - 0.06) / 0.05)
    } else {
      // The pads meet both faces of the comb during the downward stroke.
      const u = p.x - combGrip.x,
        w = p.y - combGrip.y
      const depth = -u * sin(combAngle) + w * cos(combAngle)
      // Unload the index fingertip on the return without losing the pinch.
      const along = u * cos(combAngle) + w * sin(combAngle)
      const release = 0.0016 * ease((along - 0.022) / 0.027) * ease(depth / 0.004)
      if (release > 0)
        rest.setXYZ(i, p.x - release * sin(combAngle), p.y + release * cos(combAngle), p.z)
      const weight = bell((depth + 0.006) / 0.028) * ease((p.x - 0.034) / 0.039)
      p.z -= 0.0009 * weight * Math.tanh(p.z / 0.009)
      p.y -= 0.001 * weight
    }
    open.setXYZ(i, p.x, p.y, p.z)
  }
  if (!right) geom.computeVertexNormals()
  const pose = new THREE.BufferGeometry()
  pose.setIndex(geom.index)
  pose.setAttribute('position', open)
  pose.computeVertexNormals()
  geom.morphAttributes.position = [open]
  geom.morphAttributes.normal = [pose.attributes.normal]
  obj.updateMorphTargets()
  return (amount) => {
    if (moving) moving.rotation.z = -0.318 * amount
    obj.morphTargetInfluences[0] = amount
  }
}
