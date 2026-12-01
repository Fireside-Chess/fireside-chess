// Fireside Chess offline: every file of the build is stored on the first visit and served from the device after.
// scripts/sw-build.mjs fills in FILES and VERSION after each build. A new version installs in the background and
// waits; the page tells it to take over at the next launch (main.ts), so a game never swaps code mid-move.
const VERSION = '__VERSION__', FILES = __FILES__, CACHE = `fireside-${VERSION}`;

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('fireside-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return (await c.match(req, { ignoreSearch: true, ignoreVary: true }))
      ?? (req.mode === 'navigate' ? await c.match('./index.html') : undefined)
      ?? fetch(req);
  })());
});
