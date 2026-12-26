// In-browser counterpart to vision/hair_scan.py. No photo, landmark or mask
// leaves this function in the returned profile.
import { detectFaces, imageCanvas, portrait, segmentHair } from './browserVision.js'

const UNKNOWN = 'unknown'
const WIDTH = 282 // cheek width in the aligned portrait
const median = (values) => {
  values.sort((a, b) => a - b)
  return (values[values.length >> 1] + values[(values.length - 1) >> 1]) / 2
}

function gray(canvas, w, h, x = 0, y = 0, sw = canvas.width, sh = canvas.height) {
  const small = document.createElement('canvas')
  small.width = w
  small.height = h
  const ctx = small.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, x, y, sw, sh, 0, 0, w, h)
  const p = ctx.getImageData(0, 0, w, h).data
  const luma = new Float32Array(w * h)
  for (let i = 0; i < luma.length; i++)
    luma[i] = 0.299 * p[4 * i] + 0.587 * p[4 * i + 1] + 0.114 * p[4 * i + 2]
  return luma
}

function checkPhoto(canvas, name, previous) {
  if (Math.min(canvas.width, canvas.height) < 160)
    throw Error(name + ' photo is too small. Move closer and retake it.')
  const g = gray(canvas, 192, 192)
  const sorted = g.slice().sort()
  if (sorted[Math.floor(g.length * 0.97)] - sorted[Math.floor(g.length * 0.03)] < 22)
    throw Error(name + ' photo needs more even light and visible hair detail.')
  let energy = 0
  for (let y = 1; y < 191; y++)
    for (let i = y * 192 + 1; i < y * 192 + 191; i++)
      energy += (g[i - 192] + g[i + 192] + g[i - 1] + g[i + 1] - 4 * g[i]) ** 2
  if (energy < 4 * 190 ** 2) throw Error(name + ' photo looks blurry. Hold still and focus on the hair.')

  // Normalized correlation also catches a mirrored or resized repeat.
  const thumb = gray(canvas, 42, 42)
  const mean = thumb.reduce((a, b) => a + b, 0) / thumb.length
  const norm = Math.sqrt(thumb.reduce((a, b) => a + (b - mean) ** 2, 0)) || 1
  for (let i = 0; i < thumb.length; i++) thumb[i] = (thumb[i] - mean) / norm
  for (const other of previous) {
    let direct = 0,
      mirror = 0
    for (let i = 0; i < thumb.length; i++) {
      direct += thumb[i] * other[i]
      mirror += thumb[i] * other[i + 41 - 2 * (i % 42)]
    }
    if (Math.max(direct, mirror) > 0.984)
      throw Error(name + ' photo repeats another view. Retake it from the indicated angle.')
  }
  previous.push(thumb)
}

// Keep substantial connected regions that both hair models support.
function cleanHair({ hair, strand, scalp }, w) {
  const n = hair.length,
    mask = new Float32Array(n)
  const seen = new Uint8Array(n),
    queue = new Uint32Array(n)
  let end
  function visit(i) {
    if (hair[i] > 0.26 && !seen[i]) {
      seen[i] = 1
      queue[end++] = i
    }
  }
  for (let i = 0; i < n; i++) {
    if (seen[i] || hair[i] <= 0.26) continue
    let seeds = 0
    end = 0
    visit(i)
    for (let j = 0; j < end; j++) {
      const p = queue[j]
      if (strand[p] > 0.5 && scalp[p] > 0.35) seeds++
      if (p % w) visit(p - 1)
      if (p % w < w - 1) visit(p + 1)
      if (p >= w) visit(p - w)
      if (p + w < n) visit(p + w)
    }
    if (seeds > 0.0008 * n && end > 0.002 * n)
      for (let j = 0; j < end; j++) mask[queue[j]] = hair[queue[j]]
  }
  return mask
}

