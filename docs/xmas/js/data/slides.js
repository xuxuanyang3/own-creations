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
        const saved = await store.getPhoto(meta.id);
        const slot = {
          index: i,
          id: meta.id,
          defaultCaption: meta.caption,
          dataUrl: saved && saved.dataUrl ? saved.dataUrl : null,
          caption: saved && saved.caption ? saved.caption : '',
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

    _makeTexture(url) {
      if (!this._hasGL()) return null;
      const tex = new THREE.TextureLoader().load(url);
      if (U && U.tagTexture) U.tagTexture(tex, this.renderer);
      return tex;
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
      s.dataUrl = dataUrl;
      s.updatedAt = Date.now();
      const ok = await this.store.setPhoto(s.id, {
        dataUrl,
        caption: s.caption,
        updatedAt: s.updatedAt
      });
      const tex = this._makeTexture(dataUrl);
      s.texture = tex;
      this._urlCache[i] = dataUrl;
      if (this.ornaments && tex) this.ornaments.setTexture(i, tex);
      this._emit('photo', i);
      return { ok };
    },

    async setCaption(i, text) {
      const s = this.slots[i];
      s.caption = String(text || '').slice(0, 40);
      await this.store.setPhoto(s.id, {
        dataUrl: s.dataUrl,
        caption: s.caption,
        updatedAt: s.updatedAt
      });
      this._emit('caption', i);
    },

    async resetPhoto(i) {
      const s = this.slots[i];
      s.dataUrl = null;
      s.caption = '';
      s.texture = this._defaultTexture(i);
      this._urlCache[i] = null;
      await this.store.removePhoto(s.id);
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
      let n = 0;
      for (const s of this.slots) {
        const p = pack.photos[s.id];
        if (!p) continue;
        if (p.dataUrl) {
          s.dataUrl = p.dataUrl;
          s.updatedAt = p.updatedAt || Date.now();
          await this.store.setPhoto(s.id, { dataUrl: p.dataUrl, caption: p.caption || '', updatedAt: s.updatedAt });
          const tex = this._makeTexture(p.dataUrl);
          s.texture = tex;
          this._urlCache[s.index] = p.dataUrl;
          n++;
        } else {
          await this.resetPhoto(s.index);
        }
        s.caption = p.caption || '';
        if (this.ornaments) this.ornaments.setTexture(s.index, s.texture);
      }
      if (pack.greeting) await this.setGreeting(pack.greeting);
      this._emit('import', -1);
      return n;
    },

    async batchImport(files) {
      const imgs = Array.from(files).filter((f) => /^image\//.test(f.type)).slice(0, 9);
      if (!imgs.length) throw new Error('没有可用的图片');
      // 先填空白位，再从头覆盖
      const empty = [];
      for (let i = 0; i < this.slots.length; i++) if (!this.slots[i].dataUrl) empty.push(i);
      const order = empty.length ? empty : this.slots.map((s) => s.index);
      let done = 0;
      for (let k = 0; k < imgs.length && k < order.length; k++) {
        try {
          await this.setPhoto(order[k], imgs[k]);
          done++;
        } catch (e) {}
      }
      return done;
    },

    async clearAll() {
      for (const s of this.slots) {
        await this.store.removePhoto(s.id);
        s.dataUrl = null;
        s.caption = '';
        s.texture = XMAS.Photos.texture(s.index, this.renderer);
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