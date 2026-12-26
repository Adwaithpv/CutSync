// This allowlist is shared by the browser and server. No arbitrary image proxy.
const pinterestHosts = new Set(
  'com ca co.uk co.nz com.au at be ch cl co co.in de dk es fr gr id ie in it jp kr mx nl nz ph pl pt ru se tw vn com.br com.mx com.tr co.kr com.ar'
    .split(' ')
    .map((tld) => 'pinterest.' + tld),
)
const pinLocales =
  /^(?:www|m|in|uk|au|nz|us|ca|br|de|es|fr|it|jp|kr|mx|ph|pt|id|tr|nl|ar|za|ru|pl|ch|se|fi|dk|no|co|tw|gr|nz|at|be|cl|ie|sg|vn|th|ro)$/
const invalid = () =>
  new Error(
    'Use a Pinterest Pin or an Instagram Reel or post link. Boards and profiles cannot be imported.',
  )
export function parseSocial(raw) {
  if (typeof raw !== 'string' || raw.length > 3000) throw invalid()
  let s = raw.trim()
  if (/[\s\\\u0000-\u001F\u007F]/.test(s)) throw invalid()
  if (!s.includes('://') && /^[a-z0-9.-]+\//i.test(s)) s = 'https://' + s
  let u
  try {
    u = new URL(s)
  } catch {
    throw invalid()
  }
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    u.port ||
    !/^https:\/\/[a-z0-9.-]+\//i.test(s)
  )
    throw invalid()
  let host = u.hostname
  const path = u.pathname
  if (host === 'api.pinterest.com' && /^\/url_shortener\/[A-Za-z0-9_-]{3,100}\/redirect\/?$/.test(path))
    return { url: u.origin + path, platform: 'Pinterest' }
  if (host === 'pin.it' && /^\/[A-Za-z0-9_-]{3,100}\/?$/.test(path))
    return { url: 'https://pin.it/' + path.split('/')[1], platform: 'Pinterest' }
  if (
    host === 'i.pinimg.com' &&
    /^\/(?:originals|[0-9]{2,4}x(?:[0-9]{1,4})?(?:_[a-z]+)?)\/(?:[a-f0-9]{2}\/){3}[a-z0-9_-]{8,100}\.(?:jpe?g|png|webp)$/i.test(
      path,
    )
  )
    return { url: u.origin + path, platform: 'Pinterest' }
  if (['instagram.com', 'www.instagram.com', 'm.instagram.com'].includes(host)) {
    const post = path.match(/^\/(?:[a-zA-Z0-9._]{1,30}\/)?(reels?|p|tv)\/([a-zA-Z0-9_-]{3,64})\/?$/)
    const share = path.match(/^\/share\/(?:(?:reel|p)\/)?[a-zA-Z0-9_-]{3,100}\/?$/)
    if (share)
      return { url: 'https://www.instagram.com' + path.replace(/\/?$/, '/'), platform: 'Instagram' }
    if (post)
      return {
        url:
          'https://www.instagram.com/' + (post[1] === 'reels' ? 'reel' : post[1]) + '/' + post[2] + '/',
        platform: 'Instagram',
      }
  }
  if (pinLocales.test(host.split('.')[0])) host = host.split('.').slice(1).join('.')
  if (pinterestHosts.has(host)) {
    const pin = path.match(/^\/pin\/(?:[^/]{1,300}--)?(\d{3,30})(?:\/sent)?\/?$/i)
    if (pin) return { url: 'https://www.pinterest.com/pin/' + pin[1] + '/', platform: 'Pinterest' }
  }
  throw invalid()
}
export function sharedText(raw) {
  const match = raw.trim().match(/https:\/\/[^\s<>"']+/i)
  return match ? match[0].replace(/[)\],.!?…]+$/u, '') : raw.trim()
}
export function referenceName(item) {
  if (item.platform === 'Pinterest') return 'Pinterest Pin'
  if (item.platform === 'Instagram')
    return /\/p\/|\/tv\//.test(item.url) ? 'Instagram post' : 'Instagram Reel'
  return Number.isFinite(item.seconds) ? 'Video frame' : 'Reference photo'
}
export function timeLabel(t) {
  if (!Number.isFinite(t)) return ''
  const tenths = Math.round(t * 10)
  return (
    Math.floor(tenths / 600) +
    ':' +
    String(Math.floor(tenths / 10) % 60).padStart(2, '0') +
    '.' +
    (tenths % 10)
  )
}