function extent({ canvas, hair }, threshold, trim = 0) {
  const { width: w, height: h } = canvas
  const xs = new Uint32Array(w),
    ys = new Uint32Array(h)
  let count = 0
  for (let i = 0; i < hair.length; i++)
    if (hair[i] > threshold) {
      xs[i % w]++
      ys[Math.floor(i / w)]++
      count++
    }
  function quantile(hist, q) {
    let n = Math.floor(q * (count - 1))
    for (let i = 0; i < hist.length; i++) if ((n -= hist[i]) < 0) return i
    return 0
  }
  const x = quantile(xs, trim),
    y = quantile(ys, trim)
  return { count, x, y, width: quantile(xs, 1 - trim) - x, height: quantile(ys, 1 - trim) - y }
}

async function extraView(canvas, name, signal) {
  // A true crown view may hide the entire face. Use landmarks only as a veto.
  const faces = await detectFaces(canvas)
  if (faces.length > 1)
    throw Error(name + ' photo shows more than one face. Keep only yourself in frame.')
  if (faces.length) {
    const p = faces[0],
      a = p[234],
      b = p[454]
    const width = Math.max(0.001, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z))
    if (name === 'Side' && Math.abs(a.z - b.z) / width < 0.33)
      throw Error('Side photo looks too straight on. Turn further so one ear and temple are visible.')
    if (name === 'Top' && (p[152].z - p[10].z) / width < 0.53)
      throw Error('Top photo needs a clearer crown. Tip your head down and photograph it from above.')
  }
  signal?.throwIfAborted()
  const masks = await segmentHair(canvas)
  const view = { canvas, skin: masks.skin, hair: cleanHair(masks, canvas.width) }
  const box = extent(view, 0.55)
  if (box.count / view.hair.length < (name === 'Side' ? 0.014 : 0.055))
    throw Error(name + ' photo needs a clearer view of your hair. Move closer in even light.')
  if (box.width < Math.max(65, canvas.width * 0.23) || box.height < 24)
    throw Error(name + ' photo is too distant. Fill more of the frame with your hair.')
  if (name === 'Top' && box.height < 0.43 * box.width)
    throw Error('Top photo shows too little of the crown. Lower your chin and aim down from above.')
  return view
}

// Three box passes approximate a Gaussian. Sliding sums keep work linear
// even at the larger scale used to tell waves from parallel strands.
function blur(plane, w, h, radius, passes = 3) {
  const tmp = new Float32Array(plane.length)
  function pass(src, dst, rows, cols, stride, step) {
    for (let row = 0; row < rows; row++) {
      const start = row * stride
      let sum = 0
      for (let k = -radius; k < radius; k++) sum += src[start + Math.max(k, 0) * step]
      for (let k = 0; k < cols; k++) {
        sum += src[start + Math.min(k + radius, cols - 1) * step]
        dst[start + k * step] = sum / (2 * radius + 1)
        sum -= src[start + Math.max(k - radius, 0) * step]
      }
    }
  }
  for (let j = 0; j < passes; j++) {
    pass(plane, tmp, h, w, w, 1)
    pass(tmp, plane, w, h, 1, w)
  }
}

function strandFlow(view) {
  const { canvas, hair } = view
  const box = extent(view, 0.67)
  if (box.count < 700 || box.width < 86) return null
  const scale = Math.min(1.6, 260 / Math.max(1, extent(view, 0.67, 0.02).width), 720 / box.height)
  const w = Math.round(box.width * scale),
    h = Math.round(box.height * scale)
  if (Math.min(w, h) < 18) return null
  const g = gray(canvas, w, h, box.x, box.y, box.width, box.height)
  blur(g, w, h, 1, 1)
  const a = new Float32Array(w * h),
    b = new Float32Array(w * h),
    power = new Float32Array(w * h)
  const mask = new Float32Array(w * h)
  for (let y = 1; y < h - 1; y++) {
    const row = (box.y + Math.floor(y / scale)) * canvas.width + box.x
    for (let x = 1; x < w - 1; x++) {
      if (hair[row + Math.floor(x / scale)] <= 0.67) continue
      const i = y * w + x
      mask[i] = 1
      const dx =
        (g[i - w + 1] - g[i - w - 1] + 2 * (g[i + 1] - g[i - 1]) + g[i + w + 1] - g[i + w - 1]) / 4
      const dy =
        (g[i + w - 1] - g[i - w - 1] + 2 * (g[i + w] - g[i - w]) + g[i + w + 1] - g[i - w + 1]) / 4
      a[i] = dx * dx - dy * dy
      b[i] = 2 * dx * dy
      power[i] = dx * dx + dy * dy
    }
  }
  // Exclude the outer silhouette and the edges of parts or gaps.
  blur(mask, w, h, 7, 1)
  const inner = []
  let energy = 0
  for (let i = 0; i < mask.length; i++)
    if (mask[i] > 0.999) {
      inner.push(i)
      energy += power[i]
    }
  if (inner.length < 400 || energy / inner.length < 3.6 ** 2) return null
  function coherence(radius) {
    for (const plane of [a, b, power]) blur(plane, w, h, radius)
    return median(inner.map((i) => Math.hypot(a[i], b[i]) / (power[i] + 0.1)))
  }
  return 0.45 * coherence(3) + 0.55 * coherence(8)
}

