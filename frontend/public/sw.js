const CACHE_NAME = 'wellmora-v4.0-cache-__BUILD_TIMESTAMP__';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg'
];

// Listen for message from frontend to force activate immediately on mobile PWAs
self.addEventListener('message', (event) => {
  if (event.data && (event.data.type === 'SKIP_WAITING' || event.data === 'SKIP_WAITING')) {
    self.skipWaiting();
  }
  if (event.ports && event.ports[0]) {
    try {
      event.ports[0].postMessage({ status: 'ok' });
    } catch (e) {}
  }
});

self.addEventListener('install', (event) => {
  self.skipWaiting(); // Force waiting SW to activate immediately
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch(err => {
        console.warn('⚠️ Pre-caching warning:', err);
      });
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            console.log('🧹 Clearing old service worker cache:', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Bypass cross-origin API requests completely (e.g. backend hosted on Render or separate host)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Bypass non-GET mutation requests (POST, PUT, DELETE, PATCH) so they are never intercepted by SW
  if (event.request.method !== 'GET') {
    return;
  }

  // Bypass API and financial data endpoints so backend data is always live and never served from SW cache
  const path = url.pathname;
  if (
    path.startsWith('/api/') || 
    path.startsWith('/auth/') || 
    path.startsWith('/transactions') || 
    path.startsWith('/bank-transactions') || 
    path.startsWith('/bank-accounts') || 
    path.startsWith('/partner-flows') || 
    path.startsWith('/wholesale-purchases') || 
    path.startsWith('/masters') || 
    path.startsWith('/orders') || 
    path.startsWith('/reports') || 
    path.startsWith('/digest') || 
    path.startsWith('/backups')
  ) {
    return;
  }

  // Network-First strategy for HTML / page navigation requests
  if (event.request.mode === 'navigate' || event.request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then(cached => cached || caches.match('/index.html'));
        })
    );
    return;
  }

  // Network-First strategy for static assets so live updates are served immediately
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && event.request.method === 'GET') {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});
