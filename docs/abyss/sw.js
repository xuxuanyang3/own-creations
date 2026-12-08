/* 深渊拾荒 · 离线缓存
 *
 * 单个 HTML 文件无法内联 Service Worker（浏览器要求 SW 必须来自同源 http(s) 地址），
 * 所以把本文件与游戏 HTML 放在同一目录、一起托管即可。
 *
 * 缓存策略：
 *   - 页面（HTML）：网络优先，保证「检查更新 → 立即更新」能真正拿到新版本；断网时回退缓存
 *   - 其它同源资源：缓存优先
 * 直接双击打开 HTML（file://）时不会用到本文件，游戏本身已无任何外部依赖。
 */
const CACHE = 'abyss-loot-v3';

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll([
      './', './index.html', './manifest.json',
      './icon-192.png', './icon-512.png', './icon-mask-512.png',
      // 角色立绘是独立文件，必须一起预缓存，否则离线时立绘会裂图
      './char-1.png', './char-2.png', './char-3.png'
    ])).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      // 只清理本应用自己的旧缓存（abyss- 前缀）。
      // CacheStorage 按 origin 共享，同源下还有其他应用，不能删别人的缓存。
      Promise.all(keys.filter(k => k.startsWith('abyss-') && k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;   // 不拦截跨域请求

  const isDoc = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').indexOf('text/html') >= 0;

  if (isDoc) {
    // 网络优先：拿到新版本就顺手更新缓存，断网回退到缓存
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() =>
        caches.match(req)
          .then(hit => hit || caches.match('./'))
          .then(hit => hit || caches.match('./index.html'))
      )
    );
  } else {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }))
    );
  }
});
