/* 流星：单颗 8–15 秒一次，90–150 秒一次小流星雨。
   用 Sprite + 拖尾渐变贴图，始终朝向镜头；additive 叠加，不参与雾。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';

  const POOL = 12;

  function makeTrailTexture() {
    const w = 128;
    const h = 12;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0.0, 'rgba(150,190,255,0)');
    grad.addColorStop(0.55, 'rgba(185,215,255,0.10)');
    grad.addColorStop(0.86, 'rgba(215,235,255,0.55)');
    grad.addColorStop(0.965, 'rgba(255,255,255,0.98)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  function build(scene, opts) {
    opts = opts || {};
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let enabled = !opts.disabled && !reduced;

    const group = new THREE.Group();
    group.name = 'meteors';
    scene.add(group);

    const tex = makeTrailTexture();
    const pool = [];
    for (let i = 0; i < POOL; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        opacity: 0
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 8;
      group.add(sprite);
      pool.push({
        sprite,
        alive: false,
        t: 0,
        life: 1,
        vel: new THREE.Vector3(),
        len: 1,
        width: 0.07
      });
    }

    let nextSingle = 6 + Math.random() * 3;
    let nextShower = 90 + Math.random() * 60;
    let pending = 0;
    let pendingTimer = 0;
    let lastCam = null;
    const camDir = new THREE.Vector3();

    function launchOne(scale) {
      const free = pool.find((o) => !o.alive);
      if (!free) return;
      /* 在镜头正前方的天空弧内出现，避免背对镜头看不见 */
      let az0 = 0;
      if (lastCam) {
        lastCam.getWorldDirection(camDir);
        az0 = Math.atan2(camDir.x, camDir.z);
      }
      const az = az0 + (Math.random() - 0.5) * 2.8;
      const alt = 0.3 + Math.random() * 0.3; /* 仰角 17–34 度 */
      const r = 13 + Math.random() * 8;
      const ch = Math.cos(alt);
      free.sprite.position.set(
        Math.sin(az) * ch * r,
        Math.sin(alt) * r * 0.92,
        Math.cos(az) * ch * r
      );

      /* 沿切线方向斜掠向下 */
      const side = Math.random() > 0.5 ? 1 : -1;
      free.vel
        .set(Math.cos(az) * side * 0.55, -0.9, -Math.sin(az) * side * 0.55)
        .normalize()
        .multiplyScalar((11 + Math.random() * 7) * scale);

      free.alive = true;
      free.t = 0;
      free.life = 0.85 + Math.random() * 0.45;
      free.len = (1.1 + Math.random() * 1.3) * scale;
      free.width = 0.05 + Math.random() * 0.045;
      free.sprite.visible = true;
      free.sprite.material.opacity = 0;
    }

    function update(dt, camera) {
      if (!enabled || !camera) return;
      lastCam = camera;

      if (pending > 0) {
        pendingTimer -= dt;
        if (pendingTimer <= 0) {
          launchOne(0.85 + Math.random() * 0.25);
          pending--;
          pendingTimer = 0.14 + Math.random() * 0.18;
        }
      } else {
        nextSingle -= dt;
        nextShower -= dt;
        if (nextShower <= 0) {
          nextShower = 90 + Math.random() * 60;
          pending = 6 + Math.floor(Math.random() * 5);
          pendingTimer = 0;
        } else if (nextSingle <= 0) {
          nextSingle = 8 + Math.random() * 7;
          launchOne(1);
        }
      }

      for (let i = 0; i < pool.length; i++) {
        const o = pool[i];
        if (!o.alive) continue;
        o.t += dt;
        if (o.t >= o.life) {
          o.alive = false;
          o.sprite.visible = false;
          continue;
        }
        o.sprite.position.addScaledVector(o.vel, dt);

        /* 在屏幕上把拖尾对准运动方向 */
        const p0 = o.sprite.position;
        const a = p0.clone().project(camera);
        const b = p0.clone().addScaledVector(o.vel, 0.28).project(camera);
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        o.sprite.material.rotation = ang;
        o.sprite.scale.set(o.len, o.width, 1);

        const k = o.t / o.life;
        const fadeIn = Math.min(1, k / 0.16);
        const fadeOut = Math.min(1, (1 - k) / 0.42);
        o.sprite.material.opacity = Math.max(0, Math.min(fadeIn, fadeOut)) * 0.95;
      }
    }

    return {
      group,
      update,
      /* 测试用：立刻放 n 颗 */
      forceSpawn(n) {
        for (let i = 0; i < (n || 1); i++) launchOne(1);
      },
      setEnabled(b) {
        enabled = !!b;
        if (!enabled) {
          pending = 0;
          for (const o of pool) {
            o.alive = false;
            o.sprite.visible = false;
          }
        }
      },
      get enabled() {
        return enabled;
      }
    };
  }

  window.XMAS.Meteors = { build };
})();