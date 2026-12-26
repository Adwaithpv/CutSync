// On static hosts, run the bundled MediaPipe models in the same coordinate
// frame as vision/engine.py. Only model binaries are fetched, never photos.
import { FilesetResolver, FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision'

const N = 768,
  W = 282,
  CX = 384,
  CY = 380,
  count = N * N
const asset = (name) => new URL('vision/' + name, document.baseURI).href
const clamp = (v) => Math.max(0, Math.min(1, v))
function ramp(x, a, b) {
  const v = clamp((x - a) / (b - a))
  return v * v * (3 - 2 * v)
}
const plane = () => new Float32Array(count)
const pause = () => new Promise((resolve) => setTimeout(resolve, 0))

// Instantiate the WASM modules serially. Concurrent photos can share an
// in-flight load, and a failed download can be retried without a refresh.
let loading
function models() {
  if (!loading)
    loading = (async () => {
      const wasm = await FilesetResolver.forVisionTasks(asset('wasm'))
      const options = (name) => ({
        baseOptions: { modelAssetPath: asset(name), delegate: 'CPU' },
        runningMode: 'IMAGE',
      })
      const segmenter = (name) =>
        ImageSegmenter.createFromOptions(wasm, {
          ...options(name),
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        })
      const opened = []
      try {
        const faces = await FaceLandmarker.createFromOptions(wasm, {
          ...options('face_landmarker.task'),
          numFaces: 2,
        })
        opened.push(faces)
        const specialist = await segmenter('hair_segmenter.tflite')
        opened.push(specialist)
        const multi = await segmenter('selfie_multiclass.tflite')
        return { faces, specialist, multi }
      } catch (error) {
        for (const task of opened) task.close()
        throw error
      }
    })().catch((error) => {
      loading = undefined
      throw new Error(
        'The browser photo models could not start. Check your connection and try a recent version of Chrome.',
        { cause: error },
      )
    })
  return loading
}
function context(w = N, h = N) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { willReadFrequently: true })
}
function pixels(canvas) {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
}

export async function imageCanvas(dataURL) {
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(dataURL))
    throw Error('Use a JPG, PNG or WebP photo.')
  const img = new Image()
  img.src = dataURL
  await img.decode()
  const w = img.naturalWidth,
    h = img.naturalHeight
  if (Math.min(w, h) < 120 || Math.max(w, h) > 2304)
    throw Error('Choose a photo between 120 and 2304 pixels on each side.')
  const c = context(w, h)
  c.fillStyle = '#e6e2d9'
  c.fillRect(0, 0, w, h)
  c.drawImage(img, 0, 0)
  return c.canvas
}

// Raw helpers for the extra views in a three-angle scan. Face landmarks here
// are normalised. Each returned probability map is a flat input-sized array.
export async function detectFaces(canvas) {
  const { faces } = await models()
  return faces.detect(canvas).faceLandmarks
}
export async function segmentHair(canvas) {
  const { specialist, multi } = await models()
  const read = (task, indices) => {
    let maps
    task.segment(canvas, (result) => {
      const masks = result.confidenceMasks
      if (!masks || masks[0].width !== canvas.width || masks[0].height !== canvas.height)
        throw Error('Cannot read this hair mask. Try a different photo.')
      maps = indices.map((i) => masks[i].getAsFloat32Array().slice())
    })
    return maps
  }
  const [strand] = read(specialist, [1])
  const [background, scalp, skin, face] = read(multi, [0, 1, 2, 3])
  const hair = new Float32Array(scalp.length)
  for (let i = 0; i < scalp.length; i++) {
    hair[i] = 0.58 * strand[i] + 0.42 * scalp[i]
    skin[i] = clamp(skin[i] + face[i])
  }
  return { strand, scalp, skin, background, hair }
}

