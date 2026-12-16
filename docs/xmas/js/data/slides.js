/* 照片位数据层：占位图/用户图、标题、问候卡、导入导出。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;

  const DEFAULT_GREETING = {
    title: '圣诞快乐',
    body: '愿这一年的雪落得很轻，\n愿灯一直亮着，愿你被好好爱着。',
    sig: '— 2026 · 冬'
  };

  const Slides = {
    slots: [],
    renderer: null,
    store: null,
    ornaments: null,
    _urlCache: {},
    _listeners: [],

    async init(renderer, store, ornaments) {
      this.renderer = renderer;
      this.store = store;
      this.ornaments = ornaments;
      this.slots.length = 0;
      this._urlCache = {};
      for (let i = 0; i < XMAS.Photos.SLOTS.length; i++) {
        const meta = XMAS.Photos.SLOTS[i];
        // 两次读取并行，避免启动路径上多出 9 次串行 IO
        const [saved, storedCap] = await Promise.all([
          store.getPhoto(meta.id),
          store.getCaption(meta.id)
        ]);
        // 标题以 caption.<id> 为权威来源（patchCaption 写的就是它）。
        // 缺失时才回退到旧版写在 photo 记录里的值，并补种一次，之后都走独立键。
        const legacy = saved && saved.caption ? String(saved.caption) : '';
        let cap = storedCap;
        if (cap === undefined || cap === null) {
          cap = legacy;
          if (legacy) await store.patchCaption(meta.id, legacy);
        }
        const slot = {
          index: i,
          id: meta.id,
          defaultCaption: meta.caption,
          dataUrl: saved && saved.dataUrl ? saved.dataUrl : null,
          caption: String(cap || ''),
          texture: null,
          updatedAt: saved && saved.updatedAt ? saved.updatedAt : 0
        };
        slot.texture = slot.dataUrl ? this._makeTexture(slot.dataUrl) : this._defaultTexture(i);
        this.slots.push(slot);
        if (ornaments && slot.texture) ornaments.setTexture(i, slot.texture);
      }
    },

    /* 2D 兜底页没有 THREE：纹理相关调用一律降级为空 */
    _hasGL() {
      return !!(window.THREE && this.renderer);
    },

    /* 占位底图：解码完成前相框里显示这块暖色暗调，不会出现空框 */
    _placeholderCanvas() {
      if (this._phCanvasC) return this._phCanvasC;
      const W = 200, H = 250;
      const c = U.canvas(W, H);
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
      g.addColorStop(0, '#33303a');
      g.addColorStop(0.5, '#2a2631');
      g.addColorStop(1, '#1e1b24');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const r = ctx.createRadialGradient(W / 2, H * 0.46, 8, W / 2, H * 0.46, W * 0.8);
      r.addColorStop(0, 'rgba(255, 236, 205, 0.22)');
      r.addColorStop(1, 'rgba(255, 236, 205, 0)');
      ctx.fillStyle = r;
      ctx.fillRect(0, 0, W, H);
      this._phCanvasC = c;
      return c;
    },

    /* 三段式解码全失败后的底图：虚线相框 + ×，提示「这张没载入」 */
    _failedTexture() {
      if (this._failedTex) return this._failedTex;
      const W = 200, H = 250;
      const c = U.canvas(W, H);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#221e27';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(240, 226, 200, 0.20)';
      ctx.lineWidth = 3;
      ctx.setLineDash([9, 9]);
      ctx.strokeRect(14, 18, W - 28, H - 36);
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(240, 226, 200, 0.34)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(W * 0.37, H * 0.4);
      ctx.lineTo(W * 0.63, H * 0.6);
      ctx.moveTo(W * 0.63, H * 0.4);
      ctx.lineTo(W * 0.37, H * 0.6);
      ctx.stroke();
      this._failedTex = U.tagTexture(new THREE.Texture(c), this.renderer);
      return this._failedTex;
    },

    _makeTexture(url) {
      if (!this._hasGL()) return null;
      const tex = this._placeholderTexture();
      tex.userData = { url, ready: false, failed: false, disposed: false };
      this._loadPhoto(tex, url, 0);
      return tex;
    },

    _placeholderTexture() {
      return U.tagTexture(new THREE.Texture(this._placeholderCanvas()), this.renderer);
    },

    /* <img> 解码 → 重试一次 → createImageBitmap → 失败占位图（任何路径都不留空框） */
    _loadPhoto(tex, url, attempt) {
      const done = (source) => {
        if (!tex.userData || tex.userData.disposed) return;
        tex.image = source;
        tex.needsUpdate = true;
        tex.userData.ready = true;
        tex.userData.failed = false;
      };
      const fail = () => {
        if (attempt === 0) {
          setTimeout(() => this._loadPhoto(tex, url, 1), 600);
        } else if (attempt === 1 && window.fetch && window.createImageBitmap) {
          window.fetch(url)
            .then((r) => r.blob())
            .then((b) => (this._lowMem()
              ? window.createImageBitmap(b, { resizeWidth: 720, resizeHeight: 900, resizeQuality: 'high' })
              : window.createImageBitmap(b)))
            .then(done)
            .catch(() => this._markFailed(tex, url));
        } else {
          this._markFailed(tex, url);
        }
      };
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const fit = () => done(this._fit(img));
        if (img.decode) img.decode().then(fit, fit);
        else fit();
      };
      img.onerror = fail;
      img.src = url;
    },

    /* 移动端把 800×1000 的图压到 720×900 再上传（显存省 ~19%，清晰度仍够） */
    _fit(img) {
      if (!this._lowMem()) return img;
      const nw = img.naturalWidth || img.width;
      const nh = img.naturalHeight || img.height;
      if (!nw || !nh) return img;
      if (nw <= 720 && nh <= 900) return img;
      const s = Math.min(720 / nw, 900 / nh);
      const c = U.canvas(Math.max(1, Math.round(nw * s)), Math.max(1, Math.round(nh * s)));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c;
    },

    _lowMem() {
      if (this._lowMemCache !== undefined) return this._lowMemCache;
      const A = window.XMAS.App;
      const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      this._lowMemCache = (A && A.qualityLevel === 0) || coarse;
      return this._lowMemCache;
    },

    _markFailed(tex, url) {
      if (!tex.userData || tex.userData.disposed) return;
      tex.image = this._failedTexture().image;
      tex.needsUpdate = true;
      tex.userData.failed = true;
      this._warned = this._warned || {};
      const key = String(url || '').slice(0, 32);
      if (!this._warned[key]) {
        this._warned[key] = true;
        window.console.warn('[xmas] 照片解码失败（已回退占位图，可在卡片里重新换图）：' + key);
      }
    },

    _defaultTexture(i) {
      if (!this._hasGL()) return null;
      return XMAS.Photos.texture(i, this.renderer);
    },

    count() {
      return this.slots.length;
    },

    slot(i) {
      return this.slots[i];
    },

    texture(i) {
      return this.slots[i].texture;
    },

    caption(i) {
      return this.slots[i].caption || this.slots[i].defaultCaption;
    },

    hasCustom(i) {
      return !!this.slots[i].dataUrl;
    },

    imageUrl(i) {
      const s = this.slots[i];
      if (s.dataUrl) return s.dataUrl;
      if (!this._urlCache[i]) {
        this._urlCache[i] = XMAS.Photos.canvas(i).toDataURL('image/jpeg', 0.9);
      }
      return this._urlCache[i];
    },

    async setPhoto(i, file) {
      const dataUrl = await XMAS.Photos.fitFile(file);
      const s = this.slots[i];
      const oldWasCustom = !!s.dataUrl;
      s.dataUrl = dataUrl;
      s.updatedAt = Date.now();
      const ok = await this.store.setPhoto(s.id, {
        dataUrl,
        caption: s.caption,
        updatedAt: s.updatedAt
      });
      const tex = this._replaceTexture(i, dataUrl, oldWasCustom);
      this._urlCache[i] = dataUrl;
      if (this.ornaments && tex) this.ornaments.setTexture(i, tex);
      this._emit('photo', i);
      return { ok };
    },

    /* 换图统一走这里：只有"自定义图"的旧纹理才 dispose（默认图是共享缓存） */
    _replaceTexture(i, url, oldWasCustom) {
      const s = this.slots[i];
      if (oldWasCustom && s.texture) {
        if (s.texture.userData) s.texture.userData.disposed = true;
        if (s.texture.dispose) s.texture.dispose();
      }
      s.texture = url ? this._makeTexture(url) : this._defaultTexture(i);
      return s.texture;
    },

    async setCaption(i, text) {
      const s = this.slots[i];
      s.caption = String(text || '').slice(0, 40);
      const ok = await this.store.patchCaption(s.id, s.caption);
      this._emit('caption', i);
      return { ok };
    },

    async resetPhoto(i) {
      const s = this.slots[i];
      const oldWasCustom = !!s.dataUrl;
      s.dataUrl = null;
      s.caption = '';
      this._replaceTexture(i, null, oldWasCustom);
      this._urlCache[i] = null;
      await this.store.removePhoto(s.id);
      await this.store.removeCaption(s.id);
      if (this.ornaments && s.texture) this.ornaments.setTexture(i, s.texture);
      this._emit('photo', i);
    },

    async getGreeting() {
      const g = await this.store.getGreeting();
      return Object.assign({}, DEFAULT_GREETING, g || {});
    },

    async setGreeting(data) {
      const g = Object.assign({}, DEFAULT_GREETING, data || {});
      await this.store.setGreeting(g);
      this._emit('greeting', -1);
      return g;
    },

    async exportPack() {
      const photos = {};
      for (const s of this.slots) {
        photos[s.id] = { dataUrl: s.dataUrl, caption: s.caption, updatedAt: s.updatedAt };
      }
      const greeting = await this.getGreeting();
      const prefs = await this.store.getPrefs();
      return {
        app: 'xmas-tree',
        version: 1,
        exportedAt: new Date().toISOString(),
        photos,
        greeting,
        prefs
      };
    },

    async importPack(pack) {
      if (!pack || pack.app !== 'xmas-tree' || !pack.photos) throw new Error('不是有效的圣诞树备份文件');
      if (pack.version !== 1) throw new Error('备份文件版本不支持（需要 v1）');
      // 先整包校验，再写入：避免写到一半留下半份数据
      for (const s of this.slots) {
        const p = pack.photos[s.id];
        if (!p || !p.dataUrl) continue;
        if (typeof p.dataUrl !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(p.dataUrl)) {
          throw new Error('备份中的图片数据无效：' + s.id);
        }
        if (p.dataUrl.length > 2.4 * 1024 * 1024) throw new Error('备份中的图片过大：' + s.id);
      }
      if (pack.greeting && typeof pack.greeting !== 'object') throw new Error('备份中的祝福卡数据无效');
      let n = 0;
      for (const s of this.slots) {
        const p = pack.photos[s.id];
        if (!p) continue;
        const caption = String(p.caption || '').slice(0, 40);
        if (p.dataUrl) {
          const oldWasCustom = !!s.dataUrl;
          s.dataUrl = p.dataUrl;
          s.updatedAt = p.updatedAt || Date.now();
          s.caption = caption;
          await this.store.setPhoto(s.id, { dataUrl: p.dataUrl, caption, updatedAt: s.updatedAt });
          this._replaceTexture(s.index, p.dataUrl, oldWasCustom);
          this._urlCache[s.index] = p.dataUrl;
          n++;
        } else {
          await this.resetPhoto(s.index);
          await this.store.patchCaption(s.id, caption);
        }
        if (this.ornaments) this.ornaments.setTexture(s.index, s.texture);
      }
      if (pack.greeting) await this.setGreeting(pack.greeting);
      this._emit('import', -1);
      return n;
    },

    async batchImport(files) {
      const all = Array.from(files).filter((f) => /^image\//.test(f.type));
      const imgs = all.slice(0, this.slots.length);
      if (!imgs.length) throw new Error('没有可用的图片');
      // 先填空白位，剩余按 01~09 顺序覆盖已有照片（覆盖列表排除刚填的位，避免重复命中）
      const empty = [];
      for (let i = 0; i < this.slots.length; i++) if (!this.slots[i].dataUrl) empty.push(i);
      const rest = this.slots.map((s) => s.index).filter((i) => empty.indexOf(i) === -1);
      const order = empty.concat(rest);
      let filled = 0;
      let replaced = 0;
      let failed = 0;
      for (let k = 0; k < imgs.length; k++) {
        const idx = order[k];
        const wasCustom = !!this.slots[idx].dataUrl;
        try {
          await this.setPhoto(idx, imgs[k]);
          if (wasCustom) replaced++;
          else filled++;
        } catch (e) {
          failed++;
        }
      }
      return { filled, replaced, failed, dropped: all.length - imgs.length };
    },

    async clearAll() {
      for (const s of this.slots) {
        await this.store.removePhoto(s.id);
        await this.store.removeCaption(s.id);
        s.dataUrl = null;
        s.caption = '';
        s.texture = this._defaultTexture(s.index);
        s.updatedAt = 0;
        this._urlCache[s.index] = null;
        if (this.ornaments) this.ornaments.setTexture(s.index, s.texture);
      }
      await this.store.setGreeting(DEFAULT_GREETING);
      this._emit('reset', -1);
    },

    defaultGreeting() {
      return Object.assign({}, DEFAULT_GREETING);
    },

    onChange(fn) {
      this._listeners.push(fn);
    },

    _emit(type, index) {
      this._listeners.forEach((fn) => {
        try {
          fn(type, index);
        } catch (e) {}
      });
    }
  };

  window.XMAS.Slides = Slides;
})();
