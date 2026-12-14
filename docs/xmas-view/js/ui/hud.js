/* 入场、HUD、帮助/数据面板、提示与吐司。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;
  /* 只读版：没有备份/导入/清空入口，静置 12 秒给一次星呼吸提示 */
  const RO = !!window.XMAS_READONLY;

  const Hud = {
    ctx: null,

    init(ctx) {
      this.ctx = ctx;
      const $ = (id) => document.getElementById(id);
      this.el = {
        entry: $('entry'),
        enterBtn: $('enterBtn'),
        hud: $('hud'),
        hint: $('hint'),
        toast: $('toast'),
        help: $('help'),
        helpBackdrop: $('helpBackdrop'),
        helpClose: $('helpClose'),
        helpBtn: document.querySelector('[data-act="help"]'),
        musicBtn: document.querySelector('[data-act="music"]'),
        sfxBtn: document.querySelector('[data-act="sfx"]'),
        greetBtn: document.querySelector('[data-act="greeting"]'),
        storageMode: $('storageMode'),
        audioSource: $('audioSource'),
        btnExport: $('btnExport'),
        btnImport: $('btnImport'),
        btnBatch: $('btnBatch'),
        btnReset: $('btnReset'),
        btnReplay: $('btnReplay'),
        importInput: $('importInput'),
        batchInput: $('batchInput')
      };

      this.el.enterBtn.addEventListener('click', () => this._enter());
      this.el.helpBtn.addEventListener('click', () => this.openHelp());
      this.el.helpClose.addEventListener('click', () => this.closeHelp());
      this.el.helpBackdrop.addEventListener('click', () => this.closeHelp());
      this.el.musicBtn.addEventListener('click', () => this.toggleMusic());
      this.el.sfxBtn.addEventListener('click', () => this.toggleSfx());
      this.el.greetBtn.addEventListener('click', () => XMAS.Overlay.openGreeting());

      this.el.btnReplay.addEventListener('click', () => {
        this.closeHelp();
        if (this.ctx.onReplay) this.ctx.onReplay();
      });
      if (!RO) {
        this.el.btnExport.addEventListener('click', () => this._export());
        this.el.btnImport.addEventListener('click', () => this.el.importInput.click());
        this.el.btnBatch.addEventListener('click', () => this.el.batchInput.click());
        this.el.btnReset.addEventListener('click', () => this._reset());
        this.el.importInput.addEventListener('change', () => this._doImport());
        this.el.batchInput.addEventListener('change', () => this._doBatch());
      }

      document.addEventListener('keydown', (e) => {
        if (e.target && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
        if (e.key === 'Tab' && !this.el.help.hidden) {
          this._trapHelp(e);
          return;
        }
        if (e.key === 'Escape' && !this.el.help.hidden) this.closeHelp();
        else if ((e.key === 'm' || e.key === 'M') && !XMAS.Overlay.isOpen) this.toggleMusic();
        else if ((e.key === 'g' || e.key === 'G') && !XMAS.Overlay.isOpen) XMAS.Overlay.openGreeting();
        else if (e.key === '?' || (e.key === 'h' && !XMAS.Overlay.isOpen)) this.openHelp();
      });

      // 拖拽照片到页面：批量导入（只读版关闭）
      if (!RO) {
        window.addEventListener('dragover', (e) => {
          e.preventDefault();
          document.body.classList.add('is-dragging');
        });
        window.addEventListener('dragleave', (e) => {
          if (e.relatedTarget === null) document.body.classList.remove('is-dragging');
        });
        window.addEventListener('drop', (e) => {
          e.preventDefault();
          document.body.classList.remove('is-dragging');
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
            this._batch(Array.from(e.dataTransfer.files));
          }
        });
      }

      if (this.ctx.audio) {
        this.el.audioSource.textContent = this.ctx.audio.started ? this.ctx.audio.sourceLabel : '待启动';
      }
      if (this.ctx.store && this.el.storageMode) {
        const map = { idb: 'IndexedDB · 已持久化', local: 'localStorage · 已持久化', memory: '仅本次会话（无法持久化）' };
        this.el.storageMode.textContent = map[this.ctx.store.mode] || this.ctx.store.mode;
        this.el.storageMode.dataset.mode = this.ctx.store.mode;
      }
    },

    async _enter() {
      if (this._entering) return;
      this._entering = true;
      this.el.enterBtn.disabled = true;
      this.el.entry.classList.add('is-leaving');
      // 音频解锁与动画并行，绝不阻塞入场
      if (this.ctx.audio) {
        Promise.resolve()
          .then(() => this.ctx.audio.start())
          .catch(() => {});
      }
      if (this.ctx.onEnter) this.ctx.onEnter();
      setTimeout(() => {
        this.el.entry.classList.add('is-gone');
        this.el.entry.setAttribute('aria-hidden', 'true');
      }, 900);
      setTimeout(() => {
        document.body.classList.add('is-started');
        this._showHint();
        if (RO) this._armIdleHint();
      }, 1400);
      setTimeout(() => this.el.hud.classList.add('is-shown'), 2100);
    },

    /* 静置 12 秒且无任何手势时，让树顶星轻轻明灭一次；只触发一次 */
    _armIdleHint() {
      if (!this.ctx.onIdleHint || this._idleArmed) return;
      this._idleArmed = true;
      const cancel = () => this._clearIdle();
      clearTimeout(this._idleTimer);
      this._idleTimer = setTimeout(() => {
        this._idleTimer = null;
        if (this.ctx.onIdleHint) this.ctx.onIdleHint();
      }, 12000);
      /* 任意一次操作都取消提示：不打扰已开始探索的人 */
      ['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach((ev) => {
        window.addEventListener(ev, cancel, { capture: true, once: true, passive: true });
      });
    },

    _clearIdle() {
      clearTimeout(this._idleTimer);
      this._idleTimer = null;
    },

    _showHint() {
      this.el.hint.classList.add('is-shown');
      clearTimeout(this._hintTimer);
      this._hintTimer = setTimeout(() => this.el.hint.classList.remove('is-shown'), 7000);
    },

    hideHint() {
      this.el.hint.classList.remove('is-shown');
    },

    syncAudio(audio) {
      this.el.musicBtn.classList.toggle('is-off', !audio.musicOn);
      this.el.musicBtn.setAttribute('aria-pressed', String(audio.musicOn));
      this.el.musicBtn.title = audio.musicOn ? '关闭音乐（M）' : '打开音乐（M）';
      this.el.sfxBtn.classList.toggle('is-off', !audio.sfxOn);
      this.el.sfxBtn.setAttribute('aria-pressed', String(audio.sfxOn));
      this.el.sfxBtn.title = audio.sfxOn ? '关闭音效' : '打开音效';
      if (audio.started) this.el.audioSource.textContent = audio.sourceLabel;
    },

    async toggleMusic() {
      const a = this.ctx.audio;
      if (!a) return;
      if (!a.started) {
        await a.start();
      }
      a.setMusic(!a.musicOn);
      this.syncAudio(a);
      this.toast(a.musicOn ? '音乐已开启' : '音乐已关闭');
      this._savePrefs();
    },

    async toggleSfx() {
      const a = this.ctx.audio;
      if (!a) return;
      if (!a.started) await a.start();
      a.setSfx(!a.sfxOn);
      this.syncAudio(a);
      this.toast(a.sfxOn ? '音效已开启' : '音效已关闭');
      this._savePrefs();
      if (a.sfxOn) a.tick();
    },

    async _savePrefs() {
      const a = this.ctx.audio;
      if (!a || !this.ctx.store) return;
      const prefs = (await this.ctx.store.getPrefs()) || {};
      prefs.music = a.musicOn;
      prefs.sfx = a.sfxOn;
      await this.ctx.store.setPrefs(prefs);
    },

    openHelp() {
      this.el.help.hidden = false;
      this.el.help.classList.add('is-open');
      document.body.classList.add('modal-open');
      if (this.ctx.store && this.el.storageMode) {
        const map = { idb: 'IndexedDB · 已持久化', local: 'localStorage · 已持久化', memory: '仅本次会话（无法持久化）' };
        this.el.storageMode.textContent = map[this.ctx.store.mode] || this.ctx.store.mode;
      }
      if (this.ctx.audio) this.el.audioSource.textContent = this.ctx.audio.started ? this.ctx.audio.sourceLabel : '待启动';
      this.el.helpClose.focus({ preventScroll: true });
    },

    closeHelp() {
      this.el.help.classList.remove('is-open');
      document.body.classList.remove('modal-open');
      setTimeout(() => {
        if (!this.el.help.classList.contains('is-open')) this.el.help.hidden = true;
      }, 320);
    },

    /* 帮助面板是 dialog，Tab 不能跑到背后的 HUD 上 */
    _trapHelp(e) {
      const nodes = Array.prototype.slice
        .call(this.el.help.querySelectorAll('button:not([disabled]), [href]'))
        .filter((n) => n.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!this.el.help.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    },

    async _export() {
      try {
        const pack = await this.ctx.slides.exportPack();
        const blob = new Blob([JSON.stringify(pack)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const d = new Date();
        a.href = url;
        a.download = `圣诞树备份-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        this.toast('备份已导出');
      } catch (e) {
        this.toast('导出失败：' + (e.message || e));
      }
    },

    _doImport() {
      const file = this.el.importInput.files && this.el.importInput.files[0];
      this.el.importInput.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const pack = JSON.parse(reader.result);
          const n = await this.ctx.slides.importPack(pack);
          this.toast(`已恢复 ${n} 张照片与问候卡`);
          if (XMAS.Overlay.open) XMAS.Overlay._fill(XMAS.Overlay.current);
          if (this.ctx.audio) this.ctx.audio.chime('photo');
        } catch (e) {
          this.toast(e.message || '备份文件无法读取');
        }
      };
      reader.onerror = () => this.toast('备份文件无法读取');
      reader.readAsText(file);
    },

    _doBatch() {
      const files = Array.from(this.el.batchInput.files || []);
      this.el.batchInput.value = '';
      this._batch(files);
    },

    async _batch(files) {
      if (!files || !files.length) return;
      try {
        const r = await this.ctx.slides.batchImport(files);
        const parts = [];
        if (r.filled) parts.push('填入 ' + r.filled + ' 张');
        if (r.replaced) parts.push('覆盖 ' + r.replaced + ' 张');
        if (r.failed) parts.push('失败 ' + r.failed + ' 张');
        if (r.dropped) parts.push('超出 ' + r.dropped + ' 张未使用');
        this.toast(parts.length ? '已导入：' + parts.join('，') : '没有可用的图片');
        if (XMAS.Overlay.open) XMAS.Overlay._fill(XMAS.Overlay.current);
      } catch (e) {
        this.toast(e.message || '导入失败');
      }
    },

    async _reset() {
      const btn = this.el.btnReset;
      if (!this._confirmReset) {
        this._confirmReset = true;
        btn.classList.add('is-confirm');
        btn.textContent = '再点一次：清空全部';
        clearTimeout(this._resetTimer);
        this._resetTimer = setTimeout(() => {
          this._confirmReset = false;
          btn.classList.remove('is-confirm');
          btn.textContent = '清空本机数据';
        }, 3200);
        return;
      }
      clearTimeout(this._resetTimer);
      this._confirmReset = false;
      btn.classList.remove('is-confirm');
      btn.textContent = '清空本机数据';
      await this.ctx.slides.clearAll();
      const a = this.ctx.audio;
      if (a && a.started) {
        const prefs = await this.ctx.store.getPrefs();
        delete prefs.music;
        delete prefs.sfx;
        await this.ctx.store.setPrefs(prefs);
      }
      this.toast('已恢复默认照片与问候卡');
      if (XMAS.Overlay.open) XMAS.Overlay._fill(XMAS.Overlay.current);
    },

    toast(msg) {
      const el = this.el.toast;
      el.textContent = msg;
      el.classList.add('is-shown');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => el.classList.remove('is-shown'), 2400);
    },

    clearHover() {
      if (XMAS.app && XMAS.app.setHover) XMAS.app.setHover(null);
    }
  };

  window.XMAS.Hud = Hud;
})();