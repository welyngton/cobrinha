// Rede primeiro, cópia guardada depois: atualiza sozinho e funciona sem internet.
const CACHE = 'cobrinha-v1';
const FILES = [
  './', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png',
  'js/main.js', 'js/engine.js', 'js/lcd.js', 'js/snake.js', 'js/pixels.js', 'js/handset.js', 'js/sound.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r ?? Response.error())),
  );
});
