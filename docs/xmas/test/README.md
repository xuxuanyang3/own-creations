# test/ — 验收与重建工具

开发期脚本，不参与线上运行。除 `datalayer.test.js` 外都需要本机 Edge（Chromium 内核），通过 CDP 驱动无头浏览器。

## 直接可跑的

| 命令 | 作用 | 依赖 |
| --- | --- | --- |
| `node test/datalayer.test.js` | 数据层回归：标题持久化与迁移、批量导入的「填空位 + 覆盖」语义、localStorage 容量基线 | 仅 Node |
| `python test/selfcheck.py` | 交付前自检：3D 旋转/缩放/点击、静态页 7 视角热区、移动端布局 | Edge |
| `python test/check_p0.py` | P0 行为回归：单击只响一次、星星开问候卡、清空数据不抛错、`?open=abc` 不锁死交互 | Edge |
| `python test/check_static2.py` | 静态版热区与交互回归：9 个热区可见、切视角后位置变化 | Edge |
| `python test/regen_preview.py` | 重渲染 7 张机位图 → `preview/*.webp`，并更新 `hotspots_render.json` | Edge + Pillow |
| `python test/hotspots.py` | 重新投影 7×9 热区坐标 | Edge |
| `python test/annotate.py` | 给预览图叠加热区标注（纯调试） | Pillow |

## 公共件

- `cdp.py` — CDP 驱动的全部实现。`ROOT` / `BASE` 由文件位置推导，**不含绝对路径**；浏览器路径可用环境变量覆盖：`EDGE_BIN="..." python test/selfcheck.py`。
- `shots.py` — 从 WebGL 帧缓冲读像素、写 PNG（`regen_preview.py` 再转 WebP）。
- `pngstats.py` — PNG 分区亮度统计，用来判断是否黑屏/纯色。
- `hotspots.json` / `hotspots_render.json` — 7 视角 × 9 热区坐标表，与 `js/static.js` 里的 `HOTSPOTS` 应保持一致。

## 注意

- 脚本会启动无头 Edge，占用 10500+ / 13200+ 段端口，跑完自动退出。
- `test/out/` 是浏览器 profile 与截图目录，已 gitignore。
- 这些文件会随 `docs/` 一起被 GitHub Pages 发布（线上可直接访问到脚本源码）。**不要在这里放密钥、私人数据或未公开内容。**
- 热区坐标依赖相机参数。改了 `js/core/camera-rig.js` 或 `js/scene/tree.js` 的比例，必须重跑 `regen_preview.py` 并同步 `HOTSPOTS`，否则静态版点击位置会偏。
