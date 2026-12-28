// Salons often have a poor signal. What has been opened once keeps working
// there: the page asks the network first, everything else comes from the phone.
const CACHE = 'cutsync-shop-1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await self.clients.claim()
      for (const name of await caches.keys())
        if (name.startsWith('cutsync-shop-') && name !== CACHE) await caches.delete(name)
    })(),
  ),
)

const mine = (url) => url.startsWith(self.registration.scope)
// A phone or laptop with a full disk cannot keep copies, and Chrome then
// refuses large files. The page must still get its file, so it never waits for
// the copy, and a copy that fails is simply not there next time.
async function keep(key, answer) {
  try {
    await (await caches.open(CACHE)).put(key, answer)
  } catch {
    // Works online only.
  }
}
const find = (key) => caches.match(key).catch(() => undefined)
async function fresh(e) {
  const answer = await fetch(e.request)
  if (answer.status === 200) e.waitUntil(keep(e.request, answer.clone()))
  return answer
}

// Files that arrived before this worker did.
self.addEventListener('message', (e) => {
  const list = Array.isArray(e.data?.keep) ? e.data.keep.filter(mine) : []
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      for (const url of list) if (!(await cache.match(url))) await cache.add(url).catch(() => {})
    })().catch(() => {}),
  )
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !mine(request.url) || request.headers.has('range')) return
  if (request.mode === 'navigate') {
    const home = self.registration.scope
    e.respondWith(
      (async () => {
        try {
          const answer = await fetch(request, { signal: AbortSignal.timeout(6000) })
          // The signal can drop halfway. Take all of the page, or the kept one.
          await answer.clone().arrayBuffer()
          if (answer.ok) e.waitUntil(keep(home, answer.clone()))
          return answer
        } catch (error) {
          const kept = await find(home)
          if (kept) return kept
          throw error
        }
      })(),
    )
    return
  }
  e.respondWith(
    (async () => {
      const kept = await find(request.url)
      if (!kept) return fresh(e)
      // Hashed files never change. The rest is renewed for the next visit.
      if (!request.url.includes('/assets/')) e.waitUntil(fresh(e).catch(() => {}))
      return kept
    })(),
  )
})
