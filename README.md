# own-creations

个人自建应用合集，通过 GitHub Pages 发布。

## 线上地址

| 应用 | 地址 |
| --- | --- |
| 12 周塑形 · 训练与饮食 | https://xuxuanyang3.github.io/own-creations/ |
| 深渊拾荒 · 放置刷宝 | https://xuxuanyang3.github.io/own-creations/abyss/ |
| 圣诞树 · 3D 互动相册 | https://xuxuanyang3.github.io/own-creations/xmas/ |

## 部署

- 分支：`main`
- 目录：`/docs`
- 推送后约 1–2 分钟生效

**发布目录只有 `docs/`。** 仓库根目录不放任何应用文件，因此不会被发布。

## 目录结构

```
docs/
├── index.html          12 周塑形
├── manifest.json
├── sw.js
├── icon-180.png
├── icon-192.png
├── icon-512.png
├── icon-mask-512.png
├── robots.txt
├── abyss/              深渊拾荒
│   ├── index.html
│   └── sw.js
└── xmas/               圣诞树
    ├── index.html       3D 主程序（需 WebGL）
    ├── static.html      静态兜底版（不依赖 WebGL）
    ├── sw.js            本应用专属离线缓存
    ├── css/
    ├── js/
    ├── preview/         静态版使用的七张画面
    └── assets/
```

## 各文件职责

### 12 周塑形（`docs/` 根）

| 文件 | 职责 | 什么时候改 |
| --- | --- | --- |
| `index.html` | 主程序。界面、逻辑、样式、训练数据全部内联，单文件可双击运行 | 改功能、改文案、改训练计划 |
| `manifest.json` | PWA 配置：应用名、主题色、图标、启动地址、安装范围 | 改应用名、换图标、改启动路径 |
| `sw.js` | 离线可用。导航请求网络优先，3 秒超时才回退缓存；其余同源资源缓存优先 | 改缓存策略、增删预缓存文件 |
| `icon-180.png` | iOS 主屏幕图标 | 换图标 |
| `icon-192.png` | Android / PWA 图标 | 换图标 |
| `icon-512.png` | 大尺寸图标 | 换图标 |
| `icon-mask-512.png` | Android 自适应图标 | 换图标 |
| `robots.txt` | 禁止搜索引擎抓取 | 想允许抓取时 |

> `robots.txt` 只在站点根生效，所以必须放在 `docs/` 根，放进子目录等于失效。

### 深渊拾荒（`docs/abyss/`）

| 文件 | 职责 | 什么时候改 |
| --- | --- | --- |
| `index.html` | 主程序。界面、逻辑、样式、数值表全部内联，单文件可双击运行 | 改功能、改数值、发版 |
| `manifest.json` | PWA 配置：应用名、standalone、竖屏、3 个图标、启动地址 | 改应用名、换图标、改启动路径 |
| `sw.js` | 离线可用。页面网络优先（保证「检查更新」能真正拿到新版本），其余同源资源缓存优先 | 改缓存策略、增删预缓存文件 |
| `icon-192.png` | Android / PWA 图标 | 换图标 |
| `icon-512.png` | 大尺寸图标 | 换图标 |
| `icon-mask-512.png` | Android 自适应图标 | 换图标 |
| `char-1.png` | 角色立绘：燧（法师） | 换立绘 |
| `char-2.png` | 角色立绘：磔（坦克） | 换立绘 |
| `char-3.png` | 角色立绘：澪（牧师） | 换立绘 |

> 前 6 个文件必须**同时存在**才能装成手机 App：`<head>` 里静态引用了 `manifest.json` 和 `icon-192.png`，
> 缺任何一个都会导致「添加到主屏幕」拿不到图标。
>
> 3 张立绘是透明背景 PNG（约 90–140 KB）。它们**不影响安装**——缺了会自动降级成 emoji
> （`index.html` 里给每个 `<img>` 加了 `data-fb`，加载失败时换成对应图标），
> 但只拷走 HTML 单文件时立绘会变成 emoji，所以发版要连这 3 张一起传。

### 圣诞树（`docs/xmas/`）

| 文件 | 职责 | 什么时候改 |
| --- | --- | --- |
| `index.html` | 3D 主程序：WebGL 场景、树顶呼吸星光、9 个可点击装饰、照片卡、许愿卡、镜头旋转缩放 | 改场景、装饰、交互 |
| `static.html` | 静态兜底版：七张预渲染画面加热区，不依赖 WebGL，弱设备可用 | 换画面、调热区位置 |
| `sw.js` | 本应用专属离线缓存，缓存名 `xmas-v1`，激活时只清理 `xmas-` 前缀 | 改缓存策略、发版 |
| `preview/*.png` | 静态版使用的七张 960×1280 画面（英雄/正面/背面/俯视/仰视/近景/树顶） | 场景有变化后重新渲染替换 |
| `js/` | 场景、装饰、相机、音频、存储、UI 源码（经典脚本，无构建步骤，可直接双击运行） | 改功能 |
| `assets/music/bgm.mp3` | 可选：放进来即替换程序生成的背景乐 | 换音乐 |

