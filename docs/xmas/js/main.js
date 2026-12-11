/* 启动与编排：装配场景、入场时间线、拾取、悬停、调试入口。 */
(function () {
  'use strict';
  const U = window.XMAS.U;
  const params = new URLSearchParams(location.search);
  const SHOT = params.get('shot') === '1';

  const app = window.XMAS.App;
  const audio = window.XMAS.Audio;
  const store = window.XMAS.Store;
  const slides = window.XMAS.Slides;
  const overlay = window.XMAS.Overlay;
  const hud = window.XMAS.Hud;

  let env = null;
  let tree = null;
  let orn = null;
  let rig = null;
  let raycaster = null;
  const ndc = new THREE.Vector2();
  let hover = null;
  let lastHoverCheck = 0;
  let intro = { active: false, t: 0 };
  let shotApplied = false;

  const GIFT_LINES = [
    '礼物盒里是空的，但心意不是。',
    '丝带系得很紧，像这一年的小心愿。',
    '礼物先不拆，等雪停。'
  ];
  const BAUBLE_LINES = [
    '玻璃球里，映着树上的灯。',
    '它轻轻晃了一下，像在点头。',
    '这颗球，是从旧货市场带回来的。'
  ];

  function fail(err) {
    const el = document.getElementById('webglError');
    if (el) el.hidden = false;
    const entry = document.getElementById('entry');
    if (entry) entry.classList.add('is-gone');
    console.error(err);
  }

  function pick(clientX, clientY) {
    const rect = app.canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, app.camera);
    const objects = orn.pickables.concat(tree.pickables);
    const hits = raycaster.intersectObjects(objects, false);
    for (let i = 0; i < hits.length; i++) {
      const ud = hits[i].object.userData;
      if (ud && ud.kind) return hits[i];
    }
    return null;
  }

  function setHover(next) {
    const same =
      (!hover && !next) ||
      (hover && next && hover.kind === next.kind && hover.index === next.index);
    if (same) return;
    hover = next;
    if (orn) {
      orn.setHover(next && (next.kind === 'photo' || next.kind === 'bauble') ? next : null);
    }
    app.canvas.style.cursor = next ? 'pointer' : 'grab';
    if (next) hud.hideHint();
  }

  function onTap(x, y) {
    if (overlay.isOpen) return;
    const hit = pick(x, y);
    if (!hit) return;
    const ud = hit.object.userData;
    if (ud.kind === 'photo') {
      overlay.openPhoto(ud.index);
    } else if (ud.kind === 'star') {
      audio.chime('star');
      overlay.openGreeting();
    } else if (ud.kind === 'bauble') {
      audio.chime('bauble');
      hud.toast(BAUBLE_LINES[ud.index % BAUBLE_LINES.length]);
    } else if (ud.kind === 'gift') {
      audio.chime('photo');
      hud.toast(GIFT_LINES[ud.index % GIFT_LINES.length]);
    }
  }

  function startIntro() {
    if (intro.active) return;
    intro.active = true;
    intro.t = 0;
    tree.setStarScale(0.001);
    tree.setReveal(0);
    orn.setEntrance(0);
    app.renderer.toneMappingExposure = 0.45;
    rig.flyTo(0, 1.55, 9.0, 4.8);
    setTimeout(() => audio.chime('star'), 260);
    setTimeout(() => audio.sparkle(), 900);
  }

  function updateIntro(dt) {
    if (!intro.active) return;
    intro.t += dt;
    const t = intro.t;
    const starP = U.clamp((t - 0.15) / 1.15, 0, 1);
    tree.setStarScale(0.001 + U.easeOutBack(starP, 1.6) * 0.999);
    tree.setReveal(U.smoothstep(0.55, 2.6, t));
    orn.setEntrance(U.clamp((t - 1.15) / 2.0, 0, 1));
    app.renderer.toneMappingExposure = U.lerp(0.45, 1.05, U.smoothstep(0.2, 2.4, t));
    if (t > 5.0) intro.active = false;
  }

  function applyShot() {
    if (shotApplied) return;
    shotApplied = true;
    document.body.classList.add('is-started');
    document.getElementById('entry').classList.add('is-gone', 'is-leaving');
    document.getElementById('hud').classList.add('is-shown');
    tree.setStarScale(1);
    tree.setReveal(1);
    orn.setEntrance(1);
    app.renderer.toneMappingExposure = 1.05;
    const pose = params.get('pose');
    if (pose) {
      const [th, ph, r] = pose.split(',').map(Number);
      rig.snapTo(th || 0, ph || 1.55, r || 9);
    } else {
      rig.snapTo(0, 1.55, 9.0);
    }
    const open = params.get('open');
    if (open !== null) {
      const idx = parseInt(open, 10);
      setTimeout(() => (idx === 99 ? overlay.openGreeting() : overlay.openPhoto(idx)), 500);
    }
  }

  function boot() {
    try {
      app.init(document.getElementById('scene'));
    } catch (e) {
      fail(e);
      return;
    }

    env = window.XMAS.Environment.build(app.scene, app.renderer);
    tree = window.XMAS.Tree.build(app.scene, app.renderer, env);
    orn = window.XMAS.Ornaments.build(app.scene, app.renderer, tree);
    rig = new window.XMAS.CameraRig(app.camera, app.canvas);
    rig.snapTo(-0.36, 1.6, 10.7);
    rig.tapCallback = onTap;
    raycaster = new THREE.Raycaster();
    raycaster.params.Points.threshold = 0.05;

    app.canvas.style.cursor = 'grab';

    app.onQualityChange((level) => {
      env.setQuality(level);
      const dpr = app.renderer.getPixelRatio();
      env.setPixelRatio(dpr);
      tree.setPixelRatio(dpr);
      document.body.dataset.quality = String(level);
    });

    app.onFrame((t, dt) => {
      rig.update(dt, t);
      env.update(t, dt);
      tree.update(t, dt);
      orn.update(t, dt);
      updateIntro(dt);
      if (!window.__xmasReady) {
        window.__xmasReady = true;
        document.body.classList.add('is-ready');
      }
    });

    // 悬停：光晕跟随摆动

    app.canvas.addEventListener('pointermove', (e) => {
      if (SHOT || overlay.isOpen) return;
      const now = performance.now();
      if (now - lastHoverCheck < 70) return;
      if (rig.pointers.size > 0) return;
      lastHoverCheck = now;
      const hit = pick(e.clientX, e.clientY);
      if (hit) {
        const ud = hit.object.userData;
        setHover({ kind: ud.kind, index: ud.index });
      } else {
        setHover(null);
      }
    });
    app.canvas.addEventListener('pointerleave', () => setHover(null));

    document.getElementById('scene').addEventListener('webglcontextlost', () => {
      hud.toast('图形上下文丢失，请刷新页面');
    });

    window.XMAS.app = {
      app,
      env,
      tree,
      orn,
      rig,
      slides,
      overlay,
      store,
      audio,
      setHover,
      startIntro,
      reloadTextures() {
        for (let i = 0; i < slides.count(); i++) orn.setTexture(i, slides.texture(i));
      }
    };

    initData();
  }

  async function initData() {
    const btn = document.getElementById('enterBtn');
    try {
      await store.init();
      await slides.init(app.renderer, store, orn);
      overlay.init(slides);
      hud.init({
        audio,
        store,
        slides,
        onEnter: startIntro,
        onReplay: () => {
          if (overlay.isOpen) overlay.close();
          rig.snapTo(-0.36, 1.6, 10.7);
          startIntro();
        }
      });

      const prefs = (await store.getPrefs()) || {};
      if (prefs.music === false) audio.musicOn = false;
      if (prefs.sfx === false) audio.sfxOn = false;
      hud.syncAudio(audio);
    } catch (err) {
      // 数据层异常也要让人进得去场景：提示原因，按钮保持可用
      if (btn) btn.disabled = false;
      if (hud && hud.toast) hud.toast('照片数据没能载入，本次先看默认场景');
      if (window.console) console.error('[xmas] initData failed', err);
    }

    if (btn) btn.disabled = false;

    if (SHOT) {
      applyShot();
    } else if (params.get('skip') === '1') {
      document.getElementById('entry').classList.add('is-gone', 'is-leaving');
      document.body.classList.add('is-started');
      document.getElementById('hud').classList.add('is-shown');
      tree.setStarScale(1);
      tree.setReveal(1);
      orn.setEntrance(1);
      rig.snapTo(0, 1.55, 9);
    } else {
      // 首屏：树体已成型但未点亮，相机略微远景
      tree.setStarScale(0.001);
      tree.setReveal(0);
      orn.setEntrance(0);
      app.renderer.toneMappingExposure = 0.5;
    }

    app.start();

    // 允许自动化测试直接驱动
    if (params.get('diag') === '1') {
      const report = () => {
        const c = document.getElementById('scene');
        document.documentElement.dataset.diag = JSON.stringify({
          ready: !!window.__xmasReady,
          errors: window.__errors || [],
          canvas: c ? [c.width, c.height] : null,
          calls: app.renderer.info.render.calls,
          tris: app.renderer.info.render.triangles,
          pickables: orn.pickables.length + tree.pickables.length,
          fps: Math.round(app.fps),
          quality: app.qualityLevel,
          body: document.body.className
        });
      };
      setTimeout(report, 2600);
      setTimeout(report, 6000);
    }
    window.XMAS.debug = {
      app,
      rig,
      tree,
      orn,
      env,
      openPhoto: (i) => overlay.openPhoto(i),
      openGreeting: () => overlay.openGreeting(),
      close: () => {
        overlay.close();
        overlay.closeGreeting();
      },
      skipIntro: () => {
        if (intro.active) {
          intro.active = false;
          tree.setStarScale(1);
          tree.setReveal(1);
          orn.setEntrance(1);
          app.renderer.toneMappingExposure = 1.05;
          rig.snapTo(0, 1.55, 9);
        }
      },
      pose: (theta, phi, radius) => rig.snapTo(theta, phi, radius),
      pickAt: (x, y) => {
        const h = pick(x, y);
        return h ? { kind: h.object.userData.kind, index: h.object.userData.index } : null;
      },
      state: () => ({
        ready: !!window.__xmasReady,
        quality: app.qualityLevel,
        fps: Math.round(app.fps),
        camera: rig.getState(),
        slides: slides.slots.map((s) => ({ custom: !!s.dataUrl, caption: slides.caption(s.index) })),
        storage: store.mode,
        audio: { music: audio.musicOn, sfx: audio.sfxOn, started: audio.started, source: audio.source },
        hover
      })
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();