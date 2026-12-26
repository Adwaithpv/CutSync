import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI, sqrt, abs, exp } = Math
const tau = PI * 2,
  up = new THREE.Vector3(0, 1, 0)
const p = (x, y, z) => new THREE.Vector3(x, y, z)
const mix = (a, b, t) => a + (b - a) * t
const bell = (t) => exp(-t * t)
const tauCurve = (pts) => new THREE.CatmullRomCurve3(pts.map((v) => p(...v)))

// A section stores height, half-width, half-depth and sagittal offset in metres.
// Interpolate the sections with continuous tangents and real (unequal) spacing.
function profile(keys, y) {
  const i = keys.findIndex((k) => k[0] >= y)
  if (i <= 0) return keys[i === 0 ? 0 : keys.length - 1].slice(1)
  const a = keys[Math.max(0, i - 2)],
    b = keys[i - 1],
    c = keys[i],
    d = keys[Math.min(keys.length - 1, i + 1)]
  const dy = c[0] - b[0],
    t = (y - b[0]) / dy
  return [1, 2, 3].map(
    (j) =>
      mix(b[j], c[j], t * t * (3 - 2 * t)) +
      dy *
        t *
        (1 - t) *
        (((1 - t) * (c[j] - a[j])) / (c[0] - a[0]) - (t * (d[j] - b[j])) / (d[0] - b[0])),
  )
}
const shirtSize = [
  [0.867, 0.178, 0.119, -0.017],
  [0.927, 0.184, 0.128, -0.012],
  [1.033, 0.161, 0.107, 0.002],
  [1.064, 0.162, 0.106, 0.004],
  [1.101, 0.174, 0.114, 0.005],
  [1.214, 0.171, 0.113, 0.011],
  [1.305, 0.191, 0.12, 0.013],
  [1.405, 0.207, 0.125, 0.009],
  [1.482, 0.223, 0.111, -0.003],
  [1.513, 0.206, 0.102, -0.002],
  [1.536, 0.151, 0.09, -0.002],
  [1.548, 0.112, 0.074, 0.001],
  [1.565, 0.063, 0.058, 0.009],
]

// A tension crease has a compressed valley and a rounded lip to one side.
// The larger forms are modelled. Fine yarn and nap belong to the material.
const crease = (d) => bell(d + 0.8) - 0.69 * bell((d - 0.47) * 1.51)
function wrinkle(x, y) {
  const side = x < 0 ? -1 : 1
  const d = abs(x)
  const gather = bell((d - 0.143) / 0.059)
  const underarm = y + 0.023 * side + 0.45 * Math.max(0, 0.162 - d)
  const line = y + 0.009 * sin(x * 16 + side * 0.3) + 0.032 * d
  return (
    gather *
      (0.0055 * crease((underarm - 1.353) / 0.014) +
        0.0033 * crease((underarm - 1.305) / 0.01) +
        0.006 * crease((line - 1.166 - 1.85 * d * d) / 0.011) +
        0.005 * crease((line - 1.117 + 0.18 * d) / 0.013)) +
    0.0047 * crease((d - 0.046 - 0.64 * (1.52 - y)) / 0.011) * bell((y - 1.448) / 0.052) +
    0.003 * crease((d - 0.094 + 0.33 * (1.52 - y)) / 0.016) * bell((y - 1.451) / 0.075)
  )
}
function shirt(x, y) {
  const [width, depth, offset] = profile(shirtSize, y)
  const lateral = abs(x) / width
  const shoulder = bell((y - 1.425) / 0.084)
  const waist = bell((y - 1.1) / 0.077)
  const fold = 0.003 * sin(x * 99 + y * 5) * cos(y * 21 + x * 12) + 0.0018 * sin(x * 196 - y * 11)
  return (
    offset +
    depth * sqrt(Math.max(0.001, 1 - lateral * lateral)) +
    0.011 * shoulder * bell((abs(x) - 0.087) / 0.053) +
    0.004 * shoulder * sin(lateral * 17 - 42 * y) +
    waist * 0.005 * sin(y * 139 + 8 * lateral) +
    fold * (0.5 + waist) +
    wrinkle(x, y)
  )
}

