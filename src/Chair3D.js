import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI, abs, exp, pow, max, min, sqrt } = Math
const tau = 2 * PI
const bell = (value, width = 1) => exp(-((value / width) ** 2))
const vec = (...args) => new THREE.Vector3(...args)
const material = (color, roughness, metalness = 0, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...opts })

// A repeat of twelve yarn-dyed stripes. The cross grain is mapped to the
// cloth's pattern, so the weave and pinstripes travel with the folds.
function swatch(linen) {
  const N = 512
  let seed = linen ? 719 : 439
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const out = new Uint8Array(N * N * 4)
  const warp = Array.from({ length: N }, () => random() - 0.5)
  for (let y = 0; y < N; y++) {
    const weft = random() - 0.5
    const shift = 0.18 * sin(((tau * y) / N) * 4) + 0.13 * sin(((tau * y) / N) * 8)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4
      if (linen) {
        const phase = ((x + shift) * 12) / N
        const stripe = bell(phase - Math.round(phase), 0.018)
        const base =
          230 +
          2 * sin((5 * tau * y) / N + sin((x * 4 * tau) / N)) +
          2 * sin((9 * tau * x) / N + 2 * sin((tau * y) / N)) +
          11 * (weft + warp[x]) +
          ((x + y) % 2 ? 7 : -7) +
          18 * (random() - 0.5)
        out[i] = min(255, base - 119 * stripe)
        out[i + 1] = min(255, base - 109 * stripe)
        out[i + 2] = min(255, base - 102 * stripe)
      } else {
        const a = (x * tau) / N,
          b = (y * tau) / N
        const ripple = sin(3 * a + 8 * b + 2.8 * sin(4 * a)) + sin(12 * b + 3 * cos(3 * a))
        const scuff = pow(random(), 19)
        const grain =
          220 + 58 * (random() - 0.5) + 3 * ripple + 42 * scuff + 3 * cos(8 * a + 12 * sin(b))
        out[i] = out[i + 1] = out[i + 2] = min(255, grain)
      }
      out[i + 3] = 255
    }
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

const columns = 182,
  rows = 100

// Cross sections from the gathered collar down to the hem. Each row gives
// half-width, front and back depth, then heights at front, arm and back.
// The knees support the cloth higher than the apron falling between them.

const pattern = [
  [0.059, 0.06, -0.057, 1.213, 1.223, 1.231],
  [0.12, 0.096, -0.079, 1.189, 1.202, 1.209],
  [0.182, 0.12, -0.096, 1.144, 1.169, 1.173],
  [0.216, 0.135, -0.109, 1.1, 1.132, 1.129],
  [0.241, 0.148, -0.111, 1.055, 1.085, 1.096],
  [0.266, 0.163, -0.106, 1.01, 1.031, 1.03],
  [0.293, 0.187, -0.103, 0.969, 0.963, 0.96],
  [0.31, 0.224, -0.1, 0.928, 0.904, 0.868],
  [0.289, 0.326, -0.087, 0.871, 0.85, 0.796],
  [0.264, 0.399, -0.069, 0.812, 0.793, 0.712],
  [0.286, 0.471, -0.029, 0.788, 0.749, 0.657],
  [0.281, 0.537, -0.011, 0.753, 0.708, 0.601],
  [0.296, 0.559, 0.033, 0.705, 0.641, 0.567],
  [0.314, 0.576, 0.082, 0.603, 0.542, 0.52],
  [0.335, 0.611, 0.133, 0.475, 0.416, 0.45],
  [0.361, 0.64, 0.167, 0.346, 0.307, 0.384],
  [0.381, 0.662, 0.192, 0.235, 0.254, 0.308],
]
function section(t) {
  const n = pattern.length - 1,
    u = t * n,
    i = min(n - 1, Math.floor(u)),
    f = u - i
  const a = pattern[max(0, i - 1)],
    b = pattern[i],
    c = pattern[i + 1],
    d = pattern[min(i + 2, n)]
  return b.map(
    (v, j) =>
      v +
      0.5 *
        f *
        (c[j] - a[j] + f * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + f * (3 * (v - c[j]) + d[j] - a[j]))),
  )
}