> 存储全部带 `xmas` 前缀：IndexedDB `xmas-tree-v1`，localStorage `xmas.v1.*`，CacheStorage `xmas-v1`。
> `index.html` 与 `static.html` 共用同一份照片数据，任一页面换的照片在另一页也能看到。

## 约定

1. **所有路径用相对写法**（`./sw.js`、`manifest.json`、`icon-192.png`）。这样整组移动目录后不需要改任何代码。

2. **12 周塑形的本地数据**存在 `localStorage`，键名 `shape12.v1`。localStorage 按 origin（协议 + 域名）作用域，与路径无关，因此调整目录结构不会丢用户数据。

3. **深渊拾荒的版本号**是 `docs/abyss/index.html` 里的 `APP_VERSION` 常量。发版时递增，线上用户点「检查更新」才会收到新版本。

4. **深渊拾荒的更新源**指向 `https://xuxuanyang3.github.io/own-creations/abyss/`，检查更新时读取该目录下的 `index.html` 并解析版本号。
   GitHub Pages 实测带 `Access-Control-Allow-Origin: *`，所以**以本地文件打开时也能跨域检查**；托管访问时则是同源请求。
   **移动目录后必须同步改这个地址**，否则检查会 404。
   > 该站点的 `Cache-Control: max-age=600`，CDN 最多缓存 10 分钟。新版本推送后「检查更新」可能需要等几分钟才识别到。

5. **数值与逻辑分离**：深渊拾荒的所有可调数值集中在 `index.html` 顶部的数据表（`CFG` / `layerBase` / `MON_TYPE` / `QUALITY` / `SLOTS` / `AFFIX_POOL` / `ENHANCE_RATE` / `Q_WEIGHT` / `EVENTS` / `TASKS` / `REC_POWER`）。调数值只改数据表，不动逻辑代码。

---

## 跨应用隔离（多个应用共用一个站点时的硬性规则）

所有应用都在同一个 origin（`https://xuxuanyang3.github.io`）下，因此 **localStorage 与 CacheStorage 是全体共享的**，与路径无关。文件互不影响，但存储层必须按下面的规则隔离，否则会互相破坏。

### 规则

6. **localStorage 键名必须带应用代号前缀**，格式 `<代号>_<用途>_<版本>`。
   现有：`shape12.v1`（12 周塑形）、`abyss_loot_save_v1`（深渊拾荒）。
   禁止使用 `save`、`data`、`state` 这类无前缀的名字——同源下会直接撞车。

7. **缓存名必须带应用代号前缀，且 Service Worker 只能删自己前缀的缓存。**
   现有：`shape12-0e6f4057`、`abyss-loot-v3`。
   激活时的正确写法：
   ```js
   caches.keys().then(keys =>
     Promise.all(keys.filter(k => k.startsWith('abyss-') && k !== CACHE).map(k => caches.delete(k)))
   )
   ```
   **错误写法**（会删掉同源下所有其他应用的离线缓存）：
   ```js
   keys.filter(k => k !== CACHE).map(k => caches.delete(k))   // ← 禁止
   ```
   > 历史上两个应用的 SW 都写成了错误形式，导致一方更新版本时把另一方踢出离线模式。已于 2026-12-06 修复。

8. **任何应用都禁止调用 `localStorage.clear()`，也禁止无条件删除全部缓存。**
   这会清掉同源下其他应用的存档与离线数据。

9. **`docs/` 根目录只放全站级文件**（当前只有 `robots.txt` 和 12 周塑形）。
   `robots.txt` 对**所有**应用生效，改它等于改全站爬取策略。单个应用的文件一律进 `docs/<代号>/`。

10. **新应用的标准位置**：
    - 仓库：`docs/<代号>/`
    - 本地工作区：每个应用一个独立子目录，源文件与仓库副本分离
    - 缓存名与 localStorage 键名统一用同一个 `<代号>` 前缀

### 影响范围速查

| 操作 | 影响范围 |
| --- | --- |
| 改某个应用的 `index.html` / 图标 / `manifest.json` | 只影响该应用 |
| 改某个应用的 `sw.js` | 该应用；若缓存清理没按前缀过滤，会连带破坏其他应用的离线缓存 |
| 改 `docs/robots.txt` | **全站**（所有应用） |
| 一次 `git push` | **全站重新部署**（内容不变，用户无感，约 1–2 分钟） |
| 删/移动 `docs/<代号>/` | 该应用地址 404，不影响其他应用 |
| **改 GitHub Pages 部署源**（`/docs` ↔ `/`） | **全站 404**——唯一能一次性搞垮所有应用的操作 |
| **给 `docs/` 改名** | **全站 404** |

### Service Worker 作用域

- `docs/sw.js` → 作用域 `/own-creations/`（包含 `abyss/` 子路径）
- `docs/abyss/sw.js` → 作用域 `/own-creations/abyss/`

两个作用域有重叠，但浏览器按**最长匹配前缀**选择，所以 `abyss/` 下的页面由 abyss 的 SW 控制，不会被 12 周塑形的 SW 拦截。新增应用时同理：把 SW 放在自己的子目录里即可。
