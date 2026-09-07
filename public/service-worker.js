// Cache only the generic device queue shell. User-selected pending work lives in IndexedDB.
const OFFLINE_CACHE = 'ddalbae-offline-v5';
const OFFLINE_ASSETS = [
  '/offline.html',
  '/offline-work.js',
  '/queue-store.js',
  '/offline-i18n.js',
  '/locale-registry.js',
  '/locale-engine.js',
  ...['ko', 'en', 'zh', 'vi', 'ja', 'ru', 'es'].map(
    (code) => '/locales/' + code + '.json',
  ),
];
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll(OFFLINE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) =>
                  key.startsWith('ddalbae-offline-') && key !== OFFLINE_CACHE,
              )
              .map((key) => caches.delete(key)),
          ),
        ),
      self.clients.claim(),
    ]),
  );
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin === self.location.origin &&
    OFFLINE_ASSETS.includes(url.pathname) &&
    event.request.method === 'GET'
  ) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(url.pathname)),
    );
    return;
  }
  if (
    event.request.mode === 'navigate' &&
    url.origin === self.location.origin &&
    !/signin-with-chatgpt|signout-with-chatgpt|callback/.test(url.pathname)
  )
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match('/offline.html').then(
          (response) =>
            response ||
            new Response('인터넷 연결 후 다시 시도하세요.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            }),
        ),
      ),
    );
});