function tailor() {
  const positions = [],
    uv = [],
    colors = [],
    indices = [],
    breath = []

  for (let j = 0; j <= rows; j++) {
    const t = j / rows - 0.045 * sin((tau * j) / rows)
    const [w, front, back, fy, sy, by] = section(t)
    for (let i = 0; i <= columns; i++) {
      const u = i / columns + 0.07 * sin((tau * i) / columns),
        a = (u - 0.5) * tau
      const radial = sin(a),
        along = cos(a),
        side = abs(radial),
        facing = max(0, along)
      const lap = bell(t - 0.65, 0.123)
      const drop = bell(t - 0.89, 0.22)
      const shoulder = bell(t - 0.173, 0.118)
      const chest = bell(t - 0.29, 0.18)
      const gather = bell(t - 0.047, 0.054)
      // The tucked back lies against the backrest. Across the knees and
      // shoulders the cloth falls over a broad elliptical section.
      const rounding = 1 - 0.105 * lap - 0.045 * shoulder - 0.027 * chest
      const edge = radial * pow(max(0.0001, side), rounding - 1)
      const r = along * pow(max(0.0001, abs(along)), rounding - 1)
      const wrist = bell(a + 0.9, 0.2) * bell(t - 0.497, 0.077)
      const palm = bell(a - 0.765, 0.19) * bell(t - 0.562, 0.095)
      const left = bell(a + 1.23, 0.39) * bell(t - 0.429, 0.094)
      const right = bell(a - 1.14, 0.4) * bell(t - 0.464, 0.09)
      const knee = bell(abs(a - 0.04) - 0.481, 0.212) * lap
      const cuff = left + right
      const up = min(1, t * 22)
      // Different tension on either shoulder. Only a few long folds run
      // below the sternum. Most of the gathers release under the collar.
      const fold = (x, b) => bell(x - b * 0.78, b * 1.43) - 0.95 * bell(x + b * 0.68, b * 0.61)
      const down = t * 0.44 + 0.058 * bell(t - 0.115, 0.135)
      const gatherLine = a + 0.055 * sin(a * 4) + t * 0.4
      const gathers =
        (sin(gatherLine * 33) + 0.52 * cos(a * 48 + t * 5) + 0.39 * sin(a * 59 - t * 12)) * gather
      const drape =
        fold(a + 0.41 + down, 0.053) * bell(t - 0.146, 0.143) +
        0.98 * fold(a + 0.23 - 0.48 * t, 0.059) * bell(t - 0.122, 0.112) +
        0.51 * fold(a - 0.1 + 0.31 * t, 0.046) * bell(t - 0.07, 0.085) +
        0.65 * fold(a - 0.21 + down * 0.36, 0.104) * bell(t - 0.155, 0.132) +
        0.48 * fold(a - 0.59 + down * 0.42, 0.088) * bell(t - 0.137, 0.104)
      // The customer's left forearm sits higher and closer to the body.
      // Cloth spanning both elbows is pulled into broad sloping folds.
      const leftSleeve =
        fold(t - 0.31 - 0.137 * (a + 0.9), 0.021) * bell(a + 0.954, 0.41) +
        fold(t - 0.416 - 0.12 * (a + 0.91), 0.025) * bell(a + 1.085, 0.47) +
        0.59 * fold(t - 0.486 - 0.18 * (a + 1.07), 0.029) * bell(a + 1.012, 0.31)
      const rightSleeve =
        0.52 * fold(t - 0.255 + 0.084 * (a - 0.65), 0.018) * bell(a - 1.046, 0.275) +
        0.75 * fold(t - 0.443 + 0.096 * (a - 1.31), 0.019) * bell(a - 1.061, 0.378)
      const slack =
        0.68 * fold(t - 0.487 + 0.141 * a + 0.097 * a * a, 0.028) * bell(a - 0.46, 0.537) +
        fold(t - 0.622 - 0.128 * a + 0.122 * a * a, 0.035) * bell(a + 0.2, 0.71) +
        0.57 * fold(t - 0.709 + 0.05 * a + 0.07 * a * a, 0.021) * bell(a - 0.2, 0.62)
      const hanging = (sin(a * 12 + t * 4) + 0.31 * cos(a * 19 - t * 4)) * drop
      const wrinkles =
        (sin(1 + 22 * a + t * 4) + 0.64 * cos(37 * a - 8 * t)) * shoulder +
        0.77 * sin(68 * t + 8 * a) * lap
      const pinch =
        fold(a + 0.825 - 0.34 * t, 0.085) * chest +
        0.47 * fold(a - 0.895 + 0.26 * t, 0.102) * bell(t - 0.222, 0.203)
      const tug = fold(t - 0.482 + 0.105 * a - 0.023 * a * a, 0.027) * bell(a - 0.69, 0.46)
      const elbow =
        fold(t - 0.458 + 0.108 * a - 0.065 * a * a, 0.037) * bell(a - 0.657, 0.392) +
        fold(t - 0.527 - 0.01 * a - 0.024 * a * a, 0.033) * bell(a + 0.31, 0.64)
      const hangs =
        fold(a + 0.312 + 0.26 * t + 0.065 * sin(t * 6), 0.086) * bell(t - 0.257, 0.172) +
        0.69 * fold(a - 0.243 + 0.27 * t, 0.037) * bell(t - 0.077, 0.09) +
        0.52 * fold(a - 0.7 - 0.18 * t, 0.147) * bell(t - 0.224, 0.148)
      const creased =
        fold(t - 0.285 + 0.183 * (a + 0.79), 0.016) * bell(a + 0.953, 0.491) +
        fold(t - 0.382 + 0.345 * (a + 0.828), 0.021) * bell(a + 1.026, 0.39) +
        fold(t - 0.427 + 0.216 * (a + 0.78), 0.02) * bell(a + 0.875, 0.361) +
        fold(t - 0.556 + 0.09 * a, 0.027) * bell(a - 0.336, 0.67)
      const gathered = (sin(49 * a + 8 * t) + 0.43 * cos(64 * a - 5 * t)) * bell(t - 0.037, 0.064)
      const shape =
        up *
        (0.004 * gathers +
          0.007 * drape +
          0.004 * leftSleeve +
          0.004 * rightSleeve +
          0.008 * slack +
          0.008 * pinch +
          0.008 * hanging +
          0.0013 * wrinkles +
          0.013 * tug +
          0.008 * elbow +
          0.022 * creased +
          0.023 * hangs +
          0.0028 * gathered)
      const sweep = (0.013 * t + 0.009 * bell(t - 0.248, 0.193)) * up
      const x =
        edge * w +
        radial * shape * 0.78 +
        sweep +
        0.006 * shoulder * sin(a * 2) -
        0.009 * left -
        0.006 * right +
        0.012 * radial * lap +
        0.01 * t ** 2
      const z =
        (front + back) * 0.5 +
        (front - back) * 0.5 * r +
        shape * along +
        0.021 * left +
        0.032 * right +
        0.062 * wrist +
        0.042 * palm -
        0.036 * bell(a + 0.599, 0.131) * bell(t - 0.395, 0.148) +
        0.025 * knee -
        0.019 * lap * bell(a, 0.22) +
        0.002 * chest * sin(5 * a) +
        0.013 * shoulder * radial
      const y =
        sy +
        (along > 0 ? fy - sy : by - sy) * abs(r) +
        (0.25 * shoulder + 0.39 * lap) * shape -
        0.003 * radial * shoulder +
        0.018 * radial * chest +
        0.007 * left +
        0.001 * right +
        0.031 * wrist +
        0.023 * palm +
        0.029 * knee -
        0.008 * slack -
        0.003 * leftSleeve -
        0.003 * rightSleeve -
        0.003 * tug -
        0.004 * elbow -
        0.004 * creased +
        0.014 * (sin(a * 4) + 0.47 * cos(a * 9)) * t ** 10
      positions.push(x, y, z)
      // Warp threads run across the cutting pattern. Spread them out
      // toward the neckline so they don't converge at a single point.
      const flat = 0.502 * bell(t, 0.231)
      const thread =
        u -
        (flat * radial) / tau +
        0.007 * t * along +
        0.0023 * sin(2 * a + 6 * t) +
        0.0006 * (leftSleeve - rightSleeve) +
        0.001 * slack -
        0.002 * cuff +
        0.003 * chest * sin(a * 2) -
        0.00085 * (creased + elbow) +
        0.004 * sin(a * 2 + 1.2) * bell(t - 0.444, 0.178)
      uv.push(thread * 7, t * 3.5)
      const valley =
        0.5 * max(0, -creased) +
        0.4 * max(0, -hangs) +
        0.21 * max(0, -tug) +
        0.17 * max(0, -elbow) +
        max(0, -drape) * 0.29 +
        max(0, -gathers) * 0.182 +
        max(0, -slack) * 0.44 +
        max(0, -leftSleeve) * 0.21 +
        max(0, -rightSleeve) * 0.24 +
        max(0, -pinch) * 0.28 +
        max(0, -hanging) * 0.125
      const shadow =
        0.34 * bell(t - 0.019, 0.038) +
        0.21 * bell(t - 0.458, 0.083) * facing ** 3 +
        0.34 * bell(t - 0.512, 0.053) * side ** 5 +
        0.23 * bell(a + 0.57, 0.16) * chest +
        0.24 * lap * bell(a, 0.19) +
        0.23 * side ** 4 +
        0.1 * bell(t - 0.297, 0.074) * facing +
        0.22 * bell(a - 0.873, 0.16) * chest
      const tint = max(0.195, 0.904 - valley - shadow - 0.047 * drop - 0.128 * lap)
      colors.push(tint, tint * (1 - 0.11 * shadow), tint * (1 - 0.27 * shadow))
      const swell = chest * 0.005 + 0.001 * shoulder
      breath.push(0.36 * swell * radial, 0.67 * swell, swell * facing)
      if (i < columns && j < rows) {
        const k = j * (columns + 1) + i
        indices.push(k, k + columns + 1, k + 1, k + 1, k + columns + 1, k + columns + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  const attr = (arr, n = 3) => new THREE.Float32BufferAttribute(arr, n)
  g.setAttribute('position', attr(positions))
  g.setAttribute('color', attr(colors))
  g.setAttribute('uv', attr(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  g.morphAttributes.position = [attr(breath)]
  g.morphTargetsRelative = true
  return g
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
  root.name = 'Salon chair and draped customer'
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

  const twill = swatch(true),
    grain = swatch(false)
  const cloth = material(0xf6e2c9, 0.91, 0, { map: twill, vertexColors: true, side: THREE.DoubleSide })
  const cape = new THREE.Mesh(tailor(), cloth)
  cape.name = 'Breathing linen'
  cape.castShadow = true
  cape.receiveShadow = true
  root.add(cape)
  const binding = material(0xdabb94, 0.85, 0, { side: THREE.DoubleSide }),
    seam = material(0xb69c7c, 0.86)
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
  const skin = material(0xc57b4b, 0.76, 0, { vertexColors: true, map: grain })
  // Anatomical neck section. The jaw is turned, the tendons run diagonally
  // downward toward the sternum, and the nape is almost against the chair.
  const rings = []
  for (let j = 0; j <= 34; j++) {
    const y = 1.199 + (0.136 * j) / 34
    const radius = 0.05 + 0.009 * bell(y - 1.209, 0.035) + 0.018 * bell(y - 1.319, 0.034)
    rings.push(new THREE.Vector2(j ? radius : 0.035, y))
  }
  const neck = new THREE.LatheGeometry(rings, 80)
  const col = [],
    pos = neck.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const a = Math.atan2(x, z)
    const f = max(0, cos(a))
    const front = a + 0.091
    const twist = (y - 1.205) * 6.61
    const left = bell(front + 0.14 + twist, 0.22)
    const right = bell(front - 0.28 - twist, 0.187)
    const hollow = bell(front - 0.14, 0.32) * bell(y - 1.233, 0.021)
    const larynx = bell(front, 0.215) * bell(y - 1.254, 0.012)
    const side = bell(abs(front) - 1.34, 0.47)
    const wrinkle = bell(y - 1.239 - (0.007 * x) / 0.06 - 0.009 * side, 0.0019)
    const offset = 0.0045 * left + 0.004 * right + 0.005 * larynx - 0.0035 * hollow - 0.0009 * wrinkle
    const jawShift = bell(y - 1.303, 0.061)
    pos.setXYZ(
      i,
      x + offset * sin(a) - 0.0065 * jawShift,
      y,
      z + offset * cos(a) + 0.005 * f - 0.0045 + 0.002 * jawShift,
    )
    const jaw = bell(y - 1.28 + (0.01 * x) / 0.06, 0.024)
    const under = bell(y - 1.221, 0.013)
    const ao = 1 - 0.61 * jaw * (0.33 + 0.67 * f) - 0.31 * under - 0.14 * side
    const tone = ao * (1 + 0.29 * left + 0.2 * right - 0.29 * hollow + 0.16 * larynx - 0.08 * wrinkle)
    col.push(tone, tone * 0.93, tone * 0.88)
  }
  neck.computeVertexNormals()
  neck.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  add(neck, skin)

  // Cut on a bias to leave room under the chin. Two turned cotton ridges
  // and the small overlapping flap follow the same uneven neck opening.
  function band(a, row) {
    const r =
      0.065 -
      0.006 * row +
      0.002 * sin(a * 3) +
      0.0008 * sin(a * 17 + row * 2) +
      0.001 * bell(row - 0.53, 0.15)
    const y = 1.209 + 0.021 * row + 0.01 * (1 - cos(a)) - 0.0022 * sin(a) + 0.0013 * cos(4 * a - row)
    return [r * sin(a) - 0.0015, y, r * cos(a) - 0.001]
  }
  const collar = new THREE.LatheGeometry(
    Array.from({ length: 7 }, (_, i) => new THREE.Vector2(0.06, i / 6)),
    88,
  )
  const cp = collar.attributes.position
  for (let i = 0; i < cp.count; i++) {
    const row = cp.getY(i),
      a = Math.atan2(cp.getX(i), cp.getZ(i))
    const point = band(a, row)
    cp.setXYZ(i, ...point)
  }
  collar.computeVertexNormals()
  add(collar, binding)
  for (const h of [0, 0.96])
    tube(
      Array.from({ length: 64 }, (_, i) => band((i * tau) / 64, h)),
      0.00172,
      binding,
      true,
      64,
    )
  tube(
    Array.from({ length: 64 }, (_, i) => band((i * tau) / 64, 0.16)),
    0.00061,
    seam,
    true,
    64,
  )
  // Folded strap, aged brass snap and stitched tab are offset from centre.
  box(0.033, 0.018, 0.005, 0.002, binding, -0.019, 1.22, 0.0605, 0, -0.3, 0.041)
  blob(-0.026, 1.22, 0.061, iron, 0.0037, 0.0037, 0.0016)
  blob(-0.026, 1.22, 0.062, seam, 0.0029, 0.0029, 0.0012)
  const hem = [],
    edge = cape.geometry.attributes.position
  for (let i = edge.count - (columns + 1); i < edge.count - 1; i += 2)
    hem.push([edge.getX(i), edge.getY(i), edge.getZ(i)])
  tube(hem, 0.0028, binding, true, 104)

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
    blob(sign * 0.121, 0.249, 0.49, rubber, 0.079, 0.169, 0.093)
    blob(sign * 0.121, 0.172, 0.565, iron, 0.081, 0.06, 0.161)
    blob(sign * 0.121, 0.126, 0.565, rubber, 0.082, 0.014, 0.162)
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
  // Batch static trim and hardware by finish. Only the linen needs a
  // per-frame change, applied to the morph weight entirely on the GPU.
  for (const [finish, parts] of batches) {
    const geometries = parts.map((g) => (g.index ? g.toNonIndexed() : g))
    const combined = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries)
    const mesh = new THREE.Mesh(combined, finish)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  return {
    root,
    update(t) {
      cape.morphTargetInfluences[0] = 0.5 + 0.46 * sin(1.57 * t) + 0.04 * sin(3.14 * t - 0.6)
    },
  }
}
