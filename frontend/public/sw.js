/* Service worker Nota Balik.
   - Halaman (navigasi): ambil dari jaringan dulu; jika offline pakai salinan terakhir.
   - /assets/* (nama file ber-hash, tidak pernah berubah): pakai cache dulu.
   - Request API (domain lain) & non-GET tidak disentuh, data selalu langsung dari server. */
const CACHE = 'nota-balik-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL);
    // Simpan juga file JS/CSS yang dipakai index.html saat ini, agar bisa dibuka saat offline.
    try {
      const html = await (await c.match('/')).text();
      const assets = [...new Set(html.match(/\/assets\/[^"']+/g) || [])];
      await c.addAll(assets);
    } catch { /* tidak fatal */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/', copy));
          return res;
        })
        .catch(() => caches.match('/', { ignoreVary: true }))
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }))
    );
  }
});
