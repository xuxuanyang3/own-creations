/* 12 周塑形（根应用）的 Service Worker。
   作用域是 /own-creations/，与子应用（xmas、abyss）同级，所以必须显式划清边界：
   - 只接管并缓存本应用自己的外壳文件（白名单）
   - 子应用的请求一律放行，交给它们各自的 SW，避免跨应用缓存污染和「换了 JS 还是旧版本」 */
const Q = '';
const C = 'shape12-20261212';
const BASE = new URL('./', self.location);
const BASE_PATH = BASE.pathname;                       /* /own-creations/ */
const CORE = new URL('index.html' + Q, BASE).href;
const CORE_PATH = new URL('index.html' + Q, BASE).pathname;
const TIMEOUT = 3000;

const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-180.png', './icon-mask-512.png']
  .map(u => u + Q);

/* 白名单：只对这些 pathname 做 cache-first。列表以外的路径（含未来的新子应用）一律放行。 */
const ALLOW = new Set(ASSETS.map(u => new URL(u, BASE).pathname));

function isChildApp(pathname) {
  return pathname.startsWith(BASE_PATH + 'xmas/') || pathname.startsWith(BASE_PATH + 'abyss/');
}

function isOwnShell(pathname) {
  return ALLOW.has(pathname) && !isChildApp(pathname);
}

function isHomePage(pathname) {
  return pathname === CORE_PATH || pathname === BASE_PATH;
}

/* 离线回退：先找请求自己的副本；只有「本应用首页的导航」才回退到外壳 HTML。
   非导航请求绝不能拿 HTML 顶替，否则离线时 JS 会解析到 <!DOCTYPE 而整站挂掉。 */
function fromCache(req) {
  return caches.match(req, { cacheName: C }).then((hit) => {
    if (hit) return hit;
    if (req.mode !== 'navigate') return undefined;
    let p = '';
    try { p = new URL(req.url).pathname; } catch (err) { return undefined; }
    return isHomePage(p) ? caches.match(CORE, { cacheName: C }) : undefined;
  });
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
      /* 目录形式（/own-creations/）和 index.html 都写回同一个 CORE 键，
         否则用户访问根路径时首页离线副本永远停在安装那一版 */
      let pathname = '/';
      try { pathname = new URL(req.url).pathname; } catch (err) {}
      if (isHomePage(pathname)) put(CORE, res);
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
     CacheStorage 按 origin 共享，同源下还有其他应用（abyss/、xmas/），不能删别人的缓存。 */
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('shape12-') && k !== C).map(k => caches.delete(k))))
      /* 兜底：老版本曾把 /xmas/、/abyss/ 的资源写进本缓存，这里顺手清掉，
         让它们能立刻拿到新文件（新版已不再写入） */
      .then(() => caches.open(C))
      .then(c => c.keys().then(reqs => Promise.all(
        reqs.filter(r => {
          try { return isChildApp(new URL(r.url).pathname); } catch (err) { return false; }
        }).map(r => c.delete(r))
      )))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    /* 只有本应用首页走 navFirst；子应用页面放行，避免用本应用的外壳顶替它们 */
    if (isHomePage(url.pathname)) e.respondWith(navFirst(req));
    return;
  }

  /* 白名单之外（/xmas/、/abyss/、任何未知路径）：不拦截，交给网络与各子应用自己的 SW */
  if (!isOwnShell(url.pathname)) return;

  e.respondWith(caches.match(req, { cacheName: C }).then(hit => hit || fetch(req).then(res => {
    put(req, res);
    return res;
  })));
});
