// Combs a head of hair for any look. Every strand leaves its own root on the
// scalp, follows a combing direction over the skull and rises to its layer of
// the haircut. The roots never move, so one look can grow into another.
export const POINTS = 12
const { abs, sin, cos, sqrt, min, max, PI, atan2, asin, hypot } = Math
const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
const step = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t

// Hairline as height above the eyes, by angle round the head from the nose.
const line = [
  [0, 0.066],
  [25, 0.067],
  [38, 0.06],
  [48, 0.044],
  [56, 0.018],
  [63, -0.004],
  [70, -0.034],
  [80, -0.036],
  [86, 0],
  [92, 0.02],
  [108, 0.016],
  [118, -0.02],
  [132, -0.06],
  [180, -0.075],
]
function curve(table, x) {
  for (let i = 1; i < table.length; i++)
    if (x <= table[i][0]) {
      const [a, p] = table[i - 1],
        [b, q] = table[i]
      return mix(p, q, (x - a) / (b - a))
    }
  return table.at(-1)[1]
}

const W = 96,
  H = 48
/** Distance from the centre of the head to its surface in every direction. */
export function measureHead(position, count, origin, centre) {
  let grid = new Float32Array(W * H)
  for (let i = 0; i < count; i++) {
    const x = position.getX(i) - origin[0] - centre[0],
      y = position.getY(i) - origin[1] - centre[1],
      z = position.getZ(i) - origin[2] - centre[2]
    const r = hypot(x, y, z)
    if (r > 0.17) continue
    const a = Math.floor(((atan2(x, z) / PI) * 0.5 + 0.5) * W) % W
    const b = min(H - 1, Math.floor((asin(y / r) / PI + 0.5) * H))
    grid[b * W + a] = max(grid[b * W + a], r)
  }
  // Fill the gaps from their neighbours, then soften.
  for (let pass = 0; pass < 12; pass++) {
    const out = grid.slice()
    for (let b = 0; b < H; b++)
      for (let a = 0; a < W; a++) {
        const k = b * W + a
        if (grid[k] && pass < 9) continue
        let sum = 0,
          n = 0
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) {
            const v = grid[clamp(b + j, 0, H - 1) * W + ((a + i + W) % W)]
            if (v) {
              sum += v
              n++
            }
          }
        if (n) out[k] = sum / n
      }
    grid = out
  }
  return (x, y, z) => {
    const u = ((atan2(x, z) / PI) * 0.5 + 0.5) * W - 0.5,
      v = clamp((asin(clamp(y, -1, 1)) / PI + 0.5) * H - 0.5, 0, H - 1.001)
    const a = Math.floor(u),
      b = Math.floor(v),
      p = u - a,
      q = v - b
    const at = (i, j) => grid[j * W + ((i + W) % W)] || 0.095
    return mix(mix(at(a, b), at(a + 1, b), p), mix(at(a, b + 1), at(a + 1, b + 1), p), q)
  }
}

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

