/* 照片卡与问候卡：打开、切换、换图、改标题、键盘与焦点管理。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;
  /* 只读版：内容固定，只保留浏览交互 */
  const RO = !!window.XMAS_READONLY;

  const Overlay = {
    slides: null,
    current: -1,
    open: false,
    greetOpen: false,
    _lastFocus: null,
    _captionDirty: false,
    _swipe: null,
    /* 刚打开时吞掉紧随其后的合成 click：手机上抬手那一瞬浏览器补发的 click
       会落在刚出现的遮罩上，表现为“打开立刻关闭” */
    _swallowUntil: 0,

    init(slides) {
      this.slides = slides;
      const $ = (id) => document.getElementById(id);
      this.el = {
        card: $('card'),
        backdrop: $('cardBackdrop'),
        img: $('cardImg'),
        imgWrap: $('cardImgWrap'),
        index: $('cardIndex'),
        tag: $('cardTag'),
        title: $('cardTitle'),
        desc: $('cardDesc'),
        prev: $('cardPrev'),
        next: $('cardNext'),
        replace: $('cardReplace'),
        reset: $('cardResetPhoto'),
        wish: $('cardWish'),
        close: $('cardClose'),
        file: $('cardFile'),
        greet: $('greeting'),
        greetBackdrop: $('greetBackdrop'),
        greetTitle: $('greetTitle'),
        greetBody: $('greetBody'),
        greetSig: $('greetSig'),
        greetClose: $('greetClose'),
        greetLook: $('greetLook'),
        greetSave: $('greetSaveHint')
      };

      if (RO) {
        /* 去掉换图、改标题、改祝福的入口 */
        this.el.replace.hidden = true;
        if (this.el.reset) this.el.reset.hidden = true;
        this.el.title.removeAttribute('contenteditable');
        [this.el.greetTitle, this.el.greetBody, this.el.greetSig].forEach((n) =>
          n.removeAttribute('contenteditable')
        );
        if (this.el.greetSave) this.el.greetSave.hidden = true;
      }

      this.el.backdrop.addEventListener('click', () => this.close());
      this.el.close.addEventListener('click', () => this.close());
      this.el.prev.addEventListener('click', () => this.step(-1));
      this.el.next.addEventListener('click', () => this.step(1));
      this.el.replace.addEventListener('click', () => this.el.file.click());
      this.el.file.addEventListener('change', () => {
        const f = this.el.file.files && this.el.file.files[0];
        this.el.file.value = '';
        if (f) this._replace(f);
      });
      if (!RO && this.el.reset) {
        this.el.reset.addEventListener('click', async () => {
          const i = this.current;
          await this.slides.resetPhoto(i);
          this._fill(i);
          this._toast('已恢复为内置占位照片');
        });
      }

      if (this.el.wish) {
        this.el.wish.addEventListener('click', () => {
          this.close();
          setTimeout(() => this.openGreeting(), 340);
        });
      }

      this.el.title.addEventListener('focus', () => {
        this._captionDirty = false;
      });
      this.el.title.addEventListener('input', () => {
        this._captionDirty = true;
      });
      this.el.title.addEventListener('blur', () => this._commitCaption());
      this.el.title.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.el.title.blur();
        }
      });
      this.el.title.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text');
        document.execCommand('insertText', false, text.slice(0, 40));
      });

      // 触屏横向滑动切换
      const wrap = this.el.imgWrap;
      wrap.addEventListener('pointerdown', (e) => {
        this._swipe = { x: e.clientX, t: Date.now() };
      });
      wrap.addEventListener('pointerup', (e) => {
        if (!this._swipe) return;
        const dx = e.clientX - this._swipe.x;
        if (Math.abs(dx) > 48 && Date.now() - this._swipe.t < 700) this.step(dx > 0 ? -1 : 1);
        this._swipe = null;
      });

      // 问候卡
      this.el.greetBackdrop.addEventListener('click', () => this.closeGreeting());
      this.el.greetClose.addEventListener('click', () => this.closeGreeting());
      if (this.el.greetLook) {
        /* 第 9 张照片（树梢那颗星）的主界面入口：从问候卡反向跳过去，
           否则只能在照片卡里连翻 8 次才能看到它 */
        this.el.greetLook.addEventListener('click', () => {
          this.closeGreeting();
          setTimeout(() => this.openPhoto(this.slides.count() - 1), 340);
        });
      }
      ['title', 'body', 'sig'].forEach((k) => {
        const node = this.el['greet' + k[0].toUpperCase() + k.slice(1)];
        node.addEventListener('focus', () => (this._lastFocus = node));
        node.addEventListener('input', () => this._scheduleGreetSave());
        node.addEventListener('blur', () => this._saveGreeting());
        node.addEventListener('paste', (e) => {
          e.preventDefault();
          const text = (e.clipboardData || window.clipboardData).getData('text');
          document.execCommand('insertText', false, text);
        });
      });

      document.addEventListener('keydown', (e) => this._onKey(e), true);
      document.addEventListener(
        'click',
        (e) => {
          if (performance.now() < this._swallowUntil) {
            e.stopPropagation();
            e.preventDefault();
          }
        },
        true
      );
    },

    _guardGhostClick() {
      this._swallowUntil = performance.now() + 450;
    },

    _onKey(e) {
      if (!this.open && !this.greetOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (this.open && this._captionDirty) {
          this._commitCaption();
          return;
        }
        if (this.open) this.close();
        else this.closeGreeting();
        return;
      }
      if (this.greetOpen && e.key === 'Tab') {
        this._trapFocus(e, this.el.greet);
        return;
      }
      if (this.open) {
        if (e.key === 'ArrowRight' && document.activeElement !== this.el.title) {
          e.preventDefault();
          this.step(1);
        } else if (e.key === 'ArrowLeft' && document.activeElement !== this.el.title) {
          e.preventDefault();
          this.step(-1);
        } else if (e.key === 'Tab') {
          this._trapFocus(e);
        }
      }
    },

    /* 焦点陷阱：root 缺省为照片卡。help / greeting 复用同一套逻辑，
       否则 Tab 会把焦点跑到弹层背后的 HUD 上 */
    _trapFocus(e, root) {
      const el = root || this.el.card;
      const nodes = Array.prototype.slice
        .call(
          el.querySelectorAll(
            'button:not([disabled]), [href], input:not([type="hidden"]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])'
          )
        )
        .filter((n) => n.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!el.contains(document.activeElement)) {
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

    async openPhoto(i) {
      if (this.open || this._opening) return;
      if (!(i >= 0 && i < this.slides.count())) return;
      this._guardGhostClick();
      this._opening = true;
      this._lastFocus = document.activeElement;
      try {
        this.current = i;
        await this._fill(i);
      } catch (e) {
        this._opening = false;
        return;
      }
      this._opening = false;
      this.open = true;
      this.el.card.hidden = false;
      this.el.card.classList.add('is-open');
      document.body.classList.add('modal-open');
      setTimeout(() => this.el.close.focus({ preventScroll: true }), 30);
      XMAS.Hud && XMAS.Hud.clearHover && XMAS.Hud.clearHover();
      if (XMAS.Audio) XMAS.Audio.chime('photo');
    },

    async _fill(i) {
      const s = this.slides.slot(i);
      this.el.index.textContent = (i + 1 < 10 ? '0' : '') + (i + 1) + ' / 0' + this.slides.count();
      this.el.tag.textContent = RO ? '冬夜影像' : this.slides.hasCustom(i) ? '我的照片' : '内置影像';
      this.el.title.textContent = this.slides.caption(i);
      this.el.desc.textContent = RO
        ? '这是为你留下的冬夜一瞬。'
        : this.slides.hasCustom(i)
          ? '标题可以直接点开修改，也可以再换一张照片。'
          : '这是内置的冬夜影像。点「更换照片」放上你自己的回忆。';
      if (this.el.wish) this.el.wish.hidden = i !== 8;
      this.el.img.classList.remove('is-loaded');
      this.el.imgWrap.classList.add('is-loading');
      const url = this.slides.imageUrl(i);
      const img = this.el.img;
      const done = () => {
        img.classList.add('is-loaded');
        this.el.imgWrap.classList.remove('is-loading');
      };
      img.onload = done;
      img.onerror = done;
      img.src = url;
      if (img.complete) done();
      this._captionDirty = false;
      const has = this.el.reset;
      if (has) has.hidden = RO || !this.slides.hasCustom(i);
      this.el.card.dataset.index = i;
      this._preload(i + 1);
    },

    _preload(i) {
      const n = this.slides.count();
      const url = this.slides.imageUrl(((i % n) + n) % n);
      const img = new Image();
      img.src = url;
    },

    step(dir) {
      if (!this.open) return;
      const n = this.slides.count();
      const next = ((this.current + dir) % n + n) % n;
      this.current = next;
      this.el.card.classList.add('is-switching');
      setTimeout(() => {
        this._fill(next).then(() => {
          this.el.card.classList.remove('is-switching');
        });
      }, 90);
      XMAS.Audio && XMAS.Audio.tick();
    },

    async _commitCaption() {
      if (RO || !this._captionDirty) return;
      const i = this.current;
      const prev = this.slides.slot(i).caption;
      const text = (this.el.title.textContent || '').trim().slice(0, 40);
      this._captionDirty = false;
      try {
        const r = await this.slides.setCaption(i, text);
        if (r && r.ok === false) {
          this._toast('标题已更新，但存储空间不足，仅本次有效');
        } else {
          this._toast('标题已保存');
        }
      } catch (err) {
        this.slides.slot(i).caption = prev;
        this.el.title.textContent = this.slides.caption(i);
        this._toast('标题没能保存，已恢复原内容');
      }
    },

    async _replace(file) {
      const i = this.current;
      this.el.imgWrap.classList.add('is-loading');
      try {
        const res = await this.slides.setPhoto(i, file);
        await this._fill(i);
        if (res.ok) {
          this._toast('照片已更换并保存');
        } else {
          this._toast('照片已更换，但浏览器存储空间不足，仅本次有效');
        }
        XMAS.Audio && XMAS.Audio.chime('photo');
      } catch (err) {
        this.el.imgWrap.classList.remove('is-loading');
        this._toast(err && err.message ? err.message : '换图失败');
      }
    },

    close() {
      if (!this.open) return;
      if (!RO) this._commitCaption();
      this.open = false;
      this.el.card.classList.remove('is-open');
      document.body.classList.remove('modal-open');
      setTimeout(() => {
        this.el.card.hidden = true;
      }, 320);
      if (this._lastFocus && this._lastFocus.focus) this._lastFocus.focus({ preventScroll: true });
    },

    async openGreeting() {
      if (this.greetOpen) return;
      this._guardGhostClick();
      this.greetOpen = true;
      const g = await this.slides.getGreeting();
      this.el.greetTitle.textContent = g.title;
      this.el.greetBody.textContent = g.body;
      this.el.greetSig.textContent = g.sig;
      this.el.greet.hidden = false;
      this.el.greet.classList.add('is-open');
      document.body.classList.add('modal-open');
      if (XMAS.Hud) XMAS.Hud.clearHover();
      setTimeout(() => (RO ? this.el.greetClose : this.el.greetTitle).focus({ preventScroll: true }), 50);
    },

    closeGreeting() {
      if (!this.greetOpen) return;
      this._saveGreeting();
      this.greetOpen = false;
      this.el.greet.classList.remove('is-open');
      document.body.classList.remove('modal-open');
      setTimeout(() => {
        this.el.greet.hidden = true;
      }, 320);
    },

    _scheduleGreetSave() {
      clearTimeout(this._greetTimer);
      this._greetTimer = setTimeout(() => this._saveGreeting(), 700);
    },

    async _saveGreeting() {
      if (RO || !this.greetOpen) return;
      const title = (this.el.greetTitle.textContent || '').trim() || '圣诞快乐';
      const body = (this.el.greetBody.textContent || '').trim();
      const sig = (this.el.greetSig.textContent || '').trim();
      const cur = await this.slides.getGreeting();
      if (cur.title === title && cur.body === body && cur.sig === sig) return;
      await this.slides.setGreeting({ title, body, sig });
      if (this.el.greetSave) {
        this.el.greetSave.textContent = '已保存到本机';
        this.el.greetSave.classList.add('show');
        clearTimeout(this._greetHintTimer);
        this._greetHintTimer = setTimeout(() => this.el.greetSave.classList.remove('show'), 1600);
      }
    },

    get isOpen() {
      return this.open || this.greetOpen;
    },

    _toast(msg) {
      if (XMAS.Hud && XMAS.Hud.toast) XMAS.Hud.toast(msg);
    }
  };

  window.XMAS.Overlay = Overlay;
})();
