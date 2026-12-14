/* 数据层回归测试（A1 标题权威源 / A2 批量导入覆盖语义 / A3 localStorage 容量基线）
   纯 Node 运行，无需浏览器：node test/datalayer.test.js */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

class FakeLS {
  constructor() { this.m = new Map(); }
  get length() { return this.m.size; }
  key(i) { return Array.from(this.m.keys())[i]; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}

function boot() {
  global.window = {};
  global.localStorage = new FakeLS();
  global.indexedDB = undefined;
  global.THREE = undefined;
  window.XMAS = {};
  global.XMAS = window.XMAS; // 浏览器里 XMAS 是裸全局，Node 需显式桥接
  eval(fs.readFileSync(path.join(ROOT, 'js/data/store.js'), 'utf8'));
  window.XMAS.U = { tagTexture() {} };
  window.XMAS.Photos = {
    SLOTS: Array.from({ length: 9 }, (_, i) => ({ id: 'p' + (i + 1), caption: '默认标题' + (i + 1) })),
    texture: () => null,
    canvas: () => ({ toDataURL: () => 'data:image/jpeg;base64,AAAA' }),
    fitFile: async (f) => 'data:image/jpeg;base64,' + (f.name || 'IMG')
  };
  eval(fs.readFileSync(path.join(ROOT, 'js/data/slides.js'), 'utf8'));
  return window.XMAS;
}

let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log('FAIL', name, 'got=', got, 'want=', want); }
  else console.log('ok  ', name);
};

(async () => {
  /* --- A3: lsBytes 基线计入 value（超限应被拒绝） --- */
  let X = boot();
  localStorage.setItem('xmas.v1.photo:p1', 'x'.repeat(4 * 1024 * 1024));
  await X.Store.init();
  const okWrite = await X.Store.set('big', 'y'.repeat(500 * 1024));
  eq('A3 4MB 已用 + 0.5MB 写入 → 应拒绝', okWrite, false);
  eq('A3 拒绝时未落盘', localStorage.getItem('xmas.v1.big'), null);

  /* --- A1: caption 权威源 --- */
  X = boot();
  await X.Store.init();
  await X.Slides.init(null, X.Store, null);
  eq('A1 初始标题为空', X.Slides.caption(0), '默认标题1');
  await X.Slides.setCaption(0, '改过的标题');
  eq('A1 内存立即生效', X.Slides.caption(0), '改过的标题');
  // 模拟刷新：同一 localStorage，重新 init
  const keepLS = global.localStorage;
  X = boot();
  global.localStorage = keepLS;
  await X.Store.init();
  await X.Slides.init(null, X.Store, null);
  eq('A1 刷新后标题保留（原 bug）', X.Slides.caption(0), '改过的标题');

  /* --- A1: resetPhoto 后标题不复活 --- */
  await X.Slides.resetPhoto(0);
  const keepLS2 = global.localStorage;
  X = boot();
  global.localStorage = keepLS2;
  await X.Store.init();
  await X.Slides.init(null, X.Store, null);
  eq('A1 重置后标题回到默认（不复活）', X.Slides.caption(0), '默认标题1');

  /* --- A1: clearAll 清干净 --- */
  await X.Slides.setCaption(1, '会被清掉');
  await X.Slides.clearAll();
  eq('A1 clearAll 后无 caption 残留', await X.Store.getCaption('p2'), undefined);

  /* --- A1: 旧数据迁移（只有 photo.caption） --- */
  X = boot();
  localStorage.setItem('xmas.v1.photo:p1', JSON.stringify({ dataUrl: 'data:image/jpeg;base64,OLD', caption: '旧版标题', updatedAt: 1 }));
  await X.Store.init();
  await X.Slides.init(null, X.Store, null);
  eq('A1 迁移旧 photo.caption', X.Slides.caption(0), '旧版标题');
  eq('A1 迁移后独立键已补种', await X.Store.getCaption('p1'), '旧版标题');

  /* --- A2: 3 空位 + 5 张 → 填 3 覆盖 2 --- */
  X = boot();
  await X.Store.init();
  await X.Slides.init(null, X.Store, null);
  for (let i = 3; i < 9; i++) {
    X.Slides.slots[i].dataUrl = 'data:image/jpeg;base64,SEED' + i;
  }
  const files = Array.from({ length: 5 }, (_, i) => ({ type: 'image/jpeg', name: 'F' + i }));
  const r = await X.Slides.batchImport(files);
  eq('A2 3 空位 + 5 张 → filled 3', r.filled, 3);
  eq('A2 3 空位 + 5 张 → replaced 2', r.replaced, 2);
  eq('A2 dropped 0', r.dropped, 0);
  eq('A2 slot0 是新图', X.Slides.slots[0].dataUrl, 'data:image/jpeg;base64,F0');
  eq('A2 slot2 是新图', X.Slides.slots[2].dataUrl, 'data:image/jpeg;base64,F2');
  eq('A2 slot3 是覆盖图 F3', X.Slides.slots[3].dataUrl, 'data:image/jpeg;base64,F3');
  eq('A2 slot4 是覆盖图 F4', X.Slides.slots[4].dataUrl, 'data:image/jpeg;base64,F4');
  eq('A2 slot8 仍为原图（未覆盖）', X.Slides.slots[8].dataUrl, 'data:image/jpeg;base64,SEED8');

  /* --- A2: 全满 + 3 张 → 覆盖 3 --- */
  X = boot();
  await X.Store.init();
  await X.Slides.init(null, X.Store, null);
  for (let i = 0; i < 9; i++) X.Slides.slots[i].dataUrl = 'data:image/jpeg;base64,S' + i;
  const r2 = await X.Slides.batchImport(Array.from({ length: 3 }, (_, i) => ({ type: 'image/png', name: 'G' + i })));
  eq('A2 全满 + 3 张 → replaced 3', r2.replaced, 3);
  eq('A2 全满 + 3 张 → filled 0', r2.filled, 0);
  eq('A2 覆盖从 01 起', X.Slides.slots[0].dataUrl, 'data:image/jpeg;base64,G0');

  /* --- A2: 12 张 → 9 用 3 丢 --- */
  X = boot();
  await X.Store.init();
  await X.Slides.init(null, X.Store, null);
  const r3 = await X.Slides.batchImport(Array.from({ length: 12 }, (_, i) => ({ type: 'image/jpeg', name: 'H' + i })));
  eq('A2 12 张 → filled 9', r3.filled, 9);
  eq('A2 12 张 → dropped 3', r3.dropped, 3);

  console.log(fail === 0 ? '\n全部通过' : '\n失败 ' + fail + ' 项');
  process.exit(fail ? 1 : 0);
})();