function cloth(base, kind = 'linen') {
  const terry = kind === 'terry',
    washed = kind === 'canvas'
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  const data = ctx.createImageData(256, 256)
  let state = 4158
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647 - 0.5
  const yarn = Float32Array.from({ length: 256 }, random)
  const lattice = Float32Array.from({ length: 256 * 256 }, random)
  const sample = (x, y) => lattice[(x & 255) + 256 * (y & 255)]
  function noise(x, y, size) {
    const u = x / size,
      v = y / size,
      i = Math.floor(u),
      j = Math.floor(v)
    // Repeat at a power-of-two period to keep the swatch seamless.
    const mask = 256 / size - 1
    const a = sample(i & mask, j & mask),
      b = sample((i + 1) & mask, j & mask)
    const c = sample(i & mask, (j + 1) & mask),
      d = sample((i + 1) & mask, (j + 1) & mask)
    return mix(mix(a, b, u - i), mix(c, d, u - i), v - j)
  }
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const weave =
        sin(x * 0.5 * PI) * cos(y * PI) + 0.55 * cos(y * 0.5 * PI) + 0.65 * cos((x - y) * 0.25 * PI)
      const nap = noise(x, y, 2) * 0.5 + noise(x, y, 4) * 0.5 + noise(x, y, 8) * 0.4
      const dye = noise(x, y, 64) * 0.85 + noise(x, y, 32) * 0.43 + noise(x, y, 16) * 0.38
      const fleck = random() * (terry ? 120 : washed ? 78 : 35)
      const fiber = (yarn[x] + 0.56 * yarn[255 - y]) * (terry ? 12 : washed ? 24 : 11)
      const a =
        (washed ? 177 : terry ? 219 : 233) +
        weave * (terry ? 6 : washed ? 21 : 11) +
        fleck +
        fiber +
        (terry ? 72 : washed ? 58 : 27) * nap +
        (washed ? 69 : terry ? 32 : 25) * dye
      const index = (y * 256 + x) * 4
      data.data[index] = a + (washed ? 16 : 4) * dye
      data.data[index + 1] = a
      data.data[index + 2] = a - (washed ? 24 : 6) * dye
      data.data[index + 3] = 255
    }
  }
  ctx.putImageData(data, 0, 0)
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return new THREE.MeshStandardMaterial({
    color: base,
    roughness: washed ? 0.78 : 0.88,
    map,
    bumpMap: map,
    bumpScale: terry ? 0.005 : washed ? 0.003 : 0.0016,
    side: THREE.DoubleSide,
    vertexColors: true,
  })
}