/** roots: xyz of every root on the scalp, relative to the centre. */
export function makeGroomer({ roots, radius, eye, locks = 460 }) {
  const n = roots.length / 3
  const rand = random(811)
  const dir = new Float32Array(n * 3),
    r0 = new Float32Array(n),
    personal = new Float32Array(n * 6),
    member = new Uint16Array(n)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [roots[i * 3], roots[i * 3 + 1], roots[i * 3 + 2]]
    r0[i] = hypot(x, y, z)
    dir.set([x / r0[i], y / r0[i], z / r0[i]], i * 3)
    for (let k = 0; k < 6; k++) personal[i * 6 + k] = rand()
  }
  const lead = Array.from({ length: locks }, () => Math.floor(rand() * n))
  const whim = Array.from({ length: locks }, () => [
    rand() - 0.5,
    rand() - 0.5,
    rand() - 0.5,
    rand(),
    rand(),
    rand(),
  ])
  for (let i = 0; i < n; i++) {
    let best = -2
    for (let k = 0; k < locks; k++) {
      const j = lead[k]
      const d =
        dir[i * 3] * dir[j * 3] + dir[i * 3 + 1] * dir[j * 3 + 1] + dir[i * 3 + 2] * dir[j * 3 + 2]
      if (d > best) {
        best = d
        member[i] = k
      }
    }
  }
  const flow = [0, 0, 0]
  function comb(look, x, y, z, jx, jy, jz) {
    const t = step(0.3, 0.78, y),
      front = step(0.05, 0.75, z),
      brow = step(0.35, 0.8, z) * step(0.1, 0.4, y)
    const part = look.part || 0
    const side = clamp((x - part) * 7, -1, 1)
    let a = 0,
      b = 0,
      c = 0
    if (look.comb === 'forward') {
      a = 0.12 * side
      c = 1
    } else if (look.comb === 'back') {
      a = 0.12 * side
      b = 0.75 * brow
      c = -1
    } else if (look.comb === 'up') {
      a = 0.18 * side + 0.12
      b = 1.35 * brow
      c = -0.75 - 0.2 * (1 - front)
    } else if (look.comb === 'part') {
      a = side
      b = 0.1 * brow
      c = look.sweep ?? 0.16 * front - 0.3 * (1 - front)
      c = front > 0.3 ? c : -0.35
    } else {
      // A mop falls away from the crown in every direction.
      a = 0.9 * x + 0.35
      b = 0
      c = 0.95 * (z + 0.28)
    }
    const l = hypot(a, b, c) || 1
    // Below the parietal ridge hair hangs, a little towards the back.
    const down = 1 - t * (1 - 0.25 * (1 - front))
    const swept = ['back', 'up'].includes(look.comb) ? -1.1 : -0.32
    const w = 1 - (look.comb === 'up' || look.comb === 'back' ? step(0.05, 0.35, y) * 0.8 * front : 0)
    a = (a / l) * t + 0.12 * Math.sign(x) * down
    b = (b / l) * max(t, brow) - down * w
    c = (c / l) * t + swept * down * (0.35 + 0.65 * (1 - front) + (swept < -1 ? front : 0))
    flow[0] = a + jx * look.messy
    flow[1] = b + jy * look.messy
    flow[2] = c + jz * look.messy
    // Along the surface only.
    const dot = flow[0] * x + flow[1] * y + flow[2] * z
    flow[0] -= dot * x
    flow[1] -= dot * y
    flow[2] -= dot * z
    const m = hypot(...flow) || 1
    flow[0] /= m
    flow[1] /= m
    flow[2] /= m
  }

  const path = new Float32Array(POINTS * 3)
  function trace(look, i, length, layer, jitter, out) {
    let x = dir[i * 3],
      y = dir[i * 3 + 1],
      z = dir[i * 3 + 2]
    const home = radius(x, y, z)
    let last = r0[i]
    const top = step(0.15, 0.7, y)
    const stand = look.stand * (0.4 + 0.6 * top)
    for (let k = 0; k < POINTS; k++) {
      const t = k / (POINTS - 1)
      // Follow bumps such as the ears, but hang free where the neck recedes.
      const r = max(r0[i] + radius(x, y, z) - home, y < 0.1 ? last - 0.0022 : 0)
      last = r
      const f = step(0.1, 0.7, z) * step(0.15, 0.55, y)
      const body = mix(look.flank, look.lift, step(0.12, 0.72, y)) + look.front * f
      const up = step(0, 0.42, t) ** 0.8 * (1 - 0.16 * step(0.7, 1, t))
      const lift = 0.0006 + min(body, length * 0.75) * layer * up + stand * length * t
      out[k * 3] = x * (r + lift)
      out[k * 3 + 1] = y * (r + lift)
      out[k * 3 + 2] = z * (r + lift)
      comb(look, x, y, z, jitter[0], jitter[1], jitter[2])
      const go =
        ((length * (1 - stand * 0.85)) / (POINTS - 1) / (r + lift)) * (0.4 + 0.85 * step(0, 0.4, t))
      x += flow[0] * go
      y += flow[1] * go
      z += flow[2] * go
      const l = hypot(x, y, z)
      x /= l
      y /= l
      z /= l
    }
  }

  function lengthAt(look, i, whimsy) {
    const y = dir[i * 3 + 1],
      z = dir[i * 3 + 2],
      x = dir[i * 3]
    const height = y * r0[i] - eye
    const above = step(0.34, 0.66, y)
    const fringe = step(0.45, 0.8, z) * step(0.25, 0.5, y)
    const upper = mix(look.top, look.fringe, fringe)
    let sides = mix(
      min(look.guard, look.side),
      look.side,
      step(look.fade[0], look.fade[1], height + 0.004 * whimsy),
    )
    // Hair in front of the ears is naturally sparse and short.
    const burn = step(0.12, 0.5, z) * step(0.04, -0.01, height)
    sides = mix(sides, min(sides, 0.011), burn)
    let full = mix(sides, upper, above)
    if (look.fade[0] > -0.05)
      full = min(full, mix(sides, upper, step(look.fade[1] - 0.012, look.fade[1] + 0.022, height)))
    const angle = (abs(atan2(x, z)) * 180) / PI
    if (angle > 118) {
      const edge =
        look.neck === 'square'
          ? -0.058
          : look.neck === 'round'
            ? -0.066 + 0.042 * ((180 - angle) / 60) ** 2
            : -0.08 + 0.007 * whimsy
      if (height < edge && look.drop.back < 0.02) return 0
    }
    return full
  }

  /** Writes xyz and depth shade for every point of every strand. */
  return function groom(look, out) {
    const hearts = whim.map((w, k) => {
      const p = new Float32Array(POINTS * 3)
      const length = lengthAt(look, lead[k], w[0]) * (0.85 + 0.3 * w[3])
      trace(look, lead[k], length, 0.5 + 0.5 * w[4], w, p)
      return p
    })
    const jitter = [0, 0, 0]
    for (let i = 0; i < n; i++) {
      const lock = member[i],
        w = whim[lock],
        own = personal.subarray(i * 6, i * 6 + 6)
      const bald = own[5] > look.cover && dir[i * 3 + 1] > 0.3
      const length = bald ? 0 : lengthAt(look, i, w[0]) * (0.8 + 0.3 * own[0]) * (0.92 + 0.16 * w[3])
      const layer = clamp((0.45 + 0.6 * w[4]) * (0.5 + 0.6 * own[1]), 0.1, 1.1)
      for (let k = 0; k < 3; k++) jitter[k] = w[k] + (own[2 + k] - 0.5) * 0.35
      trace(look, i, length, layer, jitter, path)
      const heart = hearts[lock]
      const amount = look.gather * clamp(length / 0.03)
      const scale = clamp(length / 0.04)
      const phase = w[5] * 6.28 + own[2] * 0.6,
        turn = (2 * PI * length) / look.pitch
      const spread = 0.0014 + 0.0016 * scale
      let keep = POINTS - 1
      for (let k = 0; k < POINTS; k++) {
        const t = k / (POINTS - 1),
          j = k * 3
        const c = amount * step(0.2, 0.95, t)
        for (let q = 0; q < 3; q++)
          path[j + q] = mix(path[j + q], heart[j + q] + (own[2 + q] - 0.5) * 2 * spread, c)
      }
      if (length > 0.012 && (look.wave || look.coil))
        for (let k = POINTS - 1; k > 0; k--) {
          const t = k / (POINTS - 1),
            j = k * 3
          const x = path[j],
            y = path[j + 1],
            z = path[j + 2],
            r = hypot(x, y, z)
          const dx = x - path[j - 3],
            dy = y - path[j - 2],
            dz = z - path[j - 1]
          let ax = (y * dz - z * dy) / r,
            ay = (z * dx - x * dz) / r,
            az = (x * dy - y * dx) / r
          const l = hypot(ax, ay, az) || 1
          const grow = step(0.08, 0.6, t) * scale
          const s = turn * t + phase
          const across = ((look.wave + look.coil) * grow * cos(s)) / l,
            outward = ((look.wave * 0.7 + look.coil) * grow * sin(s)) / r
          path[j] += ax * across + x * outward
          path[j + 1] += ay * across + y * outward
          path[j + 2] += az * across + z * outward
        }
      // The scissors: nothing hangs below the outline of the cut.
      const edgeAt = (k) => {
        const angle = (abs(atan2(path[k * 3], path[k * 3 + 2])) * 180) / PI
        const d = look.drop
        const allow = curve(
          [
            [0, d.front],
            [28, d.front * 0.75 + d.temple * 0.25],
            [46, d.temple],
            [78, d.ear],
            [112, d.ear],
            [135, d.back],
            [180, d.back],
          ],
          angle,
        )
        return curve(line, angle) - 0.006 - allow * (0.72 + 0.4 * w[3] + 0.16 * own[0])
      }
      let cutAt = keep
      for (let k = 2; k < POINTS; k++)
        if (path[k * 3 + 1] - eye < edgeAt(k)) {
          cutAt = k - 0.5
          break
        }
      const rootHeight = path[1] - eye
      for (let k = 0; k < POINTS; k++) {
        const s = (k / (POINTS - 1)) * cutAt,
          a = min(POINTS - 2, Math.floor(s)),
          f = s - a
        let x = mix(path[a * 3], path[a * 3 + 3], f),
          y = mix(path[a * 3 + 1], path[a * 3 + 4], f),
          z = mix(path[a * 3 + 2], path[a * 3 + 5], f)
        const r = hypot(x, y, z)
        // Never through the scalp.
        const skin = min(radius(x / r, y / r, z / r), r0[i] + 0.012)
        const floor = k ? skin + 0.0006 : 0
        if (r < floor) {
          x *= floor / r
          y *= floor / r
          z *= floor / r
        }
        const rel = max(r, floor) - min(skin, r0[i] + 0.004)
        const body = max(
          0.005,
          mix(look.flank, look.lift + look.front * 0.5, step(0.15, 0.7, y / r)) +
            look.stand * length * 0.8,
        )
        const o = (i * POINTS + k) * 4
        out[o] = x
        out[o + 1] = y
        out[o + 2] = z
        out[o + 3] = clamp(0.24 + 0.82 * (rel / body), 0.2, 1) * (rootHeight < -0.05 ? 0.9 : 1)
      }
    }
    return out
  }
}
