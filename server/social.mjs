import { parseSocial } from '../src/social.js'

// Import only an anonymous link preview. Never use a logged-in browser, pass
// cookies or subscription keys, follow an arbitrary URL, or fetch a video.
const pageLimit = 3 * 1024 * 1024
const imageLimit = 6 * 1024 * 1024
const redirects = new Set([301, 302, 303, 307, 308])
const previewError = new Error('Preview unavailable')

function secureUrl(value, base) {
  if (!value || value.length > 8192) throw previewError
  const u = new URL(value, base)
  if (u.protocol !== 'https:' || u.username || u.password || u.port) throw previewError
  u.hash = ''
  return u
}

function mediaUrl(url, platform) {
  const host = url.hostname
  if (platform === 'Pinterest') return host === 'i.pinimg.com'
  return (
    (host.endsWith('.cdninstagram.com') || host.endsWith('.fbcdn.net')) &&
    !host.startsWith('static.') &&
    !url.pathname.startsWith('/rsrc.php/')
  )
}

// Pinterest can publish OG tags after </head> in a streamed document.
// Never execute external markup or send the document to the browser.
function decodeEntities(value) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#\d{1,7}|#x[a-f0-9]{1,6});/gi, (s) => {
    const entity = s.slice(1, -1).toLowerCase()
    if (entity[0] === '#') {
      const code = entity[1] === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    }
    return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }[entity]
  })
}

function previewUrl(head, base, platform) {
  const candidates = new Map()
  for (const [tag] of head.matchAll(/<meta\b[^>]{1,12000}>/gi)) {
    const attrs = Object.create(null)
    for (const attr of tag.matchAll(/\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/g)) {
      attrs[attr[1].toLowerCase()] = attr[2] ?? attr[3] ?? attr[4]
    }
    const key = (attrs.property || attrs.name || '').toLowerCase()
    if (
      !attrs.content ||
      candidates.has(key) ||
      ![
        'og:image:secure_url',
        'og:image',
        'og:image:url',
        'twitter:image',
        'twitter:image:src',
      ].includes(key)
    )
      continue
    try {
      const img = secureUrl(decodeEntities(attrs.content), base)
      if (mediaUrl(img, platform)) candidates.set(key, img)
    } catch {
      // A broken metadata field should not hide a valid alternative.
    }
  }
  return (
    candidates.get('og:image:secure_url') ||
    candidates.get('og:image') ||
    candidates.get('og:image:url') ||
    candidates.get('twitter:image') ||
    candidates.get('twitter:image:src')
  )
}

async function read(response, image) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (
    !response.ok ||
    !response.body ||
    (image
      ? !['image/png', 'image/jpeg', 'image/webp'].includes(type) ||
        Number(response.headers.get('content-length')) > imageLimit
      : !['text/html', 'application/xhtml+xml'].includes(type))
  )
    throw previewError
  const reader = response.body.getReader()
  const limit = image ? imageLimit : pageLimit
  let total = 0
  const chunks = []
  try {
    while (total < limit || image) {
      const { done, value } = await reader.read()
      if (done) break
      if (image && value.length + total > imageLimit) throw previewError
      const slice = Buffer.from(value.subarray(0, limit - total))
      chunks.push(slice)
      total += slice.length
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  const buf = Buffer.concat(chunks)
  if (!image) return buf.toString('utf8').replace(/<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '')
  const magic = buf.subarray(0, 12).toString('hex')
  const verified =
    (type === 'image/jpeg' && magic.startsWith('ffd8ff')) ||
    (type === 'image/png' && magic.startsWith('89504e470d0a1a0a')) ||
    (type === 'image/webp' && /^52494646.{8}57454250$/.test(magic))
  if (!verified) throw previewError
  return 'data:' + type + ';base64,' + buf.toString('base64')
}

export async function resolveSocial(raw) {
  let ref
  try {
    ref = parseSocial(raw)
    secureUrl(ref.url)
  } catch {
    throw Object.assign(new Error('Paste a Pinterest Pin or Instagram Reel or post link.'), {
      status: 400,
    })
  }
  const { platform } = ref
  const signal = AbortSignal.timeout(8500)
  try {
    let target = secureUrl(ref.url)
    let image = mediaUrl(target, platform)
    const seen = new Set()
    while (seen.size < 6 && !seen.has(target.href)) {
      seen.add(target.href)
      const res = await fetch(target.href, {
        redirect: 'manual',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal,
        headers: {
          accept: image ? 'image/jpeg,image/png,image/webp' : 'text/html,application/xhtml+xml',
        },
      })
      try {
        if (redirects.has(res.status)) {
          const next = secureUrl(res.headers.get('location'), target)
          if (image) {
            if (!mediaUrl(next, platform)) throw previewError
            target = next
          } else {
            const parsed = parseSocial(next.href)
            if (parsed.platform !== platform) throw previewError
            target = secureUrl(parsed.url)
            image = mediaUrl(target, platform)
            if (!image && target.hostname !== 'api.pinterest.com') ref = parsed
          }
          continue
        }
        const result = await read(res, image)
        if (image) return { url: ref.url, platform, image: result }
        target = previewUrl(result, target, platform)
        if (!target) break
        image = true
      } finally {
        if (!res.bodyUsed) await res.body?.cancel().catch(() => {})
      }
    }
  } catch {
    // Do not surface external response bodies, signed URLs or network errors.
  }
  return {
    url: ref.url,
    platform,
    message:
      platform +
      ' did not supply a usable public cover. Add a screenshot or choose a frame from your video.',
  }
}
