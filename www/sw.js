const SHELL = 'shell-v2', RUNTIME = 'runtime-v2';
const ASSETS = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'manifest.webmanifest', 'icon.svg', 'vendor/leaflet.js', 'vendor/leaflet.css'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(SHELL)
      .then(c => Promise.allSettled(ASSETS.map(a => c.add(a))))   // one missing file must not break install
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== RUNTIME).map(k => caches.delete(k))))
      .then(() => clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  const isTile = u.hostname.endsWith('openstreetmap.org');
  const isApi = u.hostname === 'geodesy.noaa.gov';

  // Map tiles: cache-first. NGS API: network-first, fall back to cache when offline.
  if (isTile || isApi) {
    e.respondWith(caches.open(RUNTIME).then(async c => {
      const hit = await c.match(e.request);
      if (isTile && hit) return hit;
      try {
        const r = await fetch(e.request);
        if (r.ok) c.put(e.request, r.clone());
        return r;
      } catch (err) {
        if (hit) return hit;
        throw err;
      }
    }));
    return;
  }

  // App files: network-first so updates show up, cache when offline.
  if (u.origin === location.origin) {
    e.respondWith(
      fetch(e.request)
        .then(r => { if (r.ok) caches.open(SHELL).then(c => c.put(e.request, r.clone())); return r; })
        .catch(() => caches.match(e.request))
    );
  }
});
