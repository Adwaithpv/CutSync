// Salons often have a poor signal. What has been opened once keeps working
// there: the page asks the network first, everything else comes from the phone.
const CACHE = 'cutsync-shop-1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('cutsync-shop-') && name !== CACHE) await caches.delete(name)
      await self.clients.claim()
    })(),
  ),
)

const mine = (url) => url.startsWith(self.registration.scope)
async function fresh(request) {
  const answer = await fetch(request)
  if (answer.status === 200) await (await caches.open(CACHE)).put(request, answer.clone())
  return answer
}

// Files that arrived before this worker did.
self.addEventListener('message', (e) => {
  const list = Array.isArray(e.data?.keep) ? e.data.keep.filter(mine) : []
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      for (const url of list) if (!(await cache.match(url))) await cache.add(url).catch(() => {})
    })(),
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
          if (answer.ok) await (await caches.open(CACHE)).put(home, answer.clone())
          return answer
        } catch (error) {
          const kept = await caches.match(home)
          if (kept) return kept
          throw error
        }
      })(),
    )
    return
  }
  e.respondWith(
    (async () => {
      const kept = await caches.match(request.url)
      if (!kept) return fresh(request)
      // Hashed files never change. The rest is renewed for the next visit.
      if (!request.url.includes('/assets/')) e.waitUntil(fresh(request).catch(() => {}))
      return kept
    })(),
  )
})