function faceMask(points, transform, w = N, h = N) {
  const ctx = context(w, h)
  ctx.setTransform(transform)
  const contour = [
    70, 63, 105, 66, 107, 9, 336, 296, 334, 293, 300, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400,
    377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127,
  ]
  for (const id of contour) {
    const { x, y } = points[id]
    ctx.lineTo(x, id === 9 ? Math.max(points[107].y, points[336].y) + 0.045 * W : y)
  }
  ctx.closePath()
  ctx.fill()
  const rgba = pixels(ctx.canvas).data
  return Uint8Array.from({ length: w * h }, (_, i) => +(rgba[4 * i + 3] > 0))
}

function align(canvas, landmarks, who) {
  const { width: w, height: h } = canvas
  const p = landmarks.map((a) => ({ x: a.x * w, y: a.y * h }))
  const width = Math.hypot(p[454].x - p[234].x, p[454].y - p[234].y)
  if (width < Math.max(65, Math.min(w, h) * 0.14))
    throw Error('Move closer or crop in on the ' + who + '.')
  const angle = Math.atan2(p[263].y - p[33].y, p[263].x - p[33].x)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const a = (c * W) / width,
    b = (s * W) / width
  const tx = CX - (a * (p[127].x + p[356].x) + b * (p[127].y + p[356].y)) / 2
  const ty = CY - (-b * (p[33].x + p[263].x) + a * (p[33].y + p[263].y)) / 2
  const matrix = new DOMMatrix([a, -b, b, a, tx, ty])
  const points = p.map((pt) => matrix.transformPoint(pt))
  if (Math.abs(points[1].x - CX) > 0.205 * W || c < 0.75)
    throw Error('Use a straighter, front-facing ' + who + ' with both ears visible.')
  if ([33, 263, 10, 152].some((i) => p[i].x < 0 || p[i].x > w || p[i].y < 0 || p[i].y > h))
    throw Error('Keep the full face and hair in frame in the ' + who + '.')
  const ctx = context()
  ctx.setTransform(matrix)
  ctx.drawImage(canvas, 0, 0)
  const rgba = pixels(ctx.canvas).data
  const visible = Uint8Array.from({ length: count }, (_, i) => +(rgba[i * 4 + 3] > 127))
  ctx.resetTransform()
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = '#afafaf'
  ctx.fillRect(0, 0, N, N)
  const length = (points[152].y - points[10].y) / W
  const jaw = (points[397].x - points[172].x) / W,
    temple = (points[251].x - points[21].x) / W
  const shape =
    length > 1.34
      ? 'Oblong'
      : jaw > 0.84
        ? 'Square'
        : temple - jaw > 0.23
          ? 'Heart'
          : length < 1.1
            ? 'Round'
            : 'Oval'
  return { canvas, aligned: ctx.canvas, visible, matrix, points, width, shape }
}

