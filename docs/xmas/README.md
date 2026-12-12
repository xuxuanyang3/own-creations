# 冬夜圣诞树 · Christmas Tree in Snowfall

一棵站在雪夜里的圣诞树：树顶金星呼吸式闪烁，树上挂着 9 个可以换成自己照片的装饰；点击装饰打开照片卡，卡里的标题和照片都能改，数据只存在本机。另有一份不依赖 WebGL 的静态兜底版。

- 在线：<https://xuxuanyang3.github.io/own-creations/xmas/>
- 3D 版：`index.html`　静态版：`static.html`
- 三个页面共用同一份存储：在任一版换过的照片，另一个版本里是同一张。

> 本文件以**代码实现**为唯一事实源。早期设计稿与实现的出入统一收在[附录 A](#附录-a设计稿与实现的偏移)，不再混在正文里。

---

## 快速开始

```bash
cd "E:/deepseek workspace/2"
python -m http.server 8000 --directory docs
# 打开 http://127.0.0.1:8000/xmas/
```

必须走 `http://`。`file://` 下 Chrome 会禁用 IndexedDB，页面会降级成内存存储，刷新即丢；Service Worker 也不会注册。

目录结构（GitHub Pages 直接发布 `docs/`）：

```
docs/
├─ index.html  manifest.json  sw.js  icon-*.png     ← 「12 周塑形」，另一款应用
├─ abyss/                                            ← 「深渊拾荒」，另一款应用
└─ xmas/                                             ← 本应用
   ├─ index.html  static.html     3D 版 / 静态版
   ├─ manifest.json  sw.js        本应用 PWA + 独占缓存
   ├─ css/  js/  assets/  preview/
   ├─ test/                        开发期验收脚本，不参与运行
   └─ README.md
```

---

## 一、场景（实现值）

| 维度 | 实现 |
| --- | --- |
| 树体 | 高度 3.45、底半径 1.15，半径按 `1.15 × (1 - h/H)^0.9` **连续收锥**（不是分层锥台） |
| 相机 | 透视 FOV **38°**，初始 `(0, 2.15, 9.0)`，看向 `(0, ~1.5, 0)` |
| 缩放 | 距离 **4.6 ~ 13.5**，缓动趋近 |
| 俯仰 | φ ∈ **0.7 ~ 1.76 rad**（约 40° ~ 101°），松手后回弹限幅 |
| 空闲 | 正弦漂移 ±0.0125 rad，不是匀速环绕 |
| 环境 | 1100 颗星、46 个散景光斑、三层雪花、远景松树剪影、指数雾 |
| 材质 | 金色挂饰 `0xd8a862` / metalness .72 / roughness .38 / envMapIntensity 1.25 |
| 渲染 | Three.js **r159**（`js/vendor/three.min.js`，UMD 构建），ACESFilmic 色调映射，SRGB 输出 |

### 交互

| 操作 | 实际行为 |
| --- | --- |
| 拖拽 | 环绕旋转，松手有阻尼惯性 |
| 滚轮 / 双指 | 缩放 |
| 单击装饰（1~8） | 悬停高亮 → 直接打开对应照片卡（**没有镜头飞近**） |
| 单击树顶金星 | 打开**问候卡**（不是照片卡） |
| 照片卡 | 标题可直接编辑；「更换照片」换图；「恢复默认」还原内置插画；第 9 张额外有「读一句树梢的祝福 →」跳到问候卡 |
| 问候卡 | 「看树梢那颗星的照片 →」跳回第 9 张照片卡（双向闭环） |
| 键盘 | `Esc` 关闭；`←` `→` 切照片；`M` 音乐；`G` 问候卡；`H` 帮助 |

---

## 二、音频

默认是 Web Audio 实时合成，不加载任何音频文件。

| 项 | 实现 |
| --- | --- |
| 速度 | **68 BPM**，4/4 |
| 和声 | **4 小节**循环：Dmaj7 → Bm7 → Gmaj7 → A7sus4 |
| 配器 | 失谐 pad 铺底（低通 ~420Hz）+ FM 电钢和声 + 音乐盒动机（稀疏单音）+ 带通噪声空气层 |
| 装饰音效 | 按装饰**类型**分配固定基频（3 组），不是每个装饰音高不同 |
| 切图音效 | 1800Hz 短正弦 tick（不是纸张白噪） |

换成自己的曲子：把 `bgm.mp3` 放进 `assets/music/`，刷新即可。页面探测到该文件会循环播放，合成器自动静音，零代码改动。当前 `XMAS.Audio.sourceLabel` 显示实际来源。

---

## 三、照片与数据

### 照片

- 9 个槽位 `p1`~`p9`，内置插画由程序绘制（不是灰块占位）。
- 导入图片统一裁切为 4:5、输出 **800×1000 JPEG（质量 0.86）** 后落库。

### 存储（`js/data/store.js`）

三级降级：**IndexedDB `xmas-tree-v1` → localStorage（前缀 `xmas.v1.`）→ 内存**。当前级别显示在帮助面板里。

| 键 | 内容 | 说明 |
| --- | --- | --- |
| `photo:pN` | `{dataUrl, caption, updatedAt}` | 照片本体；`caption` 字段仅为旧版兼容 |
| `caption.pN` | 字符串 | **标题的权威来源**，改标题只写这个键（不重写 base64） |
| `greeting` | `{title, body, sig}` | 问候卡 |
| `prefs` | `{music, sfx}` | 音效开关 |

初始化和「清空本机数据」都会同步维护 `caption.*`，不会留下读不到的孤儿键；老数据只有 `photo:pN.caption` 时会在首次读取时自动补种。

### 三个入口的语义

- **导出备份**：`{app, version:1, photos, greeting, prefs}` 的 JSON。
- **导入备份**：先整包校验版本、图片来源与体积，再写入，避免写一半留下半份数据。
- **批量导入**：先填空白位，剩余按 01→09 顺序**覆盖**已有照片，并在提示里写明「填入 N 张，覆盖 M 张」；超过 9 张的部分会提示未使用。

---

## 四、离线与缓存

三层各管各的，互不越界：

| 层 | 文件 | 作用域 | 策略 |
| --- | --- | --- | --- |
| 根应用 | `docs/sw.js` | `/own-creations/` | **白名单**：只缓存自身 7 个外壳文件。`/xmas/`、`/abyss/` 与未知路径一律放行，交给各自的 SW |
| 本应用 | `docs/xmas/sw.js` | `/own-creations/xmas/` | 网络优先（`no-store`），成功即回写；离线逐级回退缓存，导航回退本应用外壳 |
| 页面 | `index.html` / `static.html` | — | `serviceWorker.register('./sw.js')`，`file://` 下跳过 |

所有 js/css 引用带 `?v=YYYYMMDD` 版本串。改前端后除了改文件，**必须同时把这个版本号加一**，否则老用户可能拿到旧脚本。

### 启动兜底

`js/boot-guard.js` 在两个页面最前面同步加载，两级阈值：

- **8 秒**：`window.XMAS.Slides` 不存在 → 脚本没装起来（缺文件、JS 被禁、被旧缓存拦住）。
- **20 秒**：`__xmasReady` / `XMAS.staticReady` 仍为假 → 画面没渲染出来（WebGL 不可用或初始化中断）。

软件渲染 / 低端设备首帧可能要 8~10 秒，所以分两级，避免误报。出错时页面底部会贴出可直接复制的诊断文本。

---

## 五、两个版本

### 3D 版 `index.html`

渲染器三档降级（`js/core/app.js`），任一档拿到可用上下文即继续：

| 档 | 配置 | 初始画质 |
| --- | --- | --- |
| 0 | `antialias: true` + high-performance，开阴影 | 高（像素比 ≤2） |
| 1 | `antialias: false` + default，关阴影，`body.is-degraded` | 中（1.25） |
| 2 | `antialias: false` + low-power | 低（1.0） |

画质自适应：每 6 秒取最近 180 帧的**中位帧时间**判断——>28ms 降一档，<19ms 且距上次调整超过 15 秒升一档。超过 0.25s 的异常帧（切标签页回来、系统睡眠）直接丢弃，不会一次长帧就把画质永久压到最低。

`body.is-degraded` 与 `body.is-ready` 只是**诊断标记**（E2E 用），没有对应视觉样式。

### 静态版 `static.html`

- 背景是 7 张预设机位图 `preview/*.webp`（1280×800，WebP q82，共约 0.3MB，原 PNG 为 5.4MB）。
- 7 个视角 × 9 个热区，坐标由同帧投影标定，存在 `js/static.js` 的 `HOTSPOTS`；底栏、`←` `→`、左右滑动都能切换视角。
- 复用同一套 `store / slides / overlay / hud / audio`，因此与 3D 版共享数据。
- `preview/` 缺失时退回深色渐变背景，功能不受影响。

### 3D 打不开的排查顺序

1. 换 Edge / Chrome 最新版（Safari 16+）。
2. 用 `http://` 打开，不要 `file://`。
3. 开启硬件加速（`edge://settings/system` / `chrome://settings/system`）后重启浏览器。
4. 更新显卡驱动，尤其是 Intel 集显老驱动。
5. 看 `edge://gpu` 的 WebGL / WebGL2 是否 "Hardware accelerated"。
6. 远程桌面 / 虚拟机里 GPU 常被剥离，换本地登录。
7. 以上无解就直接开 `static.html`，功能一致，只少了自由旋转和动态雪。

---

## 六、开发

```bash
node test/datalayer.test.js        # 数据层回归，纯 Node，无浏览器
python test/selfcheck.py           # 交付前自检（3D 交互 + 静态热区 + 移动端）
python test/regen_preview.py       # 重渲染 7 张机位图 → preview/*.webp
```

脚本清单、依赖与各自用途见 [`test/README.md`](test/README.md)。它们**会被 GitHub Pages 一起发布**（目录在 `docs/` 下），因此不要往 `test/` 放任何密钥或私人数据。

---

## 附录 A：设计稿与实现的偏移

早期 README 按设计稿写的这些条目与代码不符，已按实现改写。保留对照，避免以后又按设计稿去"修 bug"：

| 设计稿 | 实现 | 备注 |
| --- | --- | --- |
| FOV 42°、树高 5.2 | FOV 38°、树高 3.45 | 实测比例更耐看 |
| 6 层黄金分割锥台，半径比 0.78 | Lathe 连续收锥 `(1-h/H)^0.9` | 分层锥台接缝明显，改连续 |
| 缩放 6~16、垂直 -8°~62° | 4.6~13.5、40°~101° | 贴近树冠的小视角需要更近的机位 |
| 空闲 0.12°/s 匀速环绕 | 正弦漂移 ±0.0125 rad | 匀速环绕会显得机械 |
| 60 BPM、Dm9→B♭maj7→Fadd9→Cadd9 8 小节 | 68 BPM、Dmaj7→Bm7→Gmaj7→A7sus4 4 小节 | 八小节在高频循环里显得冗长 |
| 每个装饰音高不同（D 大调五声音阶） | 按装饰类型 3 组固定基频 | 9 个音阶音反而容易撞在不协和音程上 |
| 悬停 tick、切图纸张白噪 | 无悬停 tick，切图 1800Hz 正弦 | 悬停 tick 在桌面端太吵 |
| 点击装饰镜头飞近 1.2s 再开卡 | 直接开卡 | 飞近期间用户会重复点击 |
| 照片压到 1600px / JPEG 0.82 | 800×1000 / 0.86 | 4:5 竖构图 + 本地存储配额 |
| 点金星开第 9 张照片卡 | 点金星开问候卡；第 9 张由问候卡内的入口进入 | 星星=许愿是主语义，照片入口做成双向 |
| 双击 `index.html` 即可用 | 持久化必须 `http://` | `file://` 下 IndexedDB 被禁用 |
| IndexedDB 库名 `xmas-tree` | `xmas-tree-v1` | 带版本后缀，便于日后迁移 |

## 附录 B：本轮改动（2026-12-12）

`git log --oneline` 可查全量。按批次：

1. **目录对齐 + 版本基线**：工作文件纳入 `docs/xmas/`，文本统一 LF，建立 `.gitattributes` / `.gitignore`。
2. **数据层**：标题改 `caption.*` 独立键为权威源并自动迁移旧数据；批量导入改为「填空位 + 按序覆盖」并回报实际结果；localStorage 容量基线计入 value 长度。
3. **缓存与兜底**：根 SW 白名单化并换缓存版本；子应用注册自己的 SW 并升到 `xmas-v4`；离线回退不再拿 HTML 顶替 JS；资源加版本串；新增共享启动看门狗。
4. **静态版与资源**：静态版文案改为视角语义；问候卡补第 9 张照片的入口；预览图 PNG → WebP（-95%）。
5. **清理**：删除 0 调用的死代码；画质可回温并抗异常帧；补 `manifest.json`、图标与帮助面板的焦点陷阱。
