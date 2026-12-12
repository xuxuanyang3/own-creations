/* 圣诞树互动相册的独占 Service Worker。
   作用域只有 /own-creations/xmas/，绝不读写同源其他应用（12 周塑形、深渊拾荒）的缓存。
   策略：网络优先（no-store），成功即回写；离线时逐级回退到本应用自己的缓存。 */
const CACHE = 'xmas-v4';
const BASE = new URL('./', self.location);
const BASE_PATH = BASE.pathname;                    /* /own-creations/xmas/ */
/* 只预缓存外壳页；其余资源首访在线时会被自动写入缓存 */
const SHELL = ['./', './index.html', './static.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.indexOf('xmas-') === 0 && k !== CACHE).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  /* 严格按 scope 判断，而不是「路径里含 /xmas/」 */
  if (url.pathname.indexOf(BASE_PATH) !== 0) return;

  e.respondWith(
    (async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok && res.type === 'basic') {
          const c = await caches.open(CACHE);
          c.put(req, res.clone()).catch(() => {});
        }
        return res;
      } catch (err) {
        const hit = await caches.match(req, { cacheName: CACHE });
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const name = url.pathname === BASE_PATH + 'static.html' ? './static.html' : './index.html';
          const shell = await caches.match(name, { cacheName: CACHE });
          if (shell) return shell;
        }
        throw err;
      }
    })()
  );
});
