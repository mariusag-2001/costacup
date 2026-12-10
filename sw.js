// Appen skal kunne åpnes uten dekning. Nett først, mellomlager som reserve.
const CACHE = 'costacup-v13';
const FILES = ['./', 'index.html', 'style.css', 'config.js', 'courses.js', 'store.js', 'logic.js', 'day.js', 'fun.js', 'app.js', 'manifest.webmanifest', 'icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const timeout = new Promise((_, no) => setTimeout(no, 3000));
  e.respondWith(
    Promise.race([fetch(e.request.url, { cache: 'no-cache' }), timeout])
      .then(res => {
        const copy = res.clone();
        if (res.ok) caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
