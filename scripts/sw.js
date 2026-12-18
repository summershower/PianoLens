// Registration is opt-in. Keep the last complete release until all clients
// have closed and the entire replacement has been downloaded successfully.
const scope = self.registration.scope
const prefix = 'pianolens:' + scope + ':'
const cacheName = prefix + self.release.version
const files = self.release.files.map((file) => new URL(file, scope).href)
const index = new URL('index.html', scope).href
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      try {
        await cache.addAll(
          files.map((file) => new Request(file, { cache: 'reload' })),
        )
      } catch (error) {
        await caches.delete(cacheName)
        throw error
      }
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName)
          await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  url.hash = ''
  if (request.mode === 'navigate') url.search = ''
  const key = url.href === scope ? index : url.href
  if (!files.includes(key)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      const hit = await cache.match(key)
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok) await cache.put(key, response.clone())
      return response
    })(),
  )
})
