// Keeps the app opening without a connection. Data has its own offline copy in the app.
const CACHE = 'avni-11';
// Save the whole app on the first visit: the page, then every file its code and styles mention.
const save = async () => {
  const cache = await caches.open(CACHE), done = new Set(), found = (text) => text.match(/assets\/[\w-]+\.(?:js|css|woff2)/g) ?? [];
  const page = await fetch('/', { cache: 'no-cache' });
  if (!page.ok) return;
  await cache.put('/', page.clone());
  let next = found(await page.text());
  while (next.length) {
    const texts = await Promise.all(next.filter((f) => !done.has(f) && done.add(f)).map(async (f) => {
      const res = await fetch(`/${f}`);
      if (!res.ok) return '';
      await cache.put(`/${f}`, res.clone());
      return /woff2$/.test(f) ? '' : res.text();
    }));
    next = texts.flatMap(found).filter((f) => !done.has(f));
  }
};
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(save()); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /^\/(api|m)\//.test(url.pathname)) return;
  const keep = async (key, res) => {
    if (res.ok) await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  };
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => keep('/', r)).catch(() => caches.match('/')));
  } else {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => keep(e.request, r))));
  }
});
self.addEventListener('push', (e) => { const d = e.data ? e.data.json() : {}; if (typeof d.badge === 'number' && self.navigator.setAppBadge) e.waitUntil((d.badge ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge()).catch(() => {})); e.waitUntil(self.registration.showNotification(d.title || 'Avni’s Studio', { body: d.body || '', icon: '/api/icon/192.png', data: { url: d.url || '/' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const url = new URL(e.notification.data.url, location.origin).href; e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => (ws[0] ? ws[0].navigate(url).then((w) => (w || ws[0]).focus()) : clients.openWindow(url)))); });
