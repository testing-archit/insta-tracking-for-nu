// Keeps the app opening without a connection. Data has its own offline copy in the app.
const CACHE = `avni-${'BUILD'}`, FILES = ['FILES']; // both filled in by server/pages.ts
const save = async () => {
  const cache = await caches.open(CACHE), old = await caches.match('/');
  await Promise.all(FILES.map(async (f) => { const res = (await caches.match(f)) || (await fetch(f)); if (!res.ok) throw new Error(f); await cache.put(f, res); }));
  const page = await fetch('/', { cache: 'no-cache' }); if (page.ok) await cache.put('/', page); else if (old) await cache.put('/', old);
};
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(save()); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || (url.origin !== location.origin && !FILES.includes(e.request.url)) || /^\/(api|m)\//.test(url.pathname)) return;
  const keep = async (key, res) => {
    if (res.ok) await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  };
  if (e.request.mode === 'navigate') {
    if (/^\/(kit|links)$/.test(url.pathname)) return; // public pages are never kept
    e.respondWith(fetch(e.request).then((r) => keep('/', r)).catch(() => caches.match('/')));
  } else {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => keep(e.request, r))));
  }
});
self.addEventListener('push', (e) => { const d = e.data ? e.data.json() : {}; if (typeof d.badge === 'number' && self.navigator.setAppBadge) e.waitUntil((d.badge ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge()).catch(() => {})); e.waitUntil(self.registration.showNotification(d.title || 'Avni’s Studio', { body: d.body || '', icon: '/api/icon/192.png', data: { url: d.url || '/' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const url = new URL(e.notification.data.url, location.origin).href; e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => (ws[0] ? ws[0].navigate(url).then((w) => (w || ws[0]).focus()) : clients.openWindow(url)))); });