// Separable sliding box filter, used for the luminance-guided matte and
// soft shadows. Clamp to the image edge when the window crosses a border.
function blur(src, r) {
  const tmp = plane(),
    dst = plane()
  const d = 1 / (r * 2 + 1)
  function pass(input, output, step, stride) {
    for (let j = 0; j < N; j++) {
      const start = j * stride
      let sum = input[start] * (r + 1)
      for (let k = 1; k <= r; k++) sum += input[start + k * step]
      for (let k = 0; k < N; k++) {
        output[start + k * step] = sum * d
        sum +=
          input[start + Math.min(N - 1, k + r + 1) * step] - input[start + Math.max(0, k - r) * step]
      }
    }
  }
  pass(src, tmp, 1, N)
  pass(tmp, dst, N, 1)
  return dst
}
function guided(rgb, mask) {
  const y = plane(),
    yy = plane(),
    ym = plane()
  for (let i = 0; i < count; i++) {
    const j = i * 4
    const v = (rgb[j] * 0.3 + rgb[j + 1] * 0.59 + rgb[j + 2] * 0.11) / 255
    y[i] = v
    yy[i] = v * v
    ym[i] = v * mask[i]
  }
  const mean = blur(y, 6),
    meanM = blur(mask, 6),
    a = blur(ym, 6),
    b = blur(yy, 6)
  for (let i = 0; i < count; i++) {
    a[i] = (a[i] - mean[i] * meanM[i]) / (b[i] - mean[i] * mean[i] + 0.003)
    b[i] = meanM[i] - a[i] * mean[i]
  }
  const ma = blur(a, 6),
    mb = blur(b, 6)
  for (let i = 0; i < count; i++) mask[i] = clamp(ma[i] * y[i] + mb[i])
}
function cleanHair(p, masks) {
  const { hair, scalp, skin, background } = masks
  const { visible, points, aligned } = p
  const core = faceMask(points, new DOMMatrix())
  guided(pixels(aligned).data, hair)
  const queue = new Int32Array(count),
    known = new Uint8Array(count),
    removal = plane()
  let used = 0
  for (let i = 0; i < count; i++) {
    const x = Math.abs((i % N) - CX) / W,
      y = (Math.floor(i / N) - CY) / W
    hair[i] *=
      visible[i] *
      (1 - core[i]) *
      (1 - ramp(y, 1.16, 1.32)) *
      (1 - (1 - ramp(x, 0.32, 0.49)) * ramp(y, -0.07, 0.02))
    if (hair[i] > 0.53 && y < -0.12 && x < 0.55) {
      queue[used++] = i
      known[i] = 1
    }
    if (x > 0.36 && x < 1.18 && y > -0.09) removal[i] = scalp[i] * visible[i]
  }
  // Permit wisps connected to the scalp, rejecting isolated brows and beard.
  for (let head = 0; head < used; head++) {
    const i = queue[head]
    for (let y = -N; y <= N; y += N)
      for (let x = -1; x <= 1; x++) {
        const j = i + x + y
        if (!known[j] && hair[j] > 0.14 && Math.abs((i % N) - (j % N)) <= 1) {
          known[j] = 1
          queue[used++] = j
        }
      }
  }
  for (let i = 0; i < count; i++) {
    hair[i] *= known[i]
    removal[i] = Math.max(removal[i], hair[i])
  }
  return { hair, skin, background, core, removal }
}

let templates
async function rank(hair) {
  templates ??= fetch(asset('silhouettes.json'))
    .then((r) => r.json())
    .catch(() => ({}))
  const small = new Float32Array(4096)
  for (let i = 0; i < count; i++)
    small[Math.floor((i % N) / 12) + 64 * Math.floor(i / N / 12)] += (255 * hair[i]) / 144
  function compare(ref, reverse) {
    let error = 0,
      union = 0,
      total = 0,
      profile = 0
    const rows = new Float32Array(64),
      cols = new Float32Array(64)
    for (let i = 0; i < 4096; i++) {
      const x = i % 64,
        y = i >> 6,
        delta = ref[i] - small[reverse ? i + 63 - 2 * x : i]
      const weight = (y >= 25 && y < 41 && x >= 18 && x < 46 ? 1.6 : 1) * (y >= 36 ? 1.3 : 1)
      error += weight * Math.abs(delta)
      union += weight * Math.max(ref[i], ref[i] - delta)
      total += 2 * ref[i] - delta
      rows[y] += delta
      cols[x] += delta
    }
    for (let j = 0; j < 64; j++) profile += Math.abs(rows[j]) + Math.abs(cols[j])
    return (0.8 * error) / Math.max(1, union) + (0.2 * profile) / Math.max(1, total)
  }
  const scores = Object.entries(await templates)
    .map(([id, ref]) => ({ id, error: Math.min(compare(ref, true), compare(ref, false)) }))
    .sort((a, b) => a.error - b.error)
  const { id, error } = scores[0] || { error: 1 }
  const margin = (scores[1]?.error ?? error) - error
  return {
    closestStyle: error <= 0.375 && (error <= 0.08 || margin >= 0.012) ? id : null,
    strong: error < 0.14 && margin > 0.06,
    error,
  }
}

