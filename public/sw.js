/* KKU STARTUP service worker: installable app shell, offline fallback and push notifications.
 * Private data never enters a cache: /api/* (including member photos) is always network-only.
 * The build replaces __SW_VERSION__ so each deploy gets fresh caches. */
const VERSION = '__SW_VERSION__';
const SHELL_CACHE = `kku-shell-${VERSION}`;
const STATIC_CACHE = `kku-static-${VERSION}`;
const FONT_CACHE = 'kku-fonts-v1';
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/manifest.webmanifest', '/pwa/icon-192.png', '/pwa/badge-96.png', '/brand/kku-startup-mark.webp'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, STATIC_CACHE, FONT_CACHE]);
      for (const key of await caches.keys()) if (!keep.has(key)) await caches.delete(key);
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isStaticAsset(url) {
  return (
    url.origin === self.location.origin &&
    (/^\/assets\/.+-[A-Za-z0-9_-]{8,}\.(js|css|woff2?)$/.test(url.pathname) ||
      url.pathname.startsWith('/pwa/') ||
      url.pathname.startsWith('/brand/') ||
      url.pathname === '/favicon.png')
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache the API (private, per-user) or dev-server internals.
  if (url.origin === self.location.origin && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/@') || url.pathname.startsWith('/src/') || url.pathname.startsWith('/node_modules/'))) {
    return;
  }

  // Page loads: network first (always the newest app), cached shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preload = await event.preloadResponse;
          const res = preload || (await fetch(req));
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('/', copy));
          }
          return res;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match('/')) || (await cache.match(OFFLINE_URL)) || Response.error();
        }
      })()
    );
    return;
  }

  // Content-hashed bundles and brand images: cache first.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // Google Fonts: stale-while-revalidate.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const refresh = fetch(req)
          .then((res) => {
            if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || refresh;
      })
    );
  }
});

// ── Push notifications ──
async function hasVisibleClient() {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return list.some((c) => c.visibilityState === 'visible' && c.focused);
}

async function setBadge(count) {
  try {
    if (!('setAppBadge' in self.navigator)) return;
    if (count > 0) await self.navigator.setAppBadge(count);
    else await self.navigator.clearAppBadge();
  } catch {
    /* badging is best effort */
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'KKU STARTUP', body: event.data ? event.data.text() : '' };
  }
  const high = data.priority === 'HIGH';
  const title = data.title || 'KKU STARTUP';
  const link = typeof data.link === 'string' && data.link.startsWith('/') && !data.link.startsWith('//') ? data.link : '/notifications';
  event.waitUntil(
    (async () => {
      await setBadge(typeof data.unread === 'number' ? data.unread : 0);
      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // The open app already shows its own banner (live stream); tell it, and skip the system one.
      if (await hasVisibleClient()) {
        clientsList.forEach((c) => c.postMessage({ type: 'PUSH_RECEIVED', notification: data }));
        return;
      }
      await self.registration.showNotification(title, {
        body: data.body || '',
        icon: '/pwa/icon-192.png',
        badge: '/pwa/badge-96.png',
        tag: data.id || undefined,
        renotify: Boolean(data.id),
        requireInteraction: high,
        silent: false,
        vibrate: high ? [220, 90, 220, 90, 320] : [160, 80, 160],
        timestamp: data.createdAt ? Date.parse(data.createdAt) : Date.now(),
        lang: 'th',
        dir: 'ltr',
        data: { id: data.id || null, link },
        actions: [{ action: 'open', title: 'เปิดดู' }],
      });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { id, link } = event.notification.data || {};
  const target = new URL(link || '/notifications', self.location.origin);
  if (id) target.searchParams.set('n', id);
  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        existing.postMessage({ type: 'OPEN_NOTIFICATION', url: target.pathname + target.search });
        return;
      }
      await self.clients.openWindow(target.pathname + target.search);
    })()
  );
});

// The browser rotated the subscription: the app re-registers it on its next start.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((list) => list.forEach((c) => c.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED' })))
  );
});
