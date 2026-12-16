// Service worker simples: abre o app mesmo com internet ruim.
// - Páginas: tenta a rede primeiro (sempre pega a versão nova), cai no cache se estiver offline.
// - Arquivos de /assets/ (nomes com hash), ícones e fontes: cache primeiro.
// - API e login (outros domínios) não passam pelo cache.
const CACHE = 'caju-v4';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/caju-logo.svg', '/caju-symbol.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  const cacheFirst =
    (sameOrigin && (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/'))) ||
    FONT_HOSTS.includes(url.hostname);
  if (!cacheFirst) return;

  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
