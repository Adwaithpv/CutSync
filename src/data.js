import { asset, hosted } from './runtime.js'

export const styles = [
  [
    'crop',
    'Textured crop',
    'trim',
    'low',
    'trim',
    'natural',
    'Short',
    'A broken fringe with airy texture and a low taper.',
  ],
  [
    'curtains',
    'Curtains',
    'keep',
    'natural',
    'keep',
    'natural',
    'Long',
    'Keep length at the temples for a soft centre part.',
  ],
  [
    'curls',
    'Curly taper',
    'keep',
    'low',
    'keep',
    'natural',
    'Medium',
    'Keep the curl pattern intact and taper around the ears.',
  ],
  [
    'quiff',
    'Modern quiff',
    'keep',
    'mid',
    'keep',
    'natural',
    'Medium',
    'Leave the front long enough to style up and back.',
  ],
  [
    'buzz',
    'Buzz cut',
    'short',
    'mid',
    'off',
    'square',
    'Short',
    'Close, even length with a clean blend at the temples.',
  ],
  [
    'part',
    'Side part',
    'trim',
    'low',
    'off',
    'natural',
    'Short',
    'Leave enough hair to follow the natural parting.',
  ],
  [
    'wolf',
    'Wolf cut',
    'keep',
    'natural',
    'keep',
    'natural',
    'Long',
    'Preserve length around the ears and shape soft layers.',
  ],
  [
    'slick',
    'Slick back',
    'keep',
    'mid',
    'off',
    'square',
    'Medium',
    'Leave enough length to sweep straight back.',
  ],
  [
    'waves',
    'Wavy fringe',
    'keep',
    'natural',
    'keep',
    'natural',
    'Long',
    'Keep loose waves and a soft, face-framing fringe.',
  ],
  [
    'spikes',
    'Spiky fade',
    'trim',
    'high',
    'trim',
    'square',
    'Short',
    'A short textured top with height through the centre.',
  ],
  [
    'ivy',
    'Ivy League',
    'trim',
    'low',
    'off',
    'round',
    'Short',
    'A neat, gently tapered cut with a side-swept front.',
  ],
  [
    'model',
    'Crew cut',
    'short',
    'natural',
    'off',
    'natural',
    'Short',
    'A close, even crop with soft edges and a natural finish.',
  ],
].map(([id, name, top, sides, fringe, neck, length, detail]) => ({
  id,
  name,
  top,
  sides,
  fringe,
  neck,
  length,
  detail,
  src: asset('styles/' + id + '.png'),
  // The same portrait at a tenth of the size, for walls and buttons.
  small: asset('styles/small/' + id + '.webp'),
}))

export const customStyle = {
  id: 'custom',
  name: 'My reference',
  top: 'keep',
  sides: 'natural',
  fringe: 'keep',
  neck: 'natural',
  length: 'Custom',
  detail: 'Review the reference together. Choose what to copy and what to keep.',
}
export const planFor = (s) => ({
  top: s.top,
  sides: s.sides,
  skin: false,
  fringe: s.fringe,
  neck: s.neck,
  note: '',
})
export const defaultFit = { scale: 1, dx: 0, dy: 0, keepColor: true }
export const fields = {
  top: ['Top', { keep: 'Keep length', trim: 'Light trim', short: 'Short' }],
  sides: ['Sides', { natural: 'Natural', low: 'Low taper', mid: 'Mid fade', high: 'High fade' }],
  skin: ['Scalp visibility', { false: 'No skin fade', true: 'Allow skin fade' }],
  fringe: ['Fringe', { keep: 'Keep length', trim: 'Light trim', off: 'Clear forehead' }],
  neck: ['Neckline', { natural: 'Natural', round: 'Rounded', square: 'Square' }],
}
export const langs = {
  'en-IN': 'English',
  'hi-IN': 'हिन्दी',
  'kn-IN': 'ಕನ್ನಡ',
  'ta-IN': 'தமிழ்',
  'gu-IN': 'ગુજરાતી',
  'pa-IN': 'ਪੰਜਾਬੀ',
  'or-IN': 'ଓଡ଼ିଆ',
  'te-IN': 'తెలుగు',
  'ml-IN': 'മലയാളം',
  'bn-IN': 'বাংলা',
  'mr-IN': 'मराठी',
}
// The app itself knows a plan in these. The others are translated by Sarvam.
export const nativeLangs = Object.keys(langs).slice(0, 7)
export function download(url, filename) {
  const a = document.createElement('a')
  a.download = filename
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
}
export async function request(action, data, key, signal) {
  if (hosted) {
    signal?.throwIfAborted()
    if (action === 'analyze' || action === 'transfer') {
      const { browserVision } = await import('./browserVision.js')
      return browserVision(action, data, signal)
    }
    if (action === 'hair-scan') {
      const { browserScan } = await import('./browserScan.js')
      return browserScan(data, signal)
    }
    const { browserSarvam } = await import('./browserSarvam.js')
    return browserSarvam(action, data, key, signal)
  }
  const r = await fetch('/api/' + action, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CutSync': 'studio',
      ...(key ? { 'X-Sarvam-Key': key } : {}),
    },
    body: JSON.stringify(data),
    signal:
      signal && AbortSignal.any
        ? AbortSignal.any([signal, AbortSignal.timeout(100000)])
        : signal || AbortSignal.timeout(100000),
  })
  const body = await r
    .json()
    .catch(() => ({ error: 'Something went wrong. Restart CutSync and try again.' }))
  if (!r.ok || body.error) throw Error(body.error || 'Request failed. Please try again.')
  return body
}
export const readFile = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(Error('File could not be read.'))
    r.readAsDataURL(file)
  })
export async function inline(url, signal) {
  if (url.startsWith('data:')) return url
  const res = await fetch(url, { signal })
  if (!res.ok) throw Error('Photo unavailable.')
  return readFile(await res.blob())
}
export async function loadImage(src) {
  const im = new Image()
  im.src = src
  await im.decode()
  return im
}
export async function prepare(file) {
  if (!file || !/^image\/(png|jpeg|webp)$/i.test(file.type))
    throw Error('Choose a JPG, PNG or WebP image.')
  if (file.size > 24 * 1024 * 1024) throw Error('Choose an image under 24 MB.')
  const src = await readFile(file)
  const im = await loadImage(src).catch(() => {
    throw Error('Cannot read this photo. Try a different JPG or PNG.')
  })
  if (Math.min(im.width, im.height) < 120) throw Error('Use a larger image with a clear face.')
  return resize(im, 1280)
}
export function resize(im, max, fmt = 'image/png') {
  const w = im.videoWidth || im.width,
    h = im.videoHeight || im.height
  const scale = Math.min(1, max / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * scale)
  c.height = Math.round(h * scale)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#e6e2d9'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(im, 0, 0, c.width, c.height)
  return c.toDataURL(fmt, 0.93)
}
export function vault(op, value) {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open(hosted ? 'cutsync-pages-v1' : 'cutsync-v1', 1)
    db.onupgradeneeded = () => db.result.createObjectStore('looks', { keyPath: 'id' })
    db.onerror = () => reject(Error('This browser is blocking local storage.'))
    db.onsuccess = () => {
      const tx = db.result.transaction('looks', op === 'getAll' ? 'readonly' : 'readwrite')
      const object = tx.objectStore('looks')
      const query = op === 'getAll' ? object.getAll() : object[op](value)
      tx.oncomplete = () => {
        resolve(query.result)
        db.result.close()
      }
      tx.onabort = () => reject(Error('Could not update this device. Check browser storage.'))
    }
  })
}