export function makeUniform(atlas) {
  const root = new THREE.Group()
  root.name = 'Monty uniform'
  const towel = new THREE.Group()
  towel.name = 'Cotton shoulder towel'
  root.add(towel)
  const cotton = cloth('#f8e4be'),
    denim = cloth('#3f5554', 'canvas'),
    terry = cloth('#ffefd3', 'terry')
  const material = (color, roughness = 0.8, metalness = 0) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      vertexColors: true,
      side: THREE.DoubleSide,
    })
  const silk = cloth('#b62f19')
  silk.roughness = 0.46
  const thread = material('#b88e5d'),
    brass = material('#d99c57', 0.32, 0.69),
    walnut = material('#431e12', 0.46)
  const skin = material(atlas ? '#fff6ef' : '#ab5b30', 0.76),
    button = material('#ffe2ac', 0.42),
    red = material('#ac3320', 0.33)
  const pants = material('#2d2925'),
    leather = material('#231a17', 0.46),
    steel = material('#a8b2aa', 0.25, 0.86)
  const batches = new Map()
  if (atlas) skin.map = atlas
  function add(mat, g) {
    if (!g.getAttribute('color')) {
      const colors = new Float32Array(g.getAttribute('position').count * 3)
      colors.fill(1)
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    }
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push(g)
  }
  function ellipsoid(mat, x, y, z, a, b, c) {
    add(mat, new THREE.SphereGeometry(1, 16, 12).scale(a, b, c).translate(x, y, z))
  }
  function rod(mat, a, b, radius, topRadius = radius, steps = 12) {
    const mid = a.clone().lerp(b, 0.5)
    const axis = b.clone().sub(a)
    const g = new THREE.CylinderGeometry(topRadius, radius, axis.length(), steps)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()))
    add(mat, g.translate(mid.x, mid.y, mid.z))
  }
  function trim(mat, fn, radius = 0.001, n = 32) {
    const pts = Array.from({ length: n + 1 }, (_, i) => fn(i / n))
    add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, radius, 5, false))
  }
  // Fabric panels have their own grain direction. Local ambient occlusion at
  // folds, pockets and the neck is baked into the vertices.
  function panel(mat, cols, rows, point, grain = [1, 1], shade = () => 1) {
    const pts = [],
      uv = [],
      ids = [],
      colors = []
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = j / rows
        const pos = point(u, v)
        pts.push(pos.x, pos.y, pos.z)
        if (mat === skin && atlas) uv.push((457 + 149 * sin(tau * u)) / 1774, 1 - (839 - 134 * v) / 887)
        else uv.push(u * grain[0], v * grain[1])
        const tone = shade(u, v, pos)
        if (typeof tone === 'number') colors.push(tone, tone, tone)
        else colors.push(...tone)
        if (i && j) {
          const k = j * (cols + 1) + i
          ids.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1)
        }
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setIndex(ids)
    g.computeVertexNormals()
    add(mat, g)
  }

  // The collar band closes the neckline just below the jaw.
  panel(
    cotton,
    84,
    73,
    (u, v) => {
      const a = tau * u
      const y = mix(0.867, 1.563, v) - 0.058 * Math.max(cos(a), 0) ** 5 * v ** 8
      const [w, d, z] = profile(shirtSize, y)
      const folds = wrinkle(w * sin(a), y)
      const x = (w + 0.7 * folds) * sin(a)
      return p(x, y, cos(a) > 0 ? shirt(w * sin(a), y) : z + (d + folds) * cos(a))
    },
    [5.8, 3.8],
    (u, v, q) =>
      1 -
      0.35 * bell((q.y - 1.51) / 0.07) -
      0.28 * bell((q.y - 1.11) / 0.036) -
      0.25 * bell((q.y - 1.36) / 0.07) -
      0.2 * bell((q.y - 1.38) / 0.09) * bell((abs(q.x) - 0.18) / 0.045) +
      Math.min(0, wrinkle(q.x, q.y) * 43),
  )
  const neckSize = [
    [1.483, 0.087, 0.072, 0.012],
    [1.517, 0.081, 0.073, 0.012],
    [1.545, 0.068, 0.066, 0.012],
    [1.571, 0.062, 0.061, 0.013],
    [1.598, 0.059, 0.056, 0.014],
    [1.623, 0.055, 0.053, 0.014],
    [1.649, 0.046, 0.046, 0.016],
    [1.674, 0.037, 0.038, 0.019],
  ]
  const neckCord = (a, y) =>
    bell((abs(sin(a)) - 0.19 - (y - 1.511) * 5.24) / 0.174) * bell((y - 1.572) / 0.069)
  panel(
    skin,
    52,
    24,
    (u, v) => {
      const y = mix(1.483, 1.674, v),
        [w, d, o] = profile(neckSize, y)
      const a = tau * u
      const muscle = 0.0052 * neckCord(a, y) + 0.0037 * bell(sin(a) / 0.27) * bell((y - 1.551) / 0.009)
      return p((w + muscle) * sin(a) + 0.013 * (v - 0.25), y, o + (d + muscle) * cos(a))
    },
    [1, 1],
    (u, v, q) =>
      0.85 +
      0.14 * neckCord(tau * u, q.y) -
      0.39 * bell((q.y - 1.6) / 0.035) -
      0.18 * bell((q.y - 1.526) / 0.026) -
      0.23 * bell(q.x / 0.039) * bell((q.y - 1.568) / 0.049),
  )
  const band = (u, v) => {
    const a = tau * u,
      dip = 0.021 * Math.max(cos(a), 0) ** 3
    return p(
      (0.113 - 0.036 * v) * sin(a),
      1.504 + 0.048 * v - dip + 0.002 * sin(a * 3),
      0.012 + (0.122 - 0.046 * v + 0.003 * bell((v - 0.2) / 0.18)) * cos(a),
    )
  }
  panel(cotton, 52, 9, band, [2.6, 0.3], (u, v) => 0.53 - 0.18 * v - 0.13 * bell((v - 0.17) / 0.15))
  panel(
    cotton,
    52,
    4,
    (u, v) => {
      const q = band(u, 1)
      q.x *= 1 - 0.21 * v
      q.z -= 0.014 * cos(u * tau) * v
      q.y -= 0.009 * v
      return q
    },
    [2.6, 0.07],
    (u, v) => 0.49 - 0.28 * v,
  )
  trim(cotton, (t) => band(t, 0.994), 0.00125)
  trim(thread, (t) => band(t, 0.935), 0.00071)
  for (const s of [-1, 1]) {
    // Keep the shirt socket inside the continuous rounded moving sleeve.
    ellipsoid(cotton, s * 0.16, 1.48, 0, 0.073, 0.069, 0.075)
    const placket = (u, v) => {
      const y = mix(1.327, 1.485, v)
      const x = s * (0.017 * u - 0.001)
      const z = Math.max(shirt(x, y), 0.143 - (0.035 * Math.max(0, y - 1.418)) / 0.119)
      return p(x, y, z + 0.003 + 0.002 * cos(u * PI))
    }
    panel(cotton, 6, 22, placket, [0.12, 1.35])
    trim(thread, (t) => placket(0.87, t), 0.0006)
    const inside = tauCurve([
      [0.008, 1.506, 0.14],
      [0.044, 1.534, 0.098],
      [0.077, 1.552, 0.014],
      [0.058, 1.557, -0.047],
      [0, 1.566, -0.065],
    ])
    const outside = tauCurve([
      [0.068, 1.41, 0.158],
      [0.116, 1.484, 0.128],
      [0.105, 1.54, 0.001],
      [0.079, 1.534, -0.069],
      [0, 1.531, -0.095],
    ])
    const collar = (u, v) => {
      const q = inside.getPoint(v).lerp(outside.getPoint(v), u)
      q.y += 0.012 * sin(u * PI) + 0.004 * s * sin(v * 17 + u * 0.89)
      q.z +=
        0.01 * sin(u * PI) * cos(v * PI) +
        0.004 * s * crease((u - 0.69) / 0.28) * bell((v - 0.08) / 0.13)
      q.x *= s
      return q
    }
    panel(
      cotton,
      16,
      26,
      collar,
      [0.52, 1.95],
      (u, v, q) =>
        0.81 +
        0.14 * u -
        0.49 * bell(q.x / 0.061) * bell((q.y - 1.482) / 0.03) -
        0.25 * bell(q.x / 0.073) * bell((q.y - 1.511) / 0.044),
    )
    trim(thread, (t) => collar(t, 0.016), 0.00085)
    trim(thread, (t) => collar(0.96, t), 0.0007)
    trim(cotton, (t) => collar(0.018, t), 0.0015)
    trim(thread, (t) => collar(0.058, t), 0.00069)
    panel(
      cotton,
      4,
      19,
      (u, v) => {
        const q = collar(1, v)
        q.x -= s * u * 0.003
        q.y -= 0.004 * u
        q.z -= 0.019 * u
        return q
      },
      [0.1, 1.95],
      (u, v) => 0.46 - 0.23 * u,
    )
    trim(cotton, (t) => collar(t, 0), 0.0016)
    // A bias-cut return edge peeks out behind each gathered silk loop.
    panel(
      silk,
      12,
      9,
      (u, v) =>
        p(
          s * (0.008 + 0.058 * u - 0.004 * bell((v - 0.55) / 0.35)),
          1.48 + 0.006 * s * u + (0.019 + 0.039 * u) * (v - 0.54) + 0.004 * sin(6 * u + v),
          0.144 + 0.01 * u + 0.004 * sin(v * PI * 2 + u),
        ),
      [0.42, 0.35],
      (u, v) => 0.38 + 0.36 * u - 0.21 * bell((v - 0.5) / 0.27),
    )
    panel(
      silk,
      20,
      40,
      (u, v) => {
        const a = v * tau,
          along = sin(u * PI * 0.5)
        const h = 0.008 + 0.028 * along - 0.007 * along ** 11
        const dip = 0.008 * sin(PI * u) * bell((cos(a) - 0.23 * s) / 0.26)
        const pleat = 0.004 * crease((cos(a) + 0.49) / 0.27) * sin(PI * u)
        return p(
          s * (0.008 + 0.057 * along - 0.003 * (1 - cos(a) ** 2) * along + 0.003 * sin(a) * u),
          1.481 + 0.003 * s * along + h * cos(a) + 0.004 * sin(a * 2 + 0.6 * s) * along,
          0.158 +
            0.009 * along +
            (0.012 * cos(u * PI * 0.5) + 0.003 - dip + pleat) * sin(a) +
            0.002 * sin(a * 5 - 0.4 * s) * sin(PI * u),
        )
      },
      [0.6, 0.9],
      (u, v) =>
        0.51 +
        0.81 * sin(PI * u * 0.7) -
        0.39 * bell((cos(tau * v) - 0.23 * s) / 0.23) -
        0.25 * bell((cos(tau * v) + 0.56) / 0.15),
    )
    const strap = tauCurve([
      [0.102 * s, 1.385, 0.155],
      [0.103 * s, 1.431, 0.147],
      [0.107 * s, 1.514, 0.097],
      [0.094 * s, 1.551, 0.03],
      [0.076 * s, 1.55, -0.063],
      [0.045 * s, 1.49, -0.106],
      [0, 1.47, -0.112],
    ])
    const strapAt = (u, v) => {
      const q = strap.getPoint(v)
      q.x += 0.03 * (u - 0.5) * s
      q.z += 0.003 * sin(u * PI) - (u - 0.5) * 0.009
      return q
    }
    panel(
      denim,
      8,
      30,
      strapAt,
      [0.19, 2.8],
      (u, v) =>
        0.79 + 0.75 * bell(u / 0.1) + 0.65 * bell((u - 1) / 0.09) - 0.27 * bell((v - 0.16) / 0.11),
    )
    for (const u of [0.11, 0.89]) trim(thread, (t) => strapAt(u, t), 0.0006)
    // Rounded brass running buckle with leather keeper and polished rivet.
    const buckle = tauCurve([
      [-0.012, -0.012, 0],
      [0.012, -0.012, 0],
      [0.018, -0.009, 0],
      [0.018, 0.009, 0],
      [0.012, 0.012, 0],
      [-0.012, 0.012, 0],
      [-0.018, 0.009, 0],
      [-0.018, -0.009, 0],
      [-0.012, -0.012, 0],
    ])
    const fitting = (x, y, z) =>
      p((0.102 + x) * s, 1.393 + y - 0.105 * x, 0.157 + z - 0.33 * x - 0.12 * y)
    trim(
      brass,
      (t) => {
        const q = buckle.getPoint(t)
        return fitting(q.x, q.y, 0)
      },
      0.0021,
    )
    rod(brass, fitting(-0.018, 0, 0.003), fitting(0.018, 0, 0.003), 0.0021)
    panel(
      walnut,
      6,
      10,
      (u, v) =>
        fitting(
          0.025 * (u - 0.5),
          -0.041 + 0.028 * v + 0.0025 * sin(PI * u),
          0.0045 + 0.002 * sin(PI * u),
        ),
      [1, 1],
      (u, v) => 0.8 + 0.5 * bell((v - 0.1) / 0.085),
    )
    const rivet = fitting(0, -0.031, 0.008)
    ellipsoid(brass, rivet.x, rivet.y, rivet.z, 0.0055, 0.0055, 0.003)
  }
  // Small wrap under the knot catches light where the wings part.
  ellipsoid(silk, 0, 1.482, 0.142, 0.014, 0.016, 0.016)
  panel(
    silk,
    20,
    10,
    (u, v) => {
      const a = u * tau,
        curve = 0.98 + 0.19 * cos((v - 0.5) * tau)
      return p(
        0.012 * curve * sin(a) + 0.0018 * cos(v * PI),
        1.464 + 0.034 * v + 0.0017 * cos(2 * a) * sin(v * 8),
        0.161 + 0.011 * curve * cos(a) + 0.0018 * sin(10 * v + 2 * a),
      )
    },
    [0.52, 0.36],
    (u, v) => 0.88 + 0.1 * cos(3 * tau * u),
  )
  for (const y of [1.403, 1.443]) {
    const z = Math.max(shirt(0, y), 0.143 - (0.035 * Math.max(0, y - 1.418)) / 0.119) + 0.005
    rod(button, p(0, y, z), p(0, y, z + 0.003), 0.0065)
    for (const x of [-0.0017, 0.0017]) ellipsoid(walnut, x, y, z + 0.003, 0.0008, 0.001, 0.0006)
  }

  // Waxed canvas apron, tucked at the waist and draped over the thighs.
  const apronSize = [
    [0.573, 0.248, 0.178, 0.003],
    [0.849, 0.213, 0.151, -0.003],
    [0.924, 0.197, 0.14, -0.002],
    [1.033, 0.177, 0.125, 0.004],
    [1.077, 0.187, 0.136, 0.005],
    [1.175, 0.19, 0.136, 0.011],
    [1.295, 0.202, 0.14, 0.013],
    [1.37, 0.219, 0.148, 0.012],
  ]
  const apron = (u, y) => {
    const [w, d, z] = profile(apronSize, y)
    const open = clamp01((y - 1.064) / 0.306)
    const a = (u * 2 - 1) * mix(1.67, 0.61, Math.pow(open, 0.55))
    const pleat = sin(u * 24 + 0.9 * sin(y * 6)) * 0.006 + sin(u * 43 + 5 * y) * 0.0038
    const hip = bell((y - 1.116) / 0.046)
    const chest = bell((y - 1.307) / 0.077)
    const bias = 0.025 * sin(7 * u) + 0.046 * (u - 0.4)
    const drape =
      (0.006 * crease((y + bias - 1.12) / 0.017) +
        0.004 * crease((y + (0.3 - u) ** 2 * 0.19 - 1.111) / 0.016)) *
        hip +
      chest *
        (0.004 * crease((u - 0.16 - (1.37 - y) * 1.69) / 0.07) -
          0.004 * crease((u - 0.91 + (1.37 - y) * 2.93) / 0.079)) +
      0.0047 * bell((y - 1.22) / 0.12) * sin(10 * u + 16 * y)
    return p(
      (w + 0.41 * drape) * sin(a),
      y +
        0.006 * sin(8 * u + 0.4) * bell((y - 0.573) / 0.065) +
        (0.037 * (u - 0.49) ** 2 + 0.003 * sin(8 * u + 0.57)) * open * open,
      z +
        d * cos(a) +
        pleat * (1 - 0.59 * open) +
        drape +
        0.0023 * sin(104 * y + 6 * u) * bell((y - 1.08) / 0.09),
    )
  }
  function clamp01(v) {
    return Math.min(1, Math.max(0, v))
  }
  panel(
    denim,
    54,
    78,
    (u, v) => apron(u, mix(0.573, 1.37, v)),
    [1.94, 3.3],
    (u, v, q) => {
      const edge = Math.min(u, 1 - u)
      const weather =
        bell(edge / 0.026) + 0.58 * bell((v - 0.98) / 0.019) + 0.6 * bell((v - 0.02) / 0.021)
      const shade =
        0.68 +
        0.32 * bell((u - 0.49) / 0.33) -
        0.33 * bell((q.y - 1.067) / 0.018) -
        0.3 * bell((q.y - 1.368) / 0.011) * bell((edge - 0.12) / 0.079) -
        0.2 * bell((q.y - 0.946) / 0.049) * bell((u - 0.48) / 0.21) +
        0.18 * sin(11 * u + 28 * v) * bell((v - 0.65) / 0.22)
      return [shade + weather * 1.8, shade + weather * 0.87, shade + weather * 0.53]
    },
  )
  for (const y of [0.586, 1.348, 1.351, 1.367]) trim(thread, (t) => apron(t, y), 0.00076)
  trim(denim, (t) => apron(t, 1.37), 0.0021)
  for (const u of [0.01, 0.99]) {
    trim(thread, (t) => apron(u, mix(0.578, 1.37, t)), 0.00078, 60)
  }
  // Waist tie wraps behind the shirt and conceals the tucked-in seams.
  const belt = (u, v) => {
    const a = u * tau
    return p(
      (0.188 + 0.002 * sin(v * PI)) * sin(a),
      1.047 + 0.028 * v + 0.004 * cos(a * 4) + 0.002 * sin(6 * a),
      0.006 + (0.148 + 0.003 * sin(v * PI)) * cos(a),
    )
  }
  panel(
    denim,
    60,
    7,
    belt,
    [5, 0.16],
    (u, v) => 0.65 + 0.7 * bell((v - 0.06) / 0.13) + 0.6 * bell((v - 0.97) / 0.12),
  )
  trim(thread, (t) => belt(t, 0.85), 0.00087, 48)
  const pocket = (u, v) => {
    const q = apron(0.275 + 0.411 * u, 0.823 + 0.143 * v + 0.008 * (u - 0.5) ** 2)
    q.z += 0.003 + sin(u * PI) * (0.008 + 0.017 * v) + 0.0025 * sin(u * 24 + v * 0.4)
    return q
  }
  panel(denim, 24, 14, pocket, [1.28, 0.68], (u, v) => 0.83 + 0.24 * v + 0.65 * bell((v - 0.96) / 0.08))
  for (const v of [0.025, 0.91, 0.947]) trim(thread, (t) => pocket(t, v), 0.0008)
  for (const u of [0.02, 0.37, 0.98]) trim(thread, (t) => pocket(u, t), 0.00073)
  trim(denim, (t) => pocket(t, 1), 0.002)
  for (const u of [0.04, 0.37, 0.96]) {
    const q = pocket(u, 0.937)
    ellipsoid(brass, q.x, q.y, q.z + 0.001, 0.005, 0.005, 0.002)
  }
  // The tools are seated inside the open top of the pocket.
  const comb = pocket(0.33, 1)
  comb.z -= 0.009
  rod(red, comb.clone(), comb.clone().add(p(0.008, 0.081, 0)), 0.004)
  for (let i = 0; i < 19; i++) {
    const a = comb.clone().add(p(0.0004 * i, 0.0042 * i + 0.003, 0))
    rod(red, a, a.clone().add(p(0.026, -0.003, 0)), 0.00115, 0.00085, 5)
  }
  const brush = pocket(0.76, 1)
  brush.z -= 0.009
  rod(walnut, brush, brush.clone().add(p(0.005, 0.023, 0)), 0.011, 0.013)
  rod(steel, brush.clone().add(p(0.005, 0.023, 0)), brush.clone().add(p(0.006, 0.031, 0)), 0.013)
  for (let i = 0; i < 39; i++) {
    const a = i * 2.39996,
      r = sqrt(i / 39)
    rod(
      i % 3 ? thread : button,
      brush.clone().add(p(0.006 + 0.009 * r * cos(a), 0.031, 0.009 * r * sin(a))),
      brush.clone().add(p(0.012 + 0.023 * r * cos(a), 0.067 - r * 0.009, 0.022 * r * sin(a))),
      0.003,
      0.0035,
      5,
    )
  }
  // Tailored trousers and leather shoes, also visible in wide camera poses.
  ellipsoid(pants, 0, 0.884, -0.013, 0.177, 0.135, 0.12)
  for (const s of [-1, 1]) {
    panel(pants, 22, 33, (u, v) => {
      const y = mix(0.08, 0.929, v)
      const r =
        0.061 +
        0.028 * v +
        0.008 * bell((y - 0.83) / 0.14) +
        0.004 * cos(y * 112 + 4 * u) * bell((y - 0.493) / 0.09)
      return p(
        s * (0.139 - 0.055 * v) + r * sin(u * tau),
        y,
        -0.018 + r * 1.15 * cos(u * tau) + 0.026 * sin(v * PI),
      )
    })
    ellipsoid(leather, s * 0.137, 0.07, -0.012, 0.059, 0.066, 0.079)
    ellipsoid(leather, s * 0.137, 0.051, 0.063, 0.065, 0.044, 0.129)
    ellipsoid(walnut, s * 0.137, 0.021, 0.051, 0.069, 0.018, 0.149)
  }
  // Towelling follows the shoulder and then falls vertically on both sides.
  const path = tauCurve([
    [-0.097, 1.229, 0.185],
    [-0.082, 1.382, 0.177],
    [-0.107, 1.491, 0.115],
    [-0.142, 1.545, 0.069],
    [-0.151, 1.558, 0.01],
    [-0.151, 1.522, -0.075],
    [-0.137, 1.46, -0.13],
    [-0.118, 1.206, -0.154],
  ])
  const towelAt = (u, v) => {
    const q = path.getPointAt(v)
    const fold =
      0.0064 * cos(4.7 * PI * u + 2.5 * v + 1.2 * sin(v * 9 + u)) +
      0.0038 * cos(10 * PI * u - 0.65 * sin(v * 9)) +
      0.0013 * cos(26 * PI * u + v * 11) +
      0.0008 * sin(137 * u + 428 * v)
    const peak = bell((v - 0.51) / 0.13)
    q.x +=
      (u - 0.5) * (0.108 + 0.009 * peak - 0.041 * bell((v - 0.23) / 0.11)) +
      0.004 * sin(v * 19 + u * 2.17)
    q.z += fold * cos(v * PI) + 0.021 * (u - 0.5) * cos(v * PI)
    q.y += peak * (fold - 0.057 * abs(u - 0.5) ** 2) + (0.013 * sin(u * 5) - 0.012 * u) * (1 - peak)
    q.y -= 0.019 * peak * (1 - u) ** 2
    return q
  }
  function towelShade(u, v) {
    const edge = Math.min(v, 1 - v)
    const stripe =
      (edge > 0.039 && edge < 0.057) || (edge > 0.064 && edge < 0.078) || (edge > 0.083 && edge < 0.091)
    const tone =
      0.83 + 0.14 * sin(u * 19 + v * 5) + 0.05 * sin(89 * u + 181 * v) - 0.28 * bell((v - 0.72) / 0.18)
    return stripe ? [0.64 * tone, 0.086 * tone, 0.052 * tone] : tone
  }
  panel(terry, 44, 122, towelAt, [0.71, 5.81], towelShade)
  // The shorter edge folds under, leaving a second offset stripe by the fringe.
  panel(
    terry,
    24,
    18,
    (u, v) => {
      const q = towelAt(u, 0.164 * v)
      q.y -= 0.021 * (1 - v)
      q.z -= 0.01 * (1 - v)
      q.x += 0.013 * (1 - v)
      return q
    },
    [0.65, 1.06],
    (u, v) => 0.69 + 0.13 * sin(u * 18 + v),
  )
  for (const v of [0.006, 0.994]) {
    trim(terry, (t) => towelAt(t, v), 0.0025)
    for (let i = 0; i < 47; i++) {
      const q = towelAt(i / 46, v)
      rod(
        terry,
        q,
        q.clone().add(p(0.002 * cos(i), -0.011 + 0.003 * sin(i * 5), 0.002 * sin(i))),
        0.00134,
        0.001,
        4,
      )
    }
  }
  for (const u of [0, 1]) trim(terry, (t) => towelAt(u, t), 0.0028, 54)
  // One draw call per fabric or hardware type, despite the individual seams.
  for (const [mat, parts] of batches) {
    const geometry = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    // Lean toward the chair from the hips. Taper this offset to zero at the
    // shoulder sockets so the animated sleeves stay seated in every pose.
    const pos = geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      const load = clamp01((1.49 - y) / 0.54)
      const shift = load * load * (3 - 2 * load)
      const twist = 0.086 * shift
      pos.setXYZ(
        i,
        x * cos(twist) - z * sin(twist) - 0.028 * shift,
        y + 0.0055 * x * shift,
        x * sin(twist) + z * cos(twist) - 0.04 * shift,
      )
    }
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.castShadow = mesh.receiveShadow = true
    if (mat === terry) towel.add(mesh)
    else root.add(mesh)
  }
  return {
    root,
    update(t) {
      towel.position.z = 0.0012 * sin(t * 2.3) + 0.0007 * sin(t * 3.1)
      towel.position.y = 0.0014 * sin(t * 2.3)
    },
  }
}
