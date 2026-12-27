import * as THREE from 'three'

// Drives the arms of the barber's rig. The haircut is choreographed as a path
// for the points of the shears and the comb. Each hand follows its tool and
// the elbow and shoulder follow the hand. Coordinates are in metres.
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const tau = 2 * Math.PI
const { sin, cos, sqrt } = Math
const steel = 0xbec9ce
const pivot = v(0.155, 0.053, -0.013)
const shearAngle = 1.01
// The comb lies below the knuckles, between the thumb and the fingers.
// Both the grip of the rig and the teeth follow this local tool coordinate frame.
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
  mesh(root, material, name) {
    const g = new THREE.BufferGeometry()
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

const ease = (x) => {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}
const mix = (a, b, x) => a + (b - a) * x
const Z = v(0, 0, 1)

// Follow the customer's temple. Fallen clippings use the same contact point
// at the instant the blades close, even after the barber has pulled back.
export function cuttingPoint(out, arc, t, opening = 0) {
  return out.set(
    -0.109 * cos(arc) - 0.0025 * opening,
    0.009 + 0.153 * sin(arc) + 0.002 * sin(9 * t),
    0.012 + 0.005 * sin(2.26 * t),
  )
}

/** Two-bone solve on the skeleton. `rest` holds the joints of the pose in
 * which the figure was tailored, where every bone has an identity rotation. */
function makeLimb(root, bones, rest, side) {
  const right = side === 'R'
  const name = right ? 'Right' : 'Left'
  const joint = (part) => bones[side + '_' + part]
  const [S, E, W] = ['shoulder', 'elbow', 'wrist'].map((k) => v(...rest[k]))
  const hold = v(...rest.tool)
  const restHand = new THREE.Quaternion(...rest.hand)
  const upper = E.distanceTo(S),
    lower = W.distanceTo(E)
  const home = joint('upper').position.clone()
  const grip = new THREE.Group()
  grip.name = right ? 'Scissor grip' : 'Comb grip'
  root.add(grip)
  joint('lower').name = name + ' forearm'
  const basis = new THREE.Matrix4(),
    x = v(),
    y = v(),
    z = v()
  function frame(out, along, normal) {
    x.copy(along).normalize()
    z.crossVectors(x, normal).normalize()
    y.crossVectors(z, x)
    return out.setFromRotationMatrix(basis.makeBasis(x, y, z))
  }
  const q = () => new THREE.Quaternion()
  const upper0 = v().subVectors(E, S),
    lower0 = v().subVectors(W, E)
  const plane0 = v().crossVectors(upper0, lower0)
  const undoUpper = frame(q(), upper0, plane0).invert(),
    undoLower = frame(q(), lower0, plane0).invert(),
    undoHand = restHand.clone().invert()
  const qUpper = q(),
    qLower = q(),
    qHand = q(),
    qBone = q(),
    qSpin = q(),
    a = q(),
    b = q(),
    inverse = q()
  const euler = new THREE.Euler(0, 0, 0, 'YZX')
  const shoulder = v(),
    elbow = v(),
    wrist = v(),
    axis = v(),
    pole = v(),
    along = v(),
    second = v(),
    plane = v(),
    offset = v()
  // The thumb travels with the moving ring of the shears.
  const thumb = joint('thumb1')
  const ring = (angle) =>
    v(-0.066, 0.014, 0)
      .applyAxisAngle(Z, shearAngle + angle)
      .add(pivot)
      .add(hold)
      .applyQuaternion(restHand)
      .add(W)
  const thumbAt = v()
  thumb.updateWorldMatrix(true, false)
  thumb.getWorldPosition(thumbAt)
  bones.body.parent?.worldToLocal(thumbAt)
  const ringRest = ring(0).sub(thumbAt).normalize()

  function solve(t, target, anchor, angle, yaw, roll, opening) {
    qHand.setFromEuler(euler.set(roll, yaw, angle))
    grip.quaternion.copy(qHand)
    wrist.copy(target).sub(offset.copy(anchor).add(hold).applyQuaternion(qHand))
    shoulder.copy(S)
    shoulder.y += 0.002 * sin(2.8 * t)
    axis.subVectors(wrist, shoulder)
    // The shoulder blade glides forward before the elbow locks straight.
    const slack = axis.length() - (upper + lower) * 0.985
    if (slack > 0) shoulder.addScaledVector(axis.normalize(), Math.min(slack, 0.05))
    axis.subVectors(wrist, shoulder)
    const d = THREE.MathUtils.clamp(axis.length(), 0.12, upper + lower - 0.001)
    axis.normalize()
    wrist.copy(shoulder).addScaledVector(axis, d)
    grip.position.copy(wrist).add(offset.copy(hold).applyQuaternion(qHand))
    // Law of cosines. Both elbows hang low, the left one ahead of the ribs.
    const near = (upper * upper - lower * lower + d * d) / (2 * d)
    if (right) pole.set(-0.37, -1, 0.78)
    else {
      // Use the grip axis of the skinned hand to find a relaxed elbow
      // on the reach circle. Keep some weight below the wrist on the lift.
      pole.set(-1, 0, 0).applyQuaternion(qHand)
      pole.y -= 0.14
    }
    pole.addScaledVector(axis, -axis.dot(pole)).normalize()
    elbow
      .copy(shoulder)
      .addScaledVector(axis, near)
      .addScaledVector(pole, sqrt(Math.max(0, upper * upper - near * near)))
    along.subVectors(elbow, shoulder)
    second.subVectors(wrist, elbow)
    plane.crossVectors(along, second)
    frame(qUpper, along, plane).multiply(undoUpper)
    frame(qLower, second, plane).multiply(undoLower)
    qBone.multiplyQuaternions(qHand, undoHand)
    // Share the turn of the wrist along the forearm, as the radius does.
    second.normalize()
    a.multiplyQuaternions(qBone, inverse.copy(qLower).invert())
    let twist = 2 * Math.atan2(a.x * second.x + a.y * second.y + a.z * second.z, a.w)
    twist = Math.atan2(sin(twist), cos(twist))
    joint('upper').position.copy(home).add(offset.subVectors(shoulder, S))
    joint('upper').quaternion.copy(qUpper)
    a.multiplyQuaternions(qSpin.setFromAxisAngle(second, twist * 0.25), qLower)
    joint('lower').quaternion.multiplyQuaternions(inverse.copy(qUpper).invert(), a)
    b.multiplyQuaternions(qSpin.setFromAxisAngle(second, twist * 0.7), qLower)
    joint('twist').quaternion.multiplyQuaternions(inverse.copy(a).invert(), b)
    joint('hand').quaternion.multiplyQuaternions(inverse.copy(b).invert(), qBone)
    if (right) {
      thumb.quaternion.setFromUnitVectors(
        ringRest,
        offset
          .copy(ring(-0.318 * opening))
          .sub(thumbAt)
          .normalize(),
      )
      joint('little').rotation.z = 0.05 * opening
    } else joint('index').rotation.x = -0.05 * opening
  }
  return { grip, solve }
}

/** @param rig bones by joint name, and the rest pose written by the studio. */
export function makeArms(rig) {
  const root = new THREE.Group()
  root.name = 'Monty’s tools'
  const mat = (roughness, metalness = 0) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness })
  const materials = { ebonite: mat(0.25, 0.08), metal: mat(0.2, 0.92) }
  const cutter = makeLimb(root, rig.bones, rig.arms.R, 'R')
  const comber = makeLimb(root, rig.bones, rig.arms.L, 'L')
  const blade = shears(cutter.grip, materials)
  makeComb(comber.grip, materials)
  const point = v(),
    gate = v(),
    tip = v(),
    guide = v()
  const cutAnchor = pivot.clone().add(v(0.052 * cos(shearAngle), 0.052 * sin(shearAngle), 0))
  const combAnchor = combGrip.clone().add(v(0.096, -0.026, 0).applyAxisAngle(Z, combAngle))
  const center = v(0.24, 1.383, 0.02)
  const rest = v()
  /** work: 1 while cutting. At 0 both tools wait low in front of the apron. */
  function update(t, target = center, work = 1) {
    const idle = 1 - work
    // A pass up the temple, retreat with the blades closed, then sweep the
    // comb over the crown. Reversing the reach starts the next pass.
    const phase = (t + 0.89) % 6.6
    const cutting = 1 - ease((phase - 2.75) / 0.9) + ease((phase - 5.25) / 1.35)
    const pass = ease(phase / 3) - ease((phase - 3.35) / 1.5)
    const feed = 0.5 - 0.5 * cos(tau * phase * 2.1 + 2.7 + 0.5 * sin(2.3 * t))
    const opening = feed * (1 - ease((phase - 2.68) / 0.25)) * ease(phase / 0.2)
    const arc = 0.29 + 0.57 * pass + 0.05 * sin(t * 1.51) + 0.045 * sin(0.46 * t)
    const angle = Math.atan2(0.161 * cos(arc), 0.117 * sin(arc))
    cuttingPoint(tip, arc, t, opening)
    gate.set(-0.236 + 0.011 * sin(2 * t), -0.095 + 0.014 * cos(t * 1.61), 0.083)
    point.copy(target).add(gate.lerp(tip, cutting))
    if (idle) point.lerp(rest.set(0.02, 1.2 + 0.006 * sin(1.7 * t), 0.24), idle)
    blade.rotation.z = -0.318 * opening
    cutter.solve(
      t,
      point,
      cutAnchor,
      mix(mix(-0.1, angle - shearAngle + 0.11, cutting), -0.15, idle),
      0.2,
      mix(mix(-0.3, -0.813, cutting), -0.35, idle) + 0.12 * work * sin(t * 1.6),
      opening * work,
    )
    // Let the elbow start the lift before the teeth leave the temple.
    // The wrist rolls back as the comb lifts free of the crown.
    const reach = ease((phase - 2.44) / 0.93) * (1 - ease((phase - 5.02) / 1.15))
    const brushing = ease((phase - 2.55) / 0.93) * (1 - ease((phase - 5.08) / 1.15))
    const stroke = ((phase - 3.18) * tau) / 1.13
    const swing = 0.5 - 0.5 * cos(stroke)
    const rising = ease((sin(stroke) + 0.25) / 0.75)
    tip.set(-0.022 + 0.034 * swing, 0.18 - 0.03 * rising - 0.006 * swing, -0.063 + 0.094 * swing)
    guide.set(-0.063 + 0.009 * cos(2 * t), 0.105 + 0.012 * sin(1.9 * t), -0.141)
    point.copy(target).add(guide.lerp(tip, brushing))
    const lift = sin(Math.PI * brushing)
    point.x -= 0.007 * lift
    point.y += 0.009 * lift
    if (idle) point.lerp(rest.set(0.1, 1.42 + 0.005 * sin(1.3 * t), -0.04), idle)
    comber.solve(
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
