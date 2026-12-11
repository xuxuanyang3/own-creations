const Q = '';
const C = 'shape12-0e6f4057';
const CORE = './index.html' + Q;
const TIMEOUT = 3000;
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-180.png', './icon-mask-512.png']
  .map(u => u + Q);

function fromCache(req) {
  return caches.match(CORE).then(r => r || caches.match(req));
}
function put(key, res) {
  if (!res || !res.ok) return;          /* 404/500 不写进缓存，否则会被永久固化 */
  const cp = res.clone();
  caches.open(C).then(c => c.put(key, cp)).catch(() => {});
}
/* 导航：优先网络，但最多等 TIMEOUT；只有缓存里确实有副本才提前回退，
   否则继续等网络，避免离线首访直接白屏。 */
function navFirst(req) {
  return new Promise(resolve => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      fromCache(req).then(r => {
        if (!r || done) return;
        done = true;
        resolve(r);
      }).catch(() => {});
    }, TIMEOUT);
    fetch(req, { cache: 'no-store' }).then(res => {
      if (done) return;
      done = true; clearTimeout(timer);
      /* 只有本应用根路径的导航才写回 CORE，避免同源其他应用（如 /xmas/）的页面覆盖首页离线副本 */
      let pathname = '/';
      try { pathname = new URL(req.url).pathname; } catch (err) {}
      if (pathname === new URL(CORE, self.location).pathname) put(CORE, res);
      resolve(res);
    }).catch(() => {
      if (done) return;
      done = true; clearTimeout(timer);
      fromCache(req).then(r => resolve(r || new Response('离线，且没有可用的缓存副本。',
        { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })));
    });
  });
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C)
    .then(c => Promise.all(ASSETS.map(u => c.add(u).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  /* 只清理本应用自己的旧缓存（shape12- 前缀）。
     CacheStorage 按 origin 共享，同源下还有其他应用（abyss/），不能删别人的缓存。 */
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shape12-') && k !== C).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(navFirst(req));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    put(req, res);
    return res;
  })));
});
