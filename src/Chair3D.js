import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI, abs, exp, pow, max, min, sqrt } = Math
const tau = 2 * PI
const bell = (value, width = 1) => exp(-((value / width) ** 2))
const vec = (...args) => new THREE.Vector3(...args)
const material = (color, roughness, metalness = 0, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...opts })

// Cracked, scuffed grain for the oxblood leather.
function hide() {
  const N = 512
  let seed = 439
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const out = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4
      const a = (x * tau) / N,
        b = (y * tau) / N
      const ripple = sin(3 * a + 8 * b + 2.8 * sin(4 * a)) + sin(12 * b + 3 * cos(3 * a))
      const scuff = pow(random(), 19)
      const grain = 220 + 58 * (random() - 0.5) + 3 * ripple + 42 * scuff + 3 * cos(8 * a + 12 * sin(b))
      out[i] = out[i + 1] = out[i + 2] = min(255, grain)
      out[i + 3] = 255
    }
  const tex = new THREE.DataTexture(out, N, N)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// Domed, edge-rounded leather panels. The seam depressions and button
// puckering are sculpted directly into the pad and lit by the room.
function cushion(w, h, d, R, back) {
  const g = new THREE.BoxGeometry(w, h, d, back ? 40 : 10, back ? 20 : 6, back ? 4 : 25)
  const pos = g.attributes.position,
    v = vec(),
    core = vec(),
    n = vec(),
    shades = []
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)

    core.x = THREE.MathUtils.clamp(v.x, R - w / 2, w / 2 - R)
    core.y = THREE.MathUtils.clamp(v.y, R - h / 2, h / 2 - R)
    core.z = THREE.MathUtils.clamp(v.z, R - d / 2, d / 2 - R)
    n.copy(v).sub(core).normalize()
    v.copy(core).addScaledVector(n, R)
    const x = (v.x * 2) / w,
      y = back ? (v.y * 2) / h : (v.z * 2) / d,
      side = back ? n.z : n.y
    const pad = (1 - x * x) * (1 - y * y)
    let depression = 0
    if (back)
      for (const q of [-0.65, 0, 0.65]) {
        const dx = x - q,
          dy = y - 0.03
        const radius = sqrt(dx * dx + 0.3 * dy * dy)
        depression += bell(radius, 0.13) * (1 + 0.19 * cos(6 * Math.atan2(dy, dx)))
      }
    const edge = abs(x) ** 3 + abs(y) ** 3
    const wrinkle = (sin(37 * x + 8 * y) + 0.58 * sin(26 * y + 2 * x)) * 0.00075 * edge
    v.addScaledVector(n, max(side, 0) * (pad * (back ? 0.016 : 0.007) - depression * 0.013) + wrinkle)
    const rubbed = max(0, edge - 0.54) * max(0, sin(x * 33 + y * 41) + cos(x * 4 + y * 8) + 0.29)
    const tint = 1 - depression * 0.62 + 0.079 * sin(17 * x + 6 * y) * edge
    shades.push(tint + rubbed * 0.092, tint + rubbed * 0.65, tint + rubbed * 0.81)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3))
  g.computeVertexNormals()
  return g
}
export function makeChair() {
  const root = new THREE.Group()
  root.name = 'Salon chair'
  const batches = new Map()
  function add(g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (rx || ry || rz)
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)))
    if (x || y || z) g.translate(x, y, z)
    if (!batches.has(m)) batches.set(m, [])
    batches.get(m).push(g)
  }
  const tube = (points, r, m, closed = false, segments = 22) =>
    add(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          points.map((p) => vec(...p)),
          closed,
        ),
        segments,
        r,
        8,
        closed,
      ),
      m,
    )
  const box = (w, h, d, r, m, ...pose) => add(new RoundedBoxGeometry(w, h, d, 2, r), m, ...pose)
  const blob = (x, y, z, m, sx, sy, sz) =>
    add(new THREE.SphereGeometry(1, 14, 9).scale(sx, sy, sz), m, x, y, z)
  const turned = (m, profile, z = 0) =>
    add(
      new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        28,
      ),
      m,
      0,
      0,
      z,
    )

  const grain = hide()
  const leather = material(0x821e13, 0.264, 0.04, {
    map: grain,
    bumpMap: grain,
    bumpScale: 0.00093,
    vertexColors: true,
  })
  const welt = material(0x55130d, 0.46)
  const steel = material(0xe1dfdc, 0.165, 0.92, { envMapIntensity: 1.62 })
  const iron = material(0x282220, 0.35, 0.73)
  const rubber = material(0x191713, 0.73)
  // The customer's legs arrive and leave with the customer.
  const trousers = material(0x191713, 0.73)
  const shoes = material(0x282220, 0.35, 0.73)
  const legs = new THREE.Group()

  // Cast pedestal, hydraulic column and brushed trim.
  turned(steel, [
    [0.26, 0.015],
    [0.264, 0.029],
    [0.257, 0.044],
    [0.17, 0.068],
    [0.12, 0.104],
    [0.095, 0.116],
    [0.094, 0.15],
    [0.079, 0.17],
    [0.075, 0.36],
    [0.064, 0.37],
    [0.064, 0.49],
    [0.11, 0.51],
  ])
  turned(rubber, [
    [0.249, 0.004],
    [0.264, 0.005],
    [0.264, 0.017],
    [0.251, 0.022],
  ])
  turned(iron, [
    [0.077, 0.19],
    [0.08, 0.2],
    [0.08, 0.36],
    [0.066, 0.384],
  ])
  turned(steel, [
    [0.08, 0.335],
    [0.083, 0.34],
    [0.083, 0.349],
    [0.079, 0.354],
  ])
  box(0.598, 0.052, 0.523, 0.021, iron, 0, 0.506, 0.023)
  box(0.622, 0.04, 0.547, 0.019, steel, 0, 0.542, 0.023)
  box(0.607, 0.106, 0.54, 0.045, welt, 0, 0.592, 0.022)
  box(0.57, 0.494, 0.115, 0.05, welt, 0, 0.848, -0.209, -0.09)
  box(0.492, 0.05, 0.07, 0.018, steel, 0, 1.06, -0.22)
  for (const sign of [-1, 1]) {
    box(0.026, 0.197, 0.027, 0.007, steel, sign * 0.084, 1.113, -0.2)
    const x = sign * 0.335
    tube(
      [
        [sign * 0.27, 0.522, 0.17],
        [x, 0.553, 0.175],
        [x, 0.608, 0.185],
        [x, 0.715, 0.222],
        [x, 0.803, 0.283],
      ],
      0.027,
      steel,
    )
    tube(
      [
        [sign * 0.269, 0.529, -0.164],
        [x, 0.56, -0.156],
        [x, 0.65, -0.151],
        [x, 0.8, -0.177],
      ],
      0.024,
      steel,
    )
    box(0.13, 0.049, 0.554, 0.023, iron, x, 0.785, 0.056)
    box(0.144, 0.067, 0.563, 0.032, steel, x, 0.803, 0.058)
    // Rolled-over chrome front and stitched oxblood bolster.
    box(0.129, 0.094, 0.114, 0.034, steel, x, 0.793, 0.293)
    box(0.119, 0.058, 0.03, 0.014, iron, x, 0.793, 0.343)
    const cap = new RoundedBoxGeometry(0.115, 0.052, 0.027, 3, 0.013)
    const p = cap.attributes.position,
      n = cap.attributes.normal
    for (let i = 0; i < p.count; i++) {
      // A convex chrome cap catches long highlights across the arm end.
      const nx = p.getX(i) / 0.058,
        ny = p.getY(i) / 0.027
      const sag = 0.011 * nx * nx + 0.004 * ny * ny
      p.setZ(i, p.getZ(i) - sag + 0.006)
      const v = vec().fromBufferAttribute(n, i)
      v.x += 0.38 * nx * v.z
      v.y += 0.3 * ny * v.z
      v.normalize()
      n.setXYZ(i, v.x, v.y, v.z)
    }
    add(cap, steel, x, 0.793, 0.352)
    add(cushion(0.147, 0.083, 0.555, 0.038, false), leather, x, 0.853, 0.055)
    const outer = [
      [0.04, 0.277],
      [0.065, 0.268],
      [0.072, 0.242],
      [0.072, 0.101],
      [0.072, -0.102],
      [0.072, -0.242],
      [0.065, -0.268],
      [0.04, -0.277],
    ]
    const piping = [
      ...outer,
      [0, -0.277],
      ...outer
        .slice()
        .reverse()
        .map(([p, z]) => [-p, z]),
      [0, 0.277],
    ]
    tube(
      piping.map(([p, z]) => [x + p, 0.842, 0.055 + z]),
      0.002,
      welt,
      true,
      42,
    )
    for (const flank of [-1, 1]) blob(x + 0.045 * flank, 0.793, 0.365, iron, 0.003, 0.003, 0.0013)
    tube(
      [
        [sign * 0.186, 0.51, 0.153],
        [sign * 0.21, 0.457, 0.291],
        [sign * 0.22, 0.192, 0.49],
        [sign * 0.22, 0.114, 0.6],
      ],
      0.018,
      steel,
    )
    blob(sign * 0.121, 0.249, 0.49, trousers, 0.079, 0.169, 0.093)
    blob(sign * 0.121, 0.172, 0.565, shoes, 0.081, 0.06, 0.161)
    blob(sign * 0.121, 0.126, 0.565, trousers, 0.082, 0.014, 0.162)
  }
  box(0.534, 0.038, 0.25, 0.018, steel, 0, 0.09, 0.606)
  box(0.51, 0.013, 0.23, 0.006, rubber, 0, 0.113, 0.606)

  add(cushion(0.398, 0.204, 0.126, 0.054, true), leather, 0, 1.238, -0.18)
  for (const x of [-0.129, 0, 0.129]) blob(x, 1.241, -0.116, welt, 0.008, 0.008, 0.004)
  const trim = []
  for (const s of [1, -1]) {
    trim.push(
      [s * 0.14, 1.238 + s * 0.101, -0.166],
      [s * 0.183, 1.238 + s * 0.088, -0.166],
      [s * 0.199, 1.238 + s * 0.05, -0.166],
      [s * 0.199, 1.238, -0.166],
      [s * 0.199, 1.238 - s * 0.05, -0.166],
      [s * 0.183, 1.238 - s * 0.088, -0.166],
      [s * 0.14, 1.238 - s * 0.101, -0.166],
      [0, 1.238 - s * 0.101, -0.166],
    )
  }
  tube(trim, 0.002, welt, true, 54)
  // Batch static trim and hardware by finish.
  for (const [finish, parts] of batches) {
    const geometries = parts.map((g) => (g.index ? g.toNonIndexed() : g))
    const combined = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries)
    const mesh = new THREE.Mesh(combined, finish)
    mesh.castShadow = mesh.receiveShadow = true
    ;(finish === trousers || finish === shoes ? legs : root).add(mesh)
  }
  root.add(legs)
  root.userData.legs = legs
  return root
}