function texture(views, length) {
  if (length === 'buzz') return UNKNOWN
  const values = views.map(strandFlow).filter((v) => v !== null)
  const min = Math.min(...values),
    max = Math.max(...values)
  if (values.length < 2 || max - min > 0.34) return UNKNOWN
  const score = median(values)
  if (length === 'short') return min > 0.53 && score > 0.57 ? 'straight' : UNKNOWN
  if (length === UNKNOWN && score < 0.48) return UNKNOWN
  if (score >= 0.75) return 'straight'
  if (score >= 0.57) return 'wavy'
  if (score >= 0.36) return 'curly'
  return max < 0.44 ? 'coily' : UNKNOWN
}

// Compare the crown with this person's own cheek colours in CIELAB. Give
// brightness half its usual weight so glare alone does not imply scalp.
const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
})
const labCurve = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
function lab(rgba, i) {
  const r = linear[rgba[4 * i]],
    g = linear[rgba[4 * i + 1]],
    b = linear[rgba[4 * i + 2]]
  const x = labCurve((0.41246 * r + 0.35758 * g + 0.18044 * b) / 0.95047)
  const y = labCurve(0.21267 * r + 0.71515 * g + 0.07218 * b)
  const z = labCurve((0.01933 * r + 0.11919 * g + 0.9503 * b) / 1.08883)
  return [(116 * y - 16) * 1.275, 500 * (x - y), 200 * (y - z)]
}
const pixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
const sample = (points) => [0, 1, 2].map((k) => median(points.map((p) => p[k])))
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

function coverage(top, front, length) {
  const box = extent(top, 0.5, 0.02)
  if (box.count < 800 || Math.min(box.width, box.height) < 60) return UNKNOWN
  const face = pixels(front.canvas),
    cheek = []
  let cover = 0
  for (let i = 0; i < front.hair.length; i++) {
    const x = Math.abs((i % front.canvas.width) - 384) / WIDTH
    const y = (Math.floor(i / front.canvas.width) - 380) / WIDTH
    if (x < 0.34 && y < -0.12 && front.hair[i] > 0.65) cover++
    if (x > 0.16 && x < 0.34 && y > 0.07 && y < 0.24 && front.skin[i] > 0.72) cheek.push(lab(face, i))
  }
  if (cheek.length < 120) return UNKNOWN
  const skin = sample(cheek)
  const rgba = pixels(top.canvas),
    interior = [],
    roots = []
  const step = Math.max(1, Math.ceil(Math.max(box.width, box.height) / 256))
  let solid = 0,
    dark = 0
  for (let y = box.y; y <= box.y + box.height; y += step) {
    for (let x = box.x; x <= box.x + box.width; x += step) {
      const nx = ((x - box.x) / box.width - 0.5) / 0.36
      const ny = ((y - box.y) / box.height - 0.45) / 0.35
      if (nx * nx + ny * ny >= 1) continue
      const i = y * top.canvas.width + x
      const color = lab(rgba, i)
      interior.push({ color, skinProbability: top.skin[i] })
      if (top.hair[i] > 0.55) solid++
      if (top.hair[i] > 0.65) {
        roots.push(color)
        if (color[0] < 2.5) dark++
      }
    }
  }
  if (roots.length < 0.24 * interior.length) return UNKNOWN
  const hair = sample(roots),
    contrast = distance(skin, hair)
  if (contrast < 18) return UNKNOWN
  let visible = 0
  for (const { color, skinProbability } of interior) {
    const d = distance(skin, color)
    const warm = Math.hypot(color[1] - skin[1], color[2] - skin[2]) < 16
    if (d < 0.8 * distance(hair, color) && d < 0.66 * contrast && (warm || skinProbability > 0.38))
      visible++
  }
  const gaps = visible / interior.length,
    fraction = solid / interior.length
  if (gaps > 0.1) return 'light'
  if (fraction < 0.76 || dark / roots.length > 0.42) return UNKNOWN
  if (
    length !== 'buzz' &&
    gaps < 0.012 &&
    fraction > 0.97 &&
    contrast > 35 &&
    cover > 0.285 * WIDTH ** 2
  )
    return 'full'
  return 'average'
}

