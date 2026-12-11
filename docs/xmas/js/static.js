/* 2D 兜底入口：静态舞台 + 挂饰热区 + 视角切换。
   与 3D 版共用同一套存储：照片、许愿卡、音乐开关都互通。 */
(function () {
  'use strict';
  const XMAS = window.XMAS;
  const store = XMAS.Store;
  const slides = XMAS.Slides;
  const overlay = XMAS.Overlay;
  const hud = XMAS.Hud;
  const audio = XMAS.Audio;

  /* 七张预设机位图，顺序与预览一致 */
  const VIEWS = [
    { file: 'preview/01-hero.png', name: '正面' },
    { file: 'preview/02-side.png', name: '侧面' },
    { file: 'preview/03-low.png', name: '仰看' },
    { file: 'preview/04-back.png', name: '背面' },
    { file: 'preview/05-crown.png', name: '树顶' },
    { file: 'preview/06-wide.png', name: '全景' },
    { file: 'preview/07-star.png', name: '星星' }
  ];

  /* 英雄视角（01-hero）下各挂饰的屏幕坐标，单位 %（投影换算得到） */
  const PHOTO_POINTS = [
    [52.0, 46.8],
    [53.9, 41.4],
    [48.0, 39.6],
    [54.3, 45.4],
    [44.0, 51.0],
    [50.5, 38.2],
    [44.5, 56.2],
    [56.5, 58.2]
  ];
  const STAR_POINT = [50.0, 25.7];
  const STAR_SLOT = 8;

  const viewer = {
    views: VIEWS,
    idx: 0,
    front: null,
    back: null,

    init() {
      this.front = document.getElementById('shotA');
      this.back = document.getElementById('shotB');
      this.blur = document.getElementById('shotBlur');
      if (!this.front || !this.back) return;
      this.views.forEach((v) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = v.file;
      });
      const first = 'url("' + this.views[0].file + '")';
      this.front.style.backgroundImage = first;
      if (this.blur) this.blur.style.backgroundImage = first;
      this.front.classList.add('is-current');
      this.syncDots();
    },

    show(i, instant) {
      const n = this.views.length;
      i = ((i % n) + n) % n;
      if (!this.front) return;
      if (i === this.idx && !instant) return;
      const url = 'url("' + this.views[i].file + '")';
      if (instant) {
        this.front.style.backgroundImage = url;
        if (this.blur) this.blur.style.backgroundImage = url;
        this.idx = i;
        this.syncDots();
        return;
      }
      const next = this.back;
      const cur = this.front;
      next.style.backgroundImage = url;
      next.classList.remove('is-current');
      void next.offsetWidth;
      next.classList.add('is-current');
      cur.classList.remove('is-current');
      if (this.blur) this.blur.style.backgroundImage = url;
      this.back = cur;
      this.front = next;
      this.idx = i;
      this.syncDots();
    },

    step(d) {
      this.show(this.idx + d);
    },

    syncDots() {
      const dots = document.querySelectorAll('.vb-dot');
      for (let k = 0; k < dots.length; k++) {
        dots[k].classList.toggle('is-active', k === this.idx);
        dots[k].setAttribute('aria-current', k === this.idx ? 'true' : 'false');
      }
      const bar = document.getElementById('viewbar');
      if (bar) bar.setAttribute('aria-label', '当前视角：' + this.views[this.idx].name);
    },

    playIntro() {
      this.show(0, true);
    }
  };

  function buildViewbar() {
    const bar = document.createElement('div');
    bar.className = 'viewbar';
    bar.id = 'viewbar';
    bar.setAttribute('role', 'group');

    const prev = document.createElement('button');
    prev.className = 'vb-btn';
    prev.type = 'button';
    prev.dataset.dir = '-1';
    prev.setAttribute('aria-label', '上一个视角');
    prev.textContent = '‹';

    const dots = document.createElement('div');
    dots.className = 'vb-dots';
    VIEWS.forEach((v, i) => {
      const dot = document.createElement('button');
      dot.className = 'vb-dot';
      dot.type = 'button';
      dot.setAttribute('aria-label', v.name);
      dot.title = v.name;
      dot.dataset.view = String(i);
      dots.appendChild(dot);
    });

    const next = document.createElement('button');
    next.className = 'vb-btn';
    next.type = 'button';
    next.dataset.dir = '1';
    next.setAttribute('aria-label', '下一个视角');
    next.textContent = '›';

    bar.appendChild(prev);
    bar.appendChild(dots);
    bar.appendChild(next);
    document.body.appendChild(bar);

    bar.addEventListener('click', (e) => {
      const dot = e.target.closest('.vb-dot');
      if (dot) {
        viewer.show(Number(dot.dataset.view));
        return;
      }
      const btn = e.target.closest('.vb-btn');
      if (btn) viewer.step(Number(btn.dataset.dir));
    });
  }

  /* 舞台图以 cover（竖屏 contain）方式铺满，热区必须跟着图片实际绘制区域走 */
  const IMG_W = 1280;
  const IMG_H = 800;

  function layoutHotspots() {
    const wrap = document.getElementById('hotspots');
    const shot = document.getElementById('shotA');
    if (!wrap || !shot || !shot.offsetWidth) return;
    const stage = document.querySelector('.static-stage');
    const containMode = stage && stage.clientWidth / stage.clientHeight < 0.8;
    const W = shot.offsetWidth;
    const H = shot.offsetHeight;
    const scale = containMode ? Math.min(W / IMG_W, H / IMG_H) : Math.max(W / IMG_W, H / IMG_H);
    const dw = IMG_W * scale;
    const dh = IMG_H * scale;
    const ox = shot.offsetLeft + (W - dw) / 2;
    const oy = shot.offsetTop + (H - dh) / 2;
    const list = wrap.querySelectorAll('.hotspot');
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const px = parseFloat(b.dataset.px) || 0;
      const py = parseFloat(b.dataset.py) || 0;
      b.style.left = ox + (px / 100) * dw + 'px';
      b.style.top = oy + (py / 100) * dh + 'px';
    }
  }

  function buildHotspots() {
    const wrap = document.getElementById('hotspots');
    if (!wrap) return;
    PHOTO_POINTS.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'hotspot';
      b.type = 'button';
      b.dataset.kind = 'photo';
      b.dataset.photo = String(i);
      b.dataset.px = String(p[0]);
      b.dataset.py = String(p[1]);
      b.setAttribute('aria-label', '第 ' + (i + 1) + ' 张照片');
      b.title = '第 ' + (i + 1) + ' 张照片';
      b.textContent = String(i + 1).padStart(2, '0');
      wrap.appendChild(b);
    });

    const star = document.createElement('button');
    star.className = 'hotspot';
    star.type = 'button';
    star.dataset.kind = 'star';
    star.dataset.px = String(STAR_POINT[0]);
    star.dataset.py = String(STAR_POINT[1]);
    star.setAttribute('aria-label', '树顶的星星');
    star.title = '树顶的星星';
    star.textContent = '★';
    wrap.appendChild(star);

    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('.hotspot');
      if (!b) return;
      if (b.dataset.kind === 'star') overlay.openPhoto(STAR_SLOT);
      else overlay.openPhoto(Number(b.dataset.photo));
    });

    layoutHotspots();
  }

  function wire() {
    window.addEventListener('resize', layoutHotspots, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(layoutHotspots, 260));
    document.addEventListener('keydown', (e) => {
      if (overlay.isOpen) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        viewer.step(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        viewer.step(1);
      }
    });

    let sx = 0;
    let sy = 0;
    const stage = document.querySelector('.static-stage');
    if (!stage) return;
    stage.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      },
      { passive: true }
    );
    stage.addEventListener(
      'touchend',
      (e) => {
        if (overlay.isOpen || e.touches.length) return;
        const t = e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - sx;
        const dy = t.clientY - sy;
        if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) viewer.step(dx < 0 ? 1 : -1);
      },
      { passive: true }
    );
  }

  function onEnter() {
    document.body.classList.add('is-started');
    viewer.playIntro();
    setTimeout(layoutHotspots, 260);
  }

  function onReplay() {
    overlay.close();
    viewer.playIntro();
    document.body.classList.add('is-started');
  }

  async function boot() {
    try {
      await store.init();
      await slides.init(null, store, null);
      overlay.init(slides);
      hud.init({ audio: audio, store: store, slides: slides, onEnter: onEnter, onReplay: onReplay });
      const enterBtn = document.getElementById('enterBtn');
      if (enterBtn) enterBtn.disabled = false;
      viewer.init();
      buildViewbar();
      buildHotspots();
      wire();
      XMAS.staticReady = true;
    } catch (err) {
      console.error(err);
      const entry = document.getElementById('entry');
      if (entry) entry.classList.add('is-gone');
      const toast = document.getElementById('toast');
      if (toast) {
        toast.textContent = '静态版加载失败：' + (err && err.message ? err.message : '未知错误');
        toast.classList.add('is-on');
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();