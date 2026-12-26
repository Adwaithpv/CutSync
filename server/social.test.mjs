import assert from 'node:assert/strict'
import { test, mock, afterEach } from 'node:test'
import { resolveSocial } from './social.mjs'

const pin = 'https://www.pinterest.com/pin/123456789012345678/'
const reel = 'https://www.instagram.com/reel/abcd_123-XX/'
const pic = 'https://i.pinimg.com/736x/01/02/03/abcdefgh1234.jpg'
const cover = 'https://scontent.test.cdninstagram.com/v/clip.jpg?sig=ABC&v=3'
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const image = () =>
  new Response(Buffer.from(png, 'base64'), { headers: { 'Content-Type': 'image/png' } })
const page = (body) =>
  new Response('<html><head>' + body + '</head></html>', {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
const redirect = (location) => new Response(null, { status: 302, headers: { location } })
const meta = (url) => page('<meta property="og:image" content="' + url + '">')
const expected = 'data:image/png;base64,' + png

function stub(...responses) {
  const calls = []
  mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    const item = responses.shift()
    if (item instanceof Error) throw item
    if (!item) throw Error('Unexpected request')
    return item
  })
  return calls
}

afterEach(() => mock.restoreAll())

test('a streamed Pinterest page can include its OG tags after the document head', async () => {
  const calls = stub(
    new Response(
      '<html><head><script>const sample=\'<meta property="og:image" content="https://i.pinimg.com/unrelated.jpg">\'</script></head><body><meta content="' +
        pic +
        '" property="og:image"></body></html>',
      { headers: { 'content-type': 'text/html' } },
    ),
    image(),
  )
  assert.equal((await resolveSocial(pin)).image, expected)
  assert.deepEqual(
    calls.map((c) => c.url),
    [pin, pic],
  )
})

test('Reel link strips tracking, handles HTML entities and uses only anonymous requests', async () => {
  const calls = stub(
    page('<meta content="' + cover.replace('&', '&amp;') + '" PROPERTY="og:image"/>'),
    image(),
  )
  const ref = await resolveSocial(reel + '?igsh=private#fragment')
  assert.deepEqual(ref, { url: reel, image: expected, platform: 'Instagram' })
  assert.deepEqual(
    calls.map((c) => c.url),
    [reel, cover],
  )
  for (const { options } of calls) {
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.deepEqual(Object.keys(options.headers), ['accept'])
    assert.ok(options.signal instanceof AbortSignal)
  }
})
test('Pinterest short link resolves only within Pinterest and keeps the canonical pin', async () => {
  const intermediate = 'https://api.pinterest.com/url_shortener/Abc123/redirect/'
  const short = 'https://pin.it/Abc123'
  const calls = stub(
    redirect(intermediate),
    redirect(pin.replace('www.', 'in.') + 'sent/?invite=ABC'),
    meta(pic),
    image(),
  )
  const ref = await resolveSocial(short + '?foo=bar')
  assert.deepEqual(
    calls.map((c) => c.url),
    [short, intermediate, pin, pic],
  )
  assert.deepEqual(ref, { url: pin, platform: 'Pinterest', image: expected })
})
test('direct pin image and signed CDN redirects stay on approved hosts', async () => {
  const calls = stub(redirect('/cover2.png'), image())
  const ref = await resolveSocial(pic)
  assert.equal(ref.image, expected)
  assert.deepEqual(
    calls.map((c) => c.url),
    [pic, 'https://i.pinimg.com/cover2.png'],
  )
})
test('Instagram share URL resolves a canonical post and ignores videos', async () => {
  const post = 'https://www.instagram.com/p/QWERT123/'
  const calls = stub(
    redirect('/p/QWERT123/?igs=tracking'),
    page(
      '<meta property="og:video" content="https://scontent.test.cdninstagram.com/movie.mp4"><meta name="twitter:image" content="' +
        cover.replace('&', '&#38;') +
        '"/>',
    ),
    image(),
  )
  const ref = await resolveSocial('https://instagram.com/share/p/abc123/')
  assert.equal(ref.url, post)
  assert.equal(ref.image, expected)
  assert.deepEqual(
    calls.slice(1).map((c) => c.url),
    [post, cover],
  )
})
test('no outbound requests for invalid links, unsupported hosts, or login URLs', async () => {
  const calls = stub()
  for (const value of [
    null,
    {},
    '',
    'http://pin.it/abc',
    'https://pin.it.bad.invalid/abc',
    'https://user:password@www.instagram.com/reel/abcdef/',
    'https://instagram.com/accounts/login/',
    'https://instagram.com:8443/p/abc/',
  ]) {
    await assert.rejects(resolveSocial(value), { status: 400 })
  }
  assert.equal(calls.length, 0)
})
test('limited links remain usable when a site blocks access or omits an image', async () => {
  const calls = stub(
    new Error('secret offline error'),
    new Response('secret body', { status: 403 }),
    page('<title>Sign in</title>'),
    redirect('/accounts/login/'),
    redirect(reel),
  )
  for (let i = 0; i < 5; i++) {
    const ref = await resolveSocial(reel)
    assert.equal(ref.image, undefined)
    assert.equal(ref.url, reel)
    assert.match(ref.message, /screenshot/i)
    assert.doesNotMatch(ref.message, /secret/i)
  }
  assert.equal(calls.length, 5)
})
test('invalid page and media redirects never leave approved hosts or reach local targets', async () => {
  const calls = stub(
    redirect('https://example.org/foo'),
    redirect(reel),
    meta('https://i.pinimg.com.example.org/secret.jpg'),
    meta('https://127.0.0.1/img.jpg'),
    meta(pic),
    redirect('https://example.org/redirect.jpg'),
    meta('https://user:password@i.pinimg.com/secret.jpg'),
    meta('http://i.pinimg.com/foo'),
  )
  for (let i = 0; i < 7; i++) assert.equal((await resolveSocial(pin)).image, undefined)
  assert.deepEqual(
    calls.map((c) => c.url),
    [pin, pin, pin, pin, pin, pic, pin, pin],
  )
})
test('incorrect formats, oversized responses and mismatched payloads are refused', async () => {
  const calls = stub(
    new Response('<svg/>', { headers: { 'Content-Type': 'image/svg+xml' } }),
    new Response('<html/>', { headers: { 'Content-Type': 'image/jpeg' } }),
    new Response(Buffer.from(png, 'base64'), {
      headers: { 'Content-Type': 'image/png', 'content-length': '10000000' },
    }),
    new Response(Buffer.alloc(7 * 1024 * 1024), { headers: { 'Content-Type': 'image/png' } }),
  )
  for (let i = 0; i < 4; i++) assert.equal((await resolveSocial(pic)).image, undefined)
  assert.equal(calls.length, 4)
})