function outline(front, side) {
  let { length, sides } = front.estimate
  if (length === 'buzz') return { length, sides: 'close' }
  // A profile without low-hanging hair cannot corroborate an over-ear cut.
  const box = extent(side, 0.55, 0.01)
  let below = 0
  for (let i = 0; i < side.hair.length; i++) {
    if (side.hair[i] <= 0.55) continue
    const depth = (Math.floor(i / side.canvas.width) - box.y) / Math.max(1, box.width)
    if (depth > 0.8 && depth < 1.05) below++
  }
  const drape = below / (0.25 * Math.max(1, box.width) ** 2)
  if (sides === 'overEar' && drape < 0.065) {
    sides = UNKNOWN
    if (length === 'long') length = UNKNOWN
  }
  if (sides === UNKNOWN && length !== 'long' && drape < 0.06) sides = 'close'
  return { length, sides }
}

export async function browserScan({ source, side, crown }, signal) {
  const previous = []
  async function photo(url, name) {
    signal?.throwIfAborted()
    if (!url?.startsWith('data:image/')) throw Error('Choose a valid ' + name.toLowerCase() + ' photo.')
    const canvas = await imageCanvas(url).catch(() => {
      throw Error(name + ' photo could not be read.')
    })
    checkPhoto(canvas, name, previous)
    return canvas
  }
  await photo(source, 'Front')
  const profile = await photo(side, 'Side')
  const crownImage = await photo(crown, 'Top')
  // Give the UI a chance to paint and handle cancellation between inferences.
  async function checkpoint() {
    await new Promise((resolve) => setTimeout(resolve, 0))
    signal?.throwIfAborted()
  }
  await checkpoint()
  const p = await portrait(source, 'front photo', signal)
  const front = { canvas: p.aligned, skin: p.skin, hair: p.hair, estimate: p.estimate }
  await checkpoint()
  const lateral = await extraView(profile, 'Side', signal)
  await checkpoint()
  const top = await extraView(crownImage, 'Top', signal)
  await checkpoint()
  const { length, sides } = outline(front, lateral)
  const hair = {
    length,
    sides,
    texture: texture([front, lateral, top], length),
    density: coverage(top, front, length),
  }
  const confidence = Object.fromEntries(
    Object.entries(hair).map(([key, value]) => [key, value === UNKNOWN ? 'low' : 'medium']),
  )
  if (length !== UNKNOWN) confidence.length = p.estimate.confidence
  if (['close', 'overEar'].includes(sides) && p.estimate.confidence === 'high') confidence.sides = 'high'
  const notes = []
  if (length === UNKNOWN) notes.push('Check how far your dry front hair reaches.')
  if (sides === UNKNOWN) notes.push('Check how much hair covers your temples and ears.')
  if (hair.texture === UNKNOWN) notes.push('Choose how your hair dries naturally without styling.')
  if (hair.density === UNKNOWN) notes.push('Check visible scalp coverage in even light.')
  return {
    hair,
    confidence,
    notes,
    evidence: 'Front and side show the outline. The top view helps estimate visible coverage.',
  }
}
