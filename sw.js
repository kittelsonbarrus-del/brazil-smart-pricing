const prefix = 'bsp-' + self.registration.scope + '-',
  name = prefix + '057-1'
const files = [
  './',
  './index.html',
  './manifest.json',
  './apple-touch-icon.png',
  './icon192.png',
  './icon512.png',
  './web/engine/ui.mjs',
  './web/engine/brand.png',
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
      const previous = (await caches.keys()).some((key) => key.startsWith(prefix) && key !== name)
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      await self.clients.claim()
      if (previous) {
        const windows = await self.clients.matchAll({ type: 'window' })
        void Promise.allSettled(
          windows.filter((w) => w.url.startsWith(self.registration.scope)).map((w) => w.navigate(w.url)),
        )
      }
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
