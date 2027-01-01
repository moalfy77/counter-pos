// Keeps the app working with no internet. Fresh files win when online.
const CACHE = 'counter-v3';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'qr.js', 'manifest.webmanifest', 'icon.png', 'logo.png', 'drinks.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('counter-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request, { signal: AbortSignal.timeout(3000) });
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch (err) { return (await cache.match(e.request, { ignoreSearch: true })) || (await cache.match('./')); }
  })());
});
