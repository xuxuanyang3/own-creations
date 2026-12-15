/* 圣诞树互动相册的独占 Service Worker。
   作用域只有 /own-creations/xmas/，绝不读写同源其他应用（12 周塑形、深渊拾荒）的缓存。
   策略：网络优先（no-store），成功即回写；离线时逐级回退到本应用自己的缓存。

   v6 变更：移除静态兜底版（static.html / css/static.css / js/static.js / preview 截图）
   与对应预缓存；新增 xmas 独立 PWA 图标（icon-180/192/512/mask-512.png）。
   v5 变更：首访即完整预缓存。
   旧版只预缓存 3 个外壳页，其余靠「运行时回写」。但首访时 SW 还没接管页面，
   js/css/webp 的请求不经过 fetch 事件，一条也写不进缓存——装完 SW 立刻断网，
   HTML 有、脚本没有，3D 版直接卡在入场层（看门狗报错）。现在改成安装时全量预缓存。

   缓存键统一去 query：页面引用的是 style.css?v=20261214，预缓存清单不带 query，
   若按完整 URL 匹配会永远 miss。canon() 把 search 清空，任意 ?v= 都命中同一条目。
 */
const CACHE = 'xmas-view-v4';
const BASE = new URL('./', self.location);
const BASE_PATH = BASE.pathname;                    /* /own-creations/xmas/ */

/* 预缓存清单（不带 ?v=，由 canon() 统一去 query）。新增资源必须同步加到这里。 */
const PRECACHE = [
  './', './index.html', './fallback.html', './manifest.json',
  './icon-180.png', './icon-192.png', './icon-512.png', './icon-mask-512.png',
  './css/style.css',
  './js/vendor/three.min.js',
  './js/util/math.js',
  './js/data/photos.js', './js/data/view-data.js', './js/data/slides.js', './js/data/store.js',
  './js/scene/tree.js', './js/scene/ornaments.js', './js/scene/environment.js',
  './js/core/camera-rig.js', './js/core/app.js',
  './js/ui/hud.js', './js/ui/overlay.js',
  './js/audio/engine.js',
  './js/main.js', './js/boot-guard.js'
  ,'./assets/photos/01.png', './assets/photos/02.png', './assets/photos/03.png', './assets/photos/04.png', './assets/photos/05.png'
];

/* 统一缓存键：剥掉 ?v= 之类的查询串 */
function canon(u) {
  const x = new URL(u, BASE);
  x.search = '';
  return x.href;
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      /* 逐个 add + catch：缺一个不影响其余，addAll 会因单点 404 整批失败 */
      .then((c) => Promise.all(PRECACHE.map((u) =>
        c.add(new Request(canon(u), { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.indexOf('xmas-view-') === 0 && k !== CACHE).map((k) => caches.delete(k))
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

  const key = canon(req.url);

  e.respondWith(
    (async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok && res.type === 'basic') {
          const c = await caches.open(CACHE);
          c.put(key, res.clone()).catch(() => {});
        }
        return res;
      } catch (err) {
        const hit = await caches.match(key, { cacheName: CACHE });
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const shell = await caches.match(canon('./index.html'), { cacheName: CACHE });
          if (shell) return shell;
        }
        throw err;
      }
    })()
  );
});
