# own-creations

个人自建应用合集，通过 GitHub Pages 发布。

## 线上地址

| 应用 | 地址 |
| --- | --- |
| 12 周塑形 · 训练与饮食 | https://xuxuanyang3.github.io/own-creations/ |
| 深渊拾荒 · 放置刷宝 | https://xuxuanyang3.github.io/own-creations/abyss/ |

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
└── abyss/              深渊拾荒
    ├── index.html
    └── sw.js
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
| `index.html` | 主程序。界面、逻辑、样式、数值表全部内联，图标用 canvas 运行时生成，单文件可双击运行 | 改功能、改数值、发版 |
| `sw.js` | 离线可用。页面网络优先（保证「检查更新」能真正拿到新版本），其余同源资源缓存优先 | 改缓存策略 |

## 约定

1. **所有路径用相对写法**（`./sw.js`、`manifest.json`、`icon-192.png`）。这样整组移动目录后不需要改任何代码。

2. **12 周塑形的本地数据**存在 `localStorage`，键名 `shape12.v1`。localStorage 按 origin（协议 + 域名）作用域，与路径无关，因此调整目录结构不会丢用户数据。

3. **深渊拾荒的版本号**是 `docs/abyss/index.html` 里的 `APP_VERSION` 常量。发版时递增，线上用户点「检查更新」才会收到新版本。

4. **深渊拾荒的更新源**指向 `https://raw.githubusercontent.com/xuxuanyang3/own-creations/main/docs/abyss/`，检查更新时读取该目录下的 `index.html` 并解析版本号。**移动目录后必须同步改这个地址**，否则检查会 404。

5. **数值与逻辑分离**：深渊拾荒的所有可调数值集中在 `index.html` 顶部的数据表（`CFG` / `layerBase` / `MON_TYPE` / `QUALITY` / `SLOTS` / `AFFIX_POOL` / `ENHANCE_RATE` / `Q_WEIGHT` / `EVENTS` / `TASKS` / `REC_POWER`）。调数值只改数据表，不动逻辑代码。