function estimate({ hair, visible }, { closestStyle: id, strong, error }) {
  const result = (evidence, length = 'unknown', sides = 'unknown', confidence = 'low') => ({
    length,
    sides,
    confidence,
    evidence,
    texture: 'unknown',
    density: 'unknown',
  })
  const temples = [0, 0],
    ears = [0, 0],
    edge = new Map()
  let front = 0,
    clipped = 0
  for (let i = 0; i < count; i++)
    if (hair[i] > 0.55) {
      const col = i % N,
        x = Math.abs(col - CX) / W,
        y = (Math.floor(i / N) - CY) / W,
        s = +(col > CX)
      if (
        y < 0.08 &&
        (!visible[i - 5 * N] || !visible[i - 5] || !visible[i + 5] || col < 5 || col >= N - 5)
      )
        clipped++
      if (x < 0.3 && y < -0.07) {
        front++
        edge.set(col, y)
      }
      if (x > 0.48 && y > -0.32 && y < 0.03) temples[s] += 1 / (W * W)
      if (x > 0.5 && y > 0 && y < 0.43) ears[s] += 1 / (W * W)
    }
  if (front < 0.1 * W * W || edge.size < 0.48 * W)
    return result('I can’t see enough of the top and front. Check your length below.')
  if (clipped > 0.04 * W)
    return result('Some hair reaches the edge of the photo. Check the top and sides.')
  const sides =
    Math.min(...ears) > 0.012 && Math.min(...temples) > 0.06
      ? 'overEar'
      : Math.min(...temples) > 0.033
        ? 'full'
        : Math.max(...temples) < 0.035 && Math.max(...ears) < 0.01
          ? 'close'
          : 'unknown'
  const depth = front / (0.6 * W * W)
  const fringe = [...edge.values()].sort((a, b) => a - b)[Math.floor(0.9 * edge.size)]
  const conf = error < 0.06 && strong ? 'high' : 'medium'
  if (
    sides === 'close' &&
    fringe < -0.32 &&
    ((depth < 0.37 && Math.max(...temples) < 0.021) || (strong && id === 'buzz' && depth < 0.42))
  )
    return result('The top and both sides look closely clipped.', 'buzz', sides, conf)
  if (
    sides === 'overEar' &&
    ((strong && ['curtains', 'waves', 'wolf'].includes(id) && depth > 0.38) ||
      (Math.min(...ears) > 0.045 && depth > 0.4 && fringe < -0.3))
  )
    return result('The outline extends over both ears and matches a longer cut.', 'long', sides, conf)
  if (strong && sides !== 'overEar') {
    if (['quiff', 'slick', 'curls'].includes(id) && depth > 0.4)
      return result(
        'The top and sides resemble a medium cut. Check the front length when loose.',
        'medium',
        sides,
        'medium',
      )
    if (['crop', 'model', 'ivy', 'part', 'spikes'].includes(id))
      return result('The top and sides match a short cut.', 'short', sides, conf)
  }
  if (sides === 'close' && depth < 0.47 && fringe < -0.33)
    return result(
      'The sides look close. Check whether the top is buzzed or a little longer.',
      depth < 0.37 ? 'buzz' : 'short',
      sides,
    )
  return result(
    'I can’t tell how far the front reaches when loose. Check your length below.',
    'unknown',
    sides,
  )
}

// Frontal view shares the upright 768px grid with the desktop algorithms.
export async function portrait(url, who = 'selfie', signal) {
  const canvas = await imageCanvas(url)
  const found = await detectFaces(canvas)
  signal?.throwIfAborted()
  if (!found.length) throw Error('No clear face in the ' + who + '. Try a well-lit, front-facing photo.')
  if (found.length > 1) throw Error('Please crop the ' + who + ' to one person.')
  const p = align(canvas, found[0], who)
  await pause()
  const masks = await segmentHair(p.aligned)
  const flip = context()
  flip.setTransform(-1, 0, 0, 1, N, 0)
  flip.drawImage(p.aligned, 0, 0)
  const other = await segmentHair(flip.canvas)
  for (const key of ['hair', 'skin', 'background', 'scalp']) {
    const a = masks[key],
      b = other[key]
    for (let i = 0; i < count; i++) a[i] = 0.5 * (a[i] + b[i + N - 1 - 2 * (i % N)])
  }
  Object.assign(p, cleanHair(p, masks))
  const match = await rank(p.hair)
  return { ...p, closestStyle: match.closestStyle, estimate: estimate(p, match) }
}

