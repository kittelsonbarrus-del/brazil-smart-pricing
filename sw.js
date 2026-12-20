const prefix = 'bsp-' + self.registration.scope + '-',
  name = prefix + '054-1'
const files = [
  './',
  './index.html',
  './manifest.json',
  './apple-touch-icon.png',
  './icon192.png',
  './icon512.png',
  './web/engine/ui.mjs',
  './web/engine/workspaces.mjs',
  './web/engine/screen.css',
  './web/engine/pricing.mjs',
  './web/engine/export.mjs',
]
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(name)
      await cache.addAll(files.map((f) => new Request(f, { cache: 'reload' })))
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && e.request.url.startsWith(self.registration.scope))
    e.respondWith(
      caches
        .open(name)
        .then(async (c) => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)),
    )
})
