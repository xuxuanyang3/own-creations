const Q = '';
const C = 'shape12-c48622c6';
const CORE = './index.html' + Q;
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-180.png']
  .map(u => u + Q);
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C)
    .then(c => Promise.all(ASSETS.map(u => c.add(u).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const cp = res.clone();
        caches.open(C).then(c => c.put(CORE, cp));
        return res;
      }).catch(() => caches.match(CORE).then(r => r || caches.match(req)))
    );
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    const cp = res.clone();
    caches.open(C).then(c => c.put(req, cp));
    return res;
  })));
});