function sample(data, mask, threshold = 0.65) {
  const channels = [[], [], []]
  for (let i = 0; i < count; i += 4)
    if (mask[i] > threshold) for (let c = 0; c < 3; c++) channels[c].push(data[4 * i + c])
  if (channels[0].length < 75) return null
  return channels.map((a) => a.sort((x, y) => x - y)[a.length >> 1])
}

// Estimate newly visible background from nearby reliable wall pixels.
// Average only background samples at successively coarser scales, filling
// holes from coarse to fine so the original wall texture survives elsewhere.
function backdrop(src, data, outer) {
  const levels = []
  let size = N,
    buf = new Float32Array(count * 4)
  for (let i = 0; i < count; i++)
    if (src.visible[i] && src.background[i] > 0.82 && src.removal[i] < 0.04 && outer[i] < 0.01) {
      for (let c = 0; c < 3; c++) buf[4 * i + c] = data[4 * i + c]
      buf[4 * i + 3] = 1
    }
  while (size > 1) {
    const d = Math.ceil(size / 2),
      next = new Float32Array(d * d * 4)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4,
          j = ((y >> 1) * d + (x >> 1)) * 4
        for (let c = 0; c < 4; c++) next[j + c] += buf[i + c]
      }
    levels.push({ buf, size })
    size = d
    buf = next
  }
  if (!buf[3]) throw Error('Leave a little more visible background around your hair.')
  for (let c = 0; c < 3; c++) buf[c] /= buf[3]
  while (levels.length) {
    const { buf: out, size: s } = levels.pop()
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const i = (y * s + x) * 4
        const fx = Math.max(0, Math.min(size - 1, x / 2 - 0.25)),
          fy = Math.max(0, Math.min(size - 1, y / 2 - 0.25))
        const a = Math.floor(fx),
          b = Math.floor(fy),
          dx = fx - a,
          dy = fy - b
        const j = (b * size + a) * 4,
          k = j + (a < size - 1 ? 4 : 0),
          row = b < size - 1 ? size * 4 : 0
        const weight = clamp(out[i + 3] / (N / s) ** 2)
        for (let c = 0; c < 3; c++) {
          const coarse =
            ((1 - dx) * buf[j + c] + dx * buf[k + c]) * (1 - dy) +
            ((1 - dx) * buf[j + c + row] + dx * buf[k + c + row]) * dy
          out[i + c] = coarse * (1 - weight) + (weight * out[i + c]) / Math.max(1, out[i + 3])
        }
      }
    size = s
    buf = out
  }
  return buf
}

function overlay(src, ref, { scale = 1, dx = 0, dy = 0, keepColor = true }) {
  const rgb = pixels(ref.aligned)
  const target = keepColor && sample(pixels(src.aligned).data, src.hair)
  const origin = target && sample(rgb.data, ref.hair)
  const shift = origin
    ? target.map((v, c) => 0.82 * Math.max(-85, Math.min(85, v - origin[c])))
    : [0, 0, 0]
  const span = (hair) => {
    const sides = []
    for (let y = CY - 118; y < CY - 67; y++)
      for (let x = 0; x < N; x++) if (hair[y * N + x] > 0.42) sides.push(Math.abs(x - CX))
    return sides.sort((a, b) => a - b)[Math.floor(0.98 * sides.length)] / W
  }
  const a = span(src.hair),
    b = span(ref.hair)
  const sx = scale * (b > 0.4 && b < 0.57 && a > b && a < 0.65 ? Math.min(1.086, a / b) : 1)
  const m = src.matrix
  const x = dx * src.canvas.width,
    y = dy * src.canvas.height
  const tx = m.a * x + m.c * y
  let ty = m.b * x + m.d * y
  const line = (mask) => {
    const ends = []
    for (let x = CX - 67; x < CX + 67; x++) {
      for (let y = CY; y >= 0; y--)
        if (mask[y * N + x] > 0.52) {
          ends.push(y)
          break
        }
    }
    return ends.sort((a, b) => a - b)[ends.length >> 1]
  }
  const start = line(src.hair),
    end = line(ref.hair)
  if (start > end && end < CY - 0.32 * W) ty += Math.min(start - end + 1, W * 0.066)
  const density = blur(ref.hair, 8)
  let area = 0
  for (let i = 0; i < count; i++) {
    const h = ref.hair[i]
    if (h > 0.45) area++
    // Reduce bright edge contamination without tinting fine specular details.
    const roll = origin ? ramp(rgb.data[i * 4], 0, Math.max(10, origin[0])) : 0
    for (let c = 0; c < 3; c++)
      rgb.data[4 * i + c] =
        (rgb.data[4 * i + c] + shift[c] * roll) *
        (1 - 0.25 * (1 - ramp(h, 0.3, 0.73)) * ramp(density[i], 0.15, 0.52))
    rgb.data[i * 4 + 3] = 255 * ramp(h, 0.14, 0.72)
  }
  if (area < 0.025 * W * W) throw Error('Hair is hard to see in this reference. Try another photo.')
  const layer = context(),
    fit = context()
  layer.putImageData(rgb, 0, 0)
  fit.setTransform(sx, 0, 0, scale, CX * (1 - sx) + tx, CY * (1 - scale) + ty)
  fit.drawImage(layer.canvas, 0, 0)
  return pixels(fit.canvas).data
}

