/* Static public resources only. No forms, trackers or external services. */
const CACHE = 'riviera-card-public-v20270102-3';
const ASSETS = ['/', '/portrait-alexandre.jpg', '/QR.png', '/favicon.svg', '/manifest.webmanifest', '/icon-180.png', '/icon-192.png', '/icon-512.png', '/languages-iso639-3.json', '/contact/Alexandre-Livens.vcf', '/contact/Pierre-Hermetz.vcf?v=63eac9ee'];
const paths = new Set(ASSETS.map(path => new URL(path, self.location.origin).pathname));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(url => new Request(url, {cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('riviera-card-public-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const navigation = request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html');
  if (!navigation && !paths.has(url.pathname)) return;
  const key = navigation ? '/' : url.pathname + url.search;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request, {cache:'no-cache'});
      if (response.ok && response.type === 'basic') {
        try { await cache.put(key, response.clone()); } catch {}
        return response;
      }
      if (response.status < 500) return response;
      return (await cache.match(key)) || response;
    } catch (error) {
      const saved = await cache.match(key);
      if (saved) return saved;
      throw error;
    }
  })());
});
