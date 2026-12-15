/*
 * Мінімальний service worker Web UI (owner, 2026-12-10): потрібен, щоб Android встановлював справжній PWA.
 * - Сторінки (HTML) — спершу мережа, кеш лише запасом: свіжа збірка видна одразу.
 * - Кешуються лише хешовані файли збірки (`/_next/static/`): ім'я міняється з кожною збіркою, тож старе не підмішається.
 * - `/api/*` і вхід (`/app/login`) не кешуються ніколи: дані й сесія — лише з мережі.
 * - Реєструється лише в production-збірці (`shell/service-worker.tsx`): у `next dev` імена чанків не хешуються, і кеш-першим він віддавав би старий код.
 * TODO(offline): офлайн-дані (останній стан сторінок) — окреме рішення власника; зараз без мережі лише запасний HTML.
 */
const STATIC_CACHE = 'macontrol-static-v1';
const PAGES_CACHE = 'macontrol-pages-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  const keep = new Set([STATIC_CACHE, PAGES_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (path.startsWith('/api/') || path.startsWith('/app/login')) return;

  if (path.startsWith('/_next/static/')) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Редирект на вхід чи помилка не стають запасною сторінкою.
          if (response.ok && !response.redirected) {
            const copy = response.clone();
            caches.open(PAGES_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.open(PAGES_CACHE).then((cache) => cache.match(request)).then((hit) => hit ?? Response.error())),
    );
  }
});
