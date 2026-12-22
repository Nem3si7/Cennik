/* Praca bez internetu: najpierw sieć, a gdy jej brak, ostatnio zapisana kopia. */
const C = 'cennik-v1';
const FILES = ['./', 'index.html', 'app.js', 'store.js', 'dane-ui.js', 'engine.js', 'geo.js', 'tms.js', 'xlsx.full.min.js', 'jszip.min.js', 'manifest.json', 'dane.json', 'icon-192.png', 'icon-512.png',
  'inter-latin-wght-normal.woff2', 'inter-latin-ext-wght-normal.woff2', 'space-grotesk-latin-wght-normal.woff2', 'space-grotesk-latin-ext-wght-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('cennik-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(C);
    try {
      const r = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(6000) });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (x) { return (await c.match(e.request, { ignoreSearch: true })) || Response.error(); }
  })());
});