function compose(src, texture) {
  const rgba = pixels(src.aligned).data
  const guard = blur(Float32Array.from(src.core), 6)
  const alpha = plane(),
    cheek = plane(),
    forehead = plane(),
    top = new Int32Array(N)
  let covered = 0
  for (let i = 0; i < count; i++) {
    const col = i % N,
      row = Math.floor(i / N),
      x = Math.abs(col - CX) / W,
      y = (row - CY) / W
    alpha[i] =
      (texture[4 * i + 3] / 255) *
      (1 - src.core[i]) *
      (1 - ramp(guard[i], 0, 0.52)) *
      (1 - ramp(y, 0.035, 0.16) * ramp(src.skin[i], 0.35, 0.73))
    if (alpha[i] > 0.55) {
      if (!top[col]) top[col] = row
      covered += src.visible[i]
    }
    if (x > 0.19 && x < 0.36 && y > 0.105 && y < 0.235) cheek[i] = 1
    if (x < 0.39 && y > -0.44 && y < -0.18 && src.skin[i] > 0.81 && src.hair[i] < 0.04) forehead[i] = 1
  }
  if (covered < 0.018 * W * W)
    throw Error('The hair moved outside the preview. Reset the positioning controls.')
  const skin = sample(rgba, forehead) || sample(rgba, cheek)
  const shadow = blur(alpha, 12)
  const outer = blur(src.removal, 22)
  const wall = backdrop(src, rgba, outer)
  // Extend the fade across exposed fringe shadows. Reuse a small patch
  // of the customer's own cheek texture on any newly visible skin.
  const fringe = blur(outer, 24)
  const detail = plane()
  for (let i = 0; i < count; i++)
    detail[i] = 0.3 * rgba[i * 4] + 0.6 * rgba[i * 4 + 1] + 0.1 * rgba[i * 4 + 2]
  const smooth = blur(detail, 2)
  const layer = context(),
    out = layer.createImageData(N, N)
  let revealed = 0
  for (let i = 0; i < count; i++) {
    const col = i % N,
      row = Math.floor(i / N),
      x = Math.abs(col - CX) / W,
      y = (row - CY) / W
    const side = clamp(ramp(x, 0.34, 0.48) * ramp(y, -0.41, -0.21) + ramp(y, -0.11, 0.015))
    const preserve = side * ramp(src.skin[i], 0.1, 0.87)
    const temple = (1 - ramp(x, 0.49, 0.535)) * ramp(y, -0.18, -0.03) * (1 - ramp(y, 0.08, 0.24))
    const front = (1 - ramp(x, 0.32, 0.47)) * ramp(y, -0.56, -0.4) * (1 - ramp(y, -0.15, -0.06))
    const old =
      Math.max(
        ramp(outer[i], 0.01, 0.19),
        ramp(src.removal[i], 0.13, 0.43),
        front * ramp(fringe[i], 0.01, 0.19),
      ) *
      (1 - preserve) *
      (1 - temple) *
      (1 - src.core[i]) *
      (1 - ramp(guard[i], 0.01, 0.44))
    const a = alpha[i],
      uncovered = (1 - a) * old,
      weight = a + uncovered
    if (weight < 0.002) continue
    if (uncovered > 0.55 && src.removal[i] > 0.35) revealed++
    const skull =
      (1 - ramp((x / 0.527) ** 2 + ((y + 0.06) / 0.74) ** 2, 0.95, 1.05)) *
      ramp(row - top[col], 1, 18) *
      (1 - ramp(y, -0.05, 0.08))
    const light =
      1 -
      0.18 * ramp(x, 0.08, 0.47) -
      0.11 * ramp(-y, 0.34, 0.66) -
      0.23 * shadow[i] +
      0.06 * Math.exp(-((x - 0.08) ** 2 + (y + 0.3) ** 2) / 0.023)
    const patch = (CY + 32 + Math.abs((row % 52) - 26)) * N + CX + 56 + Math.abs((col % 76) - 38)
    const grain = Math.max(-9, Math.min(9, detail[patch] - smooth[patch]))
    for (let c = 0; c < 3; c++) {
      const bg = wall[i * 4 + c]
      const fill = bg + (skin[c] * light + grain - bg) * skull
      out.data[i * 4 + c] = (texture[i * 4 + c] * a + fill * uncovered) / weight
    }
    out.data[i * 4 + 3] = weight * 255
  }
  layer.putImageData(out, 0, 0)
  return {
    layer: layer.canvas,
    notes: revealed > 0.075 * W * W ? ['Newly exposed forehead and background are approximate.'] : [],
  }
}

