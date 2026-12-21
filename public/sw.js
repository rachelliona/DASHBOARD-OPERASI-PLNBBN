/* Service worker: cangkang aplikasi di-cache agar terbuka cepat dan tetap tampil saat offline.
   Data (Google Sheets, snapshot) TIDAK pernah di-cache di sini: selalu diambil langsung dari jaringan. */
const V = 'pln-bbn-v102', SHELL = ['./', './manifest.webmanifest', './icon-192.png']
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url); if (u.origin !== location.origin) return
  if (r.mode === 'navigate') { e.respondWith(fetch(r, { cache: 'no-cache' }).then(x => { caches.open(V).then(c => c.put('./', x.clone())); return x }).catch(() => caches.match('./'))); return }
  // data JSON (ref SI, dll): selalu ambil terbaru dulu, cache hanya cadangan offline
  if (u.pathname.endsWith('.json')) { e.respondWith(fetch(r, { cache: 'no-cache' }).then(x => { if (x.ok) caches.open(V).then(c => c.put(r, x.clone())); return x }).catch(() => caches.match(r))); return }
  e.respondWith(caches.match(r).then(h => h || fetch(r).then(x => { if (x.ok) caches.open(V).then(c => c.put(r, x.clone())); return x })))
})
