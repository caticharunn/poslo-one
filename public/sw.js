// Od 17.12.2026 web više nije aplikacija (nema PWA ni web obavijesti): ovaj service worker samo briše sebe i stari keš.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => clients.forEach((c) => c.navigate(c.url).catch(() => {})))
      .catch(() => {})
  );
});
