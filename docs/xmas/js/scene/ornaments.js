/* 装饰：9 个照片吊牌 + 6 个玻璃球；拾取、悬停、摆动、入场。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;

  /* 方位角(度)、高度、尺寸 —— 手工编排，避免对称 */
  const FRAME_LAYOUT = [
    { a: 0, h: 1.86, s: 0.36 },
    { a: 48, h: 2.3, s: 0.32 },
    { a: -52, h: 2.42, s: 0.3 },
    { a: 96, h: 2.02, s: 0.34 },
    { a: -104, h: 1.62, s: 0.3 },
    { a: 150, h: 2.62, s: 0.28 },
    { a: -146, h: 1.22, s: 0.32 },
    { a: 36, h: 1.1, s: 0.3 }
  ];

  const BAUBLE_LAYOUT = [
    { a: 20, h: 2.72, s: 0.115, c: 0xd8b06a, metal: 0.95, rough: 0.12 },
    { a: -20, h: 2.1, s: 0.135, c: 0x8e2130, metal: 0.75, rough: 0.16 },
    { a: 70, h: 1.52, s: 0.125, c: 0x2f6f63, metal: 0.6, rough: 0.2 },
    { a: -84, h: 2.48, s: 0.105, c: 0xeae2d2, metal: 0.35, rough: 0.28 },
    { a: -40, h: 0.95, s: 0.145, c: 0xc98f6a, metal: 0.9, rough: 0.14 },
    { a: 118, h: 1.95, s: 0.12, c: 0xe8cfa0, metal: 0.85, rough: 0.18 }
  ];

  function buildOrnaments(scene, renderer, tree) {
    const group = new THREE.Group();
    group.name = 'ornaments';
    scene.add(group);
    const rng = U.rng(4812);

    const goldMat = () =>
      new THREE.MeshStandardMaterial({
        color: 0xd8a862,
        metalness: 0.72,
        roughness: 0.38,
        envMapIntensity: 1.25
      });

    const glassSheen = (() => {
      const c = U.canvas(128, 160);
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 128, 160);
      g.addColorStop(0, 'rgba(255,255,255,0.5)');
      g.addColorStop(0.28, 'rgba(255,255,255,0.04)');
      g.addColorStop(0.55, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,0.16)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 160);
      const t = U.textureFromCanvas(c, renderer);
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      return t;
    })();

    const frames = [];
    const baubles = [];
    const pickables = [];

    FRAME_LAYOUT.forEach((cfg, i) => {
      const w = cfg.s;
      const h = cfg.s * 1.25;
      const border = Math.max(0.016, cfg.s * 0.075);
      const a = (cfg.a * Math.PI) / 180;
      const r = tree.radiusAt(cfg.h) + 0.06;

      const pivot = new THREE.Group();
      pivot.position.set(Math.sin(a) * r, cfg.h + h / 2 + 0.07, Math.cos(a) * r);
      pivot.rotation.y = a;
      group.add(pivot);

      const holder = new THREE.Group();
      holder.position.y = -(h / 2 + 0.07);
      pivot.add(holder);

      // 吊绳
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.07, 5),
        new THREE.MeshStandardMaterial({ color: 0xd8b06a, metalness: 0.8, roughness: 0.3 })
      );
      cord.position.y = 0.035;
      holder.add(cord);

      const frame = new THREE.Group();
      frame.rotation.x = -0.055;
      holder.add(frame);

      const shape = U.roundedRectShape(w, h, Math.min(w, h) * 0.06);
      shape.holes.push(U.roundedRectPath(w - border * 2, h - border * 2, Math.min(w, h) * 0.035));
      const frameGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.03,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
        curveSegments: 4
      });
      frameGeo.translate(0, 0, -0.015);
      const fMat = goldMat();
      const frameMesh = new THREE.Mesh(frameGeo, fMat);
      frameMesh.castShadow = true;
      frameMesh.userData = { kind: 'photo', index: i };
      pickables.push(frameMesh);
      frame.add(frameMesh);

      const back = new THREE.Mesh(
        new THREE.BoxGeometry(w - border * 1.4, h - border * 1.4, 0.022),
        new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.7, metalness: 0.2 })
      );
      back.position.z = -0.02;
      frame.add(back);

      const tex = XMAS.Photos.texture(i, renderer);
      const photoMat = new THREE.MeshBasicMaterial({
        map: tex,
        toneMapped: false,
        color: 0xf4f1ea
      });
      const photo = new THREE.Mesh(new THREE.PlaneGeometry(w - border * 2, h - border * 2), photoMat);
      photo.position.z = 0.017;
      photo.userData = { kind: 'photo', index: i };
      pickables.push(photo);
      frame.add(photo);

      const sheen = new THREE.Mesh(
        new THREE.PlaneGeometry(w - border * 2, h - border * 2),
        new THREE.MeshBasicMaterial({
          map: glassSheen,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      sheen.position.z = 0.019;
      frame.add(sheen);

      // 顶环
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 12), goldMat());
      ring.position.y = h / 2 + 0.012;
      ring.rotation.x = Math.PI / 2;
      holder.add(ring);

      frames.push({
        index: i,
        pivot,
        holder,
        frame,
        photo,
        photoMat,
        fMat,
        cfg,
        phase: rng() * Math.PI * 2,
        speed: U.range(rng, 0.5, 0.85),
        yaw: a,
        baseY: cfg.h,
        entrance: 0,
        scale: 1,
        hover: 0
      });
    });

    BAUBLE_LAYOUT.forEach((cfg, i) => {
      const a = (cfg.a * Math.PI) / 180;
      const r = tree.radiusAt(cfg.h) + 0.06;
      const pivot = new THREE.Group();
      pivot.position.set(Math.sin(a) * r, cfg.h + 0.16, Math.cos(a) * r);
      pivot.rotation.y = a;
      group.add(pivot);

      const holder = new THREE.Group();
      holder.position.y = -0.16;
      pivot.add(holder);

      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0035, 0.0035, 0.1, 5),
        new THREE.MeshStandardMaterial({ color: 0xb99a63, metalness: 0.6, roughness: 0.4 })
      );
      cord.position.y = 0.1;
      holder.add(cord);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.022, 0.028, 8),
        goldMat()
      );
      cap.position.y = 0.042;
      holder.add(cap);

      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(cfg.s, 28, 20),
        new THREE.MeshStandardMaterial({
          color: cfg.c,
          metalness: cfg.metal,
          roughness: cfg.rough,
          envMapIntensity: 1.6
        })
      );
      ball.userData = { kind: 'bauble', index: i };
      pickables.push(ball);
      holder.add(ball);

      baubles.push({
        index: i,
        pivot,
        holder,
        ball,
        cfg,
        phase: rng() * Math.PI * 2,
        speed: U.range(rng, 0.6, 1.1),
        entrance: 0,
        hover: 0
      });
    });

    /* 悬停光晕：单实例，跟着当前悬停对象走 */
    const hoverGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: U.glowTexture(128, '255,200,130'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
    hoverGlow.visible = false;
    group.add(hoverGlow);

    let hoverTarget = null;
    let activeIndex = -1;
    let entranceProgress = 1;

    return {
      group,
      frames,
      baubles,
      pickables,
      setTexture(i, tex) {
        const f = frames[i];
        if (!f) return;
        f.photoMat.map = tex;
        f.photoMat.needsUpdate = true;
      },
      getFrame(i) {
        return frames[i];
      },
      setHover(target) {
        hoverTarget = target;
        if (target) {
          const d = target.kind === 'photo' ? frames[target.index] : baubles[target.index];
          if (d) {
            const p = new THREE.Vector3();
            d.ball ? d.ball.getWorldPosition(p) : d.frame.getWorldPosition(p);
            hoverGlow.position.copy(p);
            hoverGlow.scale.setScalar(target.kind === 'photo' ? frames[target.index].cfg.s * 2.6 : 0.55);
          }
        }
      },
      setActive(i) {
        activeIndex = i;
      },
      setEntrance(p) {
        entranceProgress = U.clamp(p, 0, 1);
      },
      update(t, dt) {
        frames.forEach((f, i) => {
          // 入场：错峰弹出
          const delay = 0.12 + i * 0.055;
          const local = U.clamp((entranceProgress - delay) / 0.28, 0, 1);
          const scale = local <= 0 ? 0.001 : U.easeOutBack(local, 1.4);
          f.pivot.scale.setScalar(scale);
          f.pivot.visible = local > 0;

          const sway = Math.sin(t * f.speed + f.phase);
          f.pivot.rotation.z = sway * 0.028;
          f.pivot.rotation.x = Math.cos(t * f.speed * 0.7 + f.phase) * 0.012;
          f.holder.rotation.y = Math.sin(t * 0.35 + f.phase) * 0.035;

          const hover = hoverTarget && hoverTarget.kind === 'photo' && hoverTarget.index === i;
          const active = activeIndex === i;
          const target = hover || active ? 1 : 0;
          f.hover = U.damp(f.hover, target, 10, dt);
          f.frame.scale.setScalar(1 + f.hover * 0.05);
          f.fMat.emissive.setRGB(f.hover * 0.22, f.hover * 0.14, f.hover * 0.05);
          f.photoMat.color.setScalar(0.94 + f.hover * 0.1 + (active ? 0.02 : 0));
        });

        baubles.forEach((b) => {
          const delay = 0.1 + (b.index % 6) * 0.05;
          const local = U.clamp((entranceProgress - delay) / 0.25, 0, 1);
          b.pivot.scale.setScalar(local <= 0 ? 0.001 : U.easeOutBack(local, 1.2));
          b.pivot.visible = local > 0;
          const sway = Math.sin(t * b.speed + b.phase);
          b.pivot.rotation.z = sway * 0.035;
          b.holder.rotation.x = Math.cos(t * b.speed * 0.8 + b.phase) * 0.02;
          const hover = hoverTarget && hoverTarget.kind === 'bauble' && hoverTarget.index === b.index;
          b.hover = U.damp(b.hover, hover ? 1 : 0, 10, dt);
          b.ball.scale.setScalar(1 + b.hover * 0.08);
          b.ball.material.emissive.setRGB(b.hover * 0.16, b.hover * 0.1, b.hover * 0.04);
        });

        if (hoverTarget) {
          const d = hoverTarget.kind === 'photo' ? frames[hoverTarget.index] : baubles[hoverTarget.index];
          if (d) {
            const p = new THREE.Vector3();
            if (d.ball) d.ball.getWorldPosition(p);
            else d.frame.getWorldPosition(p);
            hoverGlow.position.copy(p);
          }
          const targetOpacity = hoverTarget.kind === 'photo' ? 0.42 : 0.3;
          hoverGlow.material.opacity = U.damp(hoverGlow.material.opacity, targetOpacity, 8, dt);
          hoverGlow.visible = true;
        } else {
          hoverGlow.material.opacity = U.damp(hoverGlow.material.opacity, 0, 8, dt);
          hoverGlow.visible = hoverGlow.material.opacity > 0.01;
        }
      },
      getHoverScreen() {
        return null;
      }
    };
  }

  window.XMAS.Ornaments = { build: buildOrnaments, FRAME_LAYOUT };
})();