async function transfer(data, signal) {
  const src = await portrait(data.source, 'selfie', signal)
  signal?.throwIfAborted()
  const ref = await portrait(data.reference, 'reference', signal)
  signal?.throwIfAborted()
  const { layer, notes } = compose(src, overlay(src, ref, data))
  const { width: w, height: h } = src.canvas
  const target = context(w, h),
    mask = context(w, h)
  const inverse = src.matrix.inverse()
  const core = faceMask(src.points, inverse, w, h)
  const original = pixels(src.canvas).data
  target.drawImage(src.canvas, 0, 0)
  target.setTransform(inverse)
  target.drawImage(layer, 0, 0)
  const out = pixels(target.canvas),
    lock = mask.createImageData(w, h)
  let protectedPixels = 0
  for (let i = 0; i < core.length; i++) {
    lock.data[4 * i + 3] = 255
    if (!core[i]) continue
    protectedPixels++
    for (let c = 0; c < 3; c++) {
      out.data[4 * i + c] = original[4 * i + c]
      lock.data[4 * i + c] = 255
    }
  }
  if (!protectedPixels) throw Error('Could not verify the protected face region.')
  target.putImageData(out, 0, 0)
  mask.putImageData(lock, 0, 0)
  const image = target.canvas.toDataURL('image/png')
  const saved = pixels(await imageCanvas(image)).data
  let changedProtected = 0
  for (let i = 0; i < core.length; i++)
    if (core[i]) {
      const j = i * 4
      if (
        saved[j] !== original[j] ||
        saved[j + 1] !== original[j + 1] ||
        saved[j + 2] !== original[j + 2]
      )
        changedProtected++
    }
  if (changedProtected) throw Error('Preview failed the face protection check.')
  return { image, mask: mask.canvas.toDataURL('image/png'), protectedPixels, changedProtected, notes }
}

export async function browserVision(action, data, signal) {
  signal?.throwIfAborted()
  if (action === 'transfer') return transfer(data, signal)
  if (action !== 'analyze') throw Error('Unsupported photo action.')
  const { estimate: hair, shape, closestStyle } = await portrait(data.source, 'selfie', signal)
  return {
    shape,
    hair,
    closestStyle,
    notes: [
      'Estimated from the face outline. Adjust this if it looks off.',
      closestStyle
        ? 'Closest outline only. Check the fringe, texture and sides with your barber.'
        : 'No clear hairstyle match. Choose the details manually.',
    ],
  }
}
