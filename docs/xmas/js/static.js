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

  /* 7 个视角 × 9 个热区（8 张照片 + 星星）：[x%, y%, visible]。
     由 test/regen_preview.py 在同一帧、同一相机状态下投影得到，与预览图像素严格对齐 */
  const HOTSPOTS = {
    '01-hero': [[51.9, 51.0, 1], [53.9, 45.1, 1], [47.9, 43.2, 1], [54.3, 49.2, 1], [44.0, 54.5, 1], [50.5, 41.4, 1], [44.4, 59.7, 1], [56.5, 61.9, 1], [50.0, 25.7, 1]],
    '02-side': [[44.7, 52.0, 1], [50.0, 44.2, 1], [45.4, 42.1, 1], [54.8, 49.1, 1], [46.9, 54.7, 1], [53.9, 38.7, 1], [52.0, 60.6, 1], [47.8, 66.6, 1], [50.0, 19.3, 1]],
    '03-low': [[48.4, 49.7, 1], [52.0, 44.7, 1], [46.8, 44.0, 1], [54.4, 48.9, 1], [45.5, 54.7, 1], [52.1, 42.8, 1], [48.2, 60.0, 1], [52.4, 58.9, 1], [50.0, 29.2, 1]],
    '04-back': [[46.0, 51.9, 1], [45.4, 44.7, 1], [50.5, 43.8, 1], [46.5, 48.2, 1], [55.6, 55.3, 1], [51.0, 39.1, 1], [57.9, 61.0, 1], [41.9, 62.9, 1], [50.0, 23.3, 1]],
    '05-crown': [[51.0, 54.8, 1], [54.8, 45.1, 1], [46.3, 43.1, 1], [56.1, 48.1, 1], [42.3, 55.2, 1], [51.5, 37.1, 1], [44.3, 58.7, 1], [57.2, 68.3, 1], [50.0, 17.4, 1]],
    '06-wide': [[53.4, 50.8, 1], [53.2, 46.3, 1], [49.9, 44.6, 1], [52.0, 49.5, 1], [46.1, 53.4, 1], [49.1, 43.2, 1], [44.5, 57.8, 1], [55.9, 59.1, 1], [50.0, 30.9, 1]],
    '07-star': [[49.5, 59.2, 1], [54.6, 48.2, 1], [45.2, 45.0, 1], [57.1, 48.4, 1], [42.1, 52.7, 1], [52.6, 35.4, 1], [45.3, 53.1, 1], [56.0, 72.2, 1], [50.0, 16.5, 1]]
  };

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
      layoutHotspots();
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
    const pts = HOTSPOTS[VIEWS[viewer.idx].file.split('/').pop().replace('.png', '')] || HOTSPOTS['01-hero'];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const slot = Number(b.dataset.slot);
      const p = pts[slot] || [50, 50, 0];
      if (!p[2]) {
        b.hidden = true;
        continue;
      }
      b.hidden = false;
      b.style.left = ox + (p[0] / 100) * dw + 'px';
      b.style.top = oy + (p[1] / 100) * dh + 'px';
    }
  }

  function buildHotspots() {
    const wrap = document.getElementById('hotspots');
    if (!wrap) return;
    for (let i = 0; i < 8; i++) {
      const b = document.createElement('button');
      b.className = 'hotspot';
      b.type = 'button';
      b.dataset.kind = 'photo';
      b.dataset.photo = String(i);
      b.dataset.slot = String(i);
      b.setAttribute('aria-label', '第 ' + (i + 1) + ' 张照片');
      b.title = '第 ' + (i + 1) + ' 张照片';
      b.textContent = String(i + 1).padStart(2, '0');
      wrap.appendChild(b);
    }

    const star = document.createElement('button');
    star.className = 'hotspot';
    star.type = 'button';
    star.dataset.kind = 'star';
    star.dataset.slot = '8';
    star.setAttribute('aria-label', '树顶的星星');
    star.title = '树顶的星星';
    star.textContent = '★';
    wrap.appendChild(star);

    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('.hotspot');
      if (!b) return;
      if (b.dataset.kind === 'star') {
        audio.chime('star');
        overlay.openGreeting();
      } else overlay.openPhoto(Number(b.dataset.photo));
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
        toast.classList.add('is-shown');
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();