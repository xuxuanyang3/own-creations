# test/ — 验收工具

开发期脚本，不参与线上运行。除 `datalayer.test.js` 外都需要本机 Edge（Chromium 内核），通过 CDP 驱动无头浏览器。

## 直接可跑的

| 命令 | 作用 | 依赖 |
| --- | --- | --- |
| `node test/datalayer.test.js` | 数据层回归：标题持久化与迁移、批量导入的「填空位 + 覆盖」语义、localStorage 容量基线 | 仅 Node |
| `python test/selfcheck.py` | 交付前自检：3D 旋转/缩放/点击、星星开问候卡、移动端无横向溢出 | Edge |

## 公共件

- `cdp.py` — CDP 驱动的全部实现。`ROOT` / `BASE` 由文件位置推导，**不含绝对路径**；浏览器路径可用环境变量覆盖：`EDGE_BIN="..." python test/selfcheck.py`。
- `pngstats.py` — PNG 分区亮度统计，用来判断是否黑屏/纯色。

## 注意

- 脚本会启动无头 Edge，占用 10500+ 段端口，跑完自动退出。
- `test/out/` 是浏览器 profile 与截图目录，已 gitignore。
- 这些文件会随 `docs/` 一起被 GitHub Pages 发布（线上可直接访问到脚本源码）。**不要在这里放密钥、私人数据或未公开内容。**
- PWA 图标由 `07-star.webp`（树顶金星近景）裁正方形生成，原图已随静态版一起移除；需要重做图标时，重新截一张金星近景按 4 个尺寸导出即可（180/192/512/maskable-512）。
