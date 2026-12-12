/* 树体：核心锥、实例化松针簇、螺旋灯串、缎带、树顶星、礼物。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;

  const TREE_H = 3.45;
  const BASE_R = 1.15;
  /* 星体基准缩放 0.90；光晕/光芒同比收一档，保持“亮而不糊” */
  const STAR_SCALE = 0.9;

  function radiusAt(h) {
    const t = U.clamp(h / TREE_H, 0, 1);
    return Math.max(0.02, BASE_R * Math.pow(1 - t, 0.9));
  }

  /* 三片交叉面片，作为一簇松针 */
  function sprigGeometry() {
    const w = 0.42;
    const h = 0.26;
    const pos = [];
    const nor = [];
    const uv = [];
    const idx = [];
    const corners = [
      [-w / 2, 0],
      [w / 2, 0],
      [w / 2, h],
      [-w / 2, h]
    ];
    const uvs = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ];
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const base = k * 4;
      for (let i = 0; i < 4; i++) {
        const x = corners[i][0];
        const y = corners[i][1];
        pos.push(x * ca, y, x * sa);
        nor.push(-sa * 0, 0, 0);
        uv.push(uvs[i][0], uvs[i][1]);
      }
      // 法线朝外，便于受光；
      for (let i = base; i < base + 4; i++) {
        nor[i * 3] = -sa;
        nor[i * 3 + 1] = 0.25;
        nor[i * 3 + 2] = ca;
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      idx.push(base + 2, base + 1, base, base + 3, base + 2, base);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.normalizeNormals();
    return g;
  }

  function buildGift(scene, size, pos, rot, colors) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(size, size * 0.78, size * 0.92),
      new THREE.MeshStandardMaterial({ color: colors.body, roughness: 0.62, metalness: 0.05 })
    );
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: colors.ribbon,
      roughness: 0.35,
      metalness: colors.metal || 0.2,
      side: THREE.DoubleSide
    });
    const rw = size * 0.13;
    const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(rw, size * 0.8, size * 0.94), ribbonMat);
    ribbonA.position.y = 0.005;
    g.add(ribbonA);
    const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(size * 1.01, size * 0.8, rw), ribbonMat);
    ribbonB.position.y = 0.005;
    g.add(ribbonB);
    // 蝴蝶结：两个小环
    const bowGeo = new THREE.TorusGeometry(size * 0.1, size * 0.028, 6, 14);
    const bow1 = new THREE.Mesh(bowGeo, ribbonMat);
    bow1.position.set(-size * 0.1, size * 0.42, 0);
    bow1.rotation.set(Math.PI / 2, 0, -0.5);
    bow1.scale.set(1.5, 1, 1);
    const bow2 = bow1.clone();
    bow2.position.x = size * 0.1;
    bow2.rotation.z = 0.5;
    g.add(bow1, bow2);
    g.position.copy(pos);
    g.rotation.y = rot;
    scene.add(g);
    return g;
  }

  function buildTree(scene, renderer, env) {
    const group = new THREE.Group();
    group.name = 'tree';
    scene.add(group);
    const rng = U.rng(1225);

    /* ---- 光照 ---- */
    const key = new THREE.DirectionalLight(0xffcf9a, 2.15);
    key.position.set(4.2, 7.5, 5.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 26;
    key.shadow.camera.left = -5;
    key.shadow.camera.right = 5;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -2.5;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 2.5;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x8fb7e8, 1.35);
    rim.position.set(-6, 4.2, -5.5);
    scene.add(rim);

    const hemi = new THREE.HemisphereLight(0x5b7fb0, 0x1b2a3d, 0.7);
    scene.add(hemi);

    const under = new THREE.PointLight(0xffb066, 1.5, 5.5, 2);
    under.position.set(0.3, 0.35, 1.1);
    scene.add(under);

    /* ---- 树干与核心锥 ---- */
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.14, 0.75, 10),
      new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.95 })
    );
    trunk.position.y = 0.34;
    trunk.castShadow = true;
    group.add(trunk);

    const profile = [];
    for (let i = 0; i <= 26; i++) {
      const h = (i / 26) * (TREE_H - 0.03);
      profile.push(new THREE.Vector2(radiusAt(h) * 0.82, h + 0.05));
    }
    const core = new THREE.Mesh(
      new THREE.LatheGeometry(profile, 56),
      new THREE.MeshStandardMaterial({
        color: 0x16332a,
        roughness: 0.92,
        metalness: 0,
        flatShading: false
      })
    );
    core.castShadow = false;
    core.receiveShadow = true;
    group.add(core);

    /* 影子壳体：平滑锥面参与投影，让树影轮廓干净、不碎裂（自身不渲染） */
    const shadowProfile = [];
    for (let i = 0; i <= 20; i++) {
      const h = 0.22 + (i / 20) * (TREE_H - 0.5);
      shadowProfile.push(new THREE.Vector2(radiusAt(h) * 0.985, h));
    }
    const shadowProxy = new THREE.Mesh(
      new THREE.LatheGeometry(shadowProfile, 40),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    shadowProxy.castShadow = true;
    group.add(shadowProxy);

    /* 接地柔影：与土丘同形的球冠贴片，顶部深、边缘透明，坐实树根不浮空 */
    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = 4;
    aoCanvas.height = 64;
    const actx = aoCanvas.getContext('2d');
    const aog = actx.createLinearGradient(0, 0, 0, 64);
    aog.addColorStop(0, 'rgba(7,12,19,0.55)');
    aog.addColorStop(0.55, 'rgba(7,12,19,0.26)');
    aog.addColorStop(1, 'rgba(7,12,19,0)');
    actx.fillStyle = aog;
    actx.fillRect(0, 0, 4, 64);
    const aoTex = new THREE.CanvasTexture(aoCanvas);
    const ao = new THREE.Mesh(
      new THREE.SphereGeometry(1.47, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false })
    );
    ao.scale.set(1, 0.222, 1);
    ao.position.y = -0.018;
    group.add(ao);

    /* ---- 松针簇 ---- */
    const needleTex = U.needleTexture(renderer);
    const tuftMat = new THREE.MeshStandardMaterial({
      map: needleTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0,
      color: 0xffffff
    });
    const TUFT_COUNT = 640;
    const tufts = new THREE.InstancedMesh(sprigGeometry(), tuftMat, TUFT_COUNT);
    tufts.castShadow = false;   /* 松针逐簇投影会碎，改用下方影子壳体 */
    tufts.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    for (let i = 0; i < TUFT_COUNT; i++) {
      const t = Math.pow(rng(), 1.22);
      const h = 0.16 + t * (TREE_H - 0.28);
      const a = i * 2.399963 + U.range(rng, -0.10, 0.10);
      const s = U.range(rng, 0.70, 1.14) * (1.0 - t * 0.16);
      const sy = s * U.range(rng, 0.92, 1.06);
      /* 修剪：按簇长回算落点，让针尖贴住锥面略内收，轮廓不再“炸毛” */
      const reach = 0.26 * sy;
      const r = Math.max(radiusAt(h) * 0.42, radiusAt(h) * 0.91 - reach * U.range(rng, 1.0, 1.15));
      const y = h + U.range(rng, -0.03, 0.03);
      dummy.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      dir.set(Math.sin(a), -U.range(rng, 0.32, 0.72), Math.cos(a)).normalize();
      q.setFromUnitVectors(up, dir);
      dummy.quaternion.copy(q);
      dummy.rotateY(rng() * Math.PI * 2);
      dummy.scale.set(s, sy, s);
      dummy.updateMatrix();
      tufts.setMatrixAt(i, dummy.matrix);
      const shade = U.range(rng, 0.55, 1.0);
      color.setRGB(0.5 * shade + 0.06, 0.86 * shade + 0.08, 0.62 * shade + 0.06);
      tufts.setColorAt(i, color);
    }
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    group.add(tufts);

    /* ---- 白雪点缀 ---- */
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = [];
    for (let i = 0; i < 260; i++) {
      const t = Math.pow(rng(), 1.2);
      const h = 0.2 + t * (TREE_H - 0.35);
      const a = rng() * Math.PI * 2;
      const r = radiusAt(h) * U.range(rng, 0.7, 1.02);
      dustPos.push(Math.sin(a) * r, h + 0.02, Math.cos(a) * r);
    }
    dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xdce9ff,
        size: 0.035,
        map: U.textureFromCanvas(
          U.radialTexture(32, 'rgba(255,255,255,ALPHA)', 'rgba(255,255,255,ALPHA)', 2),
          renderer
        ),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending
      })
    );
    group.add(dust);

    /* ---- 灯串 ---- */
    const BULBS_PER_STRAND = 42;
    const STRANDS = 3;
    const bulbCount = BULBS_PER_STRAND * STRANDS;
    const bPos = [];
    const bPhase = [];
    const bY = [];
    for (let s = 0; s < STRANDS; s++) {
      for (let i = 0; i < BULBS_PER_STRAND; i++) {
        const t = i / (BULBS_PER_STRAND - 1);
        const h = 0.26 + t * 2.95;
        const a = s * 2.1 + t * Math.PI * 2 * 2.05;
        const r = radiusAt(h) * 0.99 + 0.03;
        bPos.push(Math.sin(a) * r, h, Math.cos(a) * r);
        bPhase.push(t * 5.2 + s * 1.7);
        bY.push(h / TREE_H);
      }
    }
    const bulbGeo = new THREE.BufferGeometry();
    bulbGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
    bulbGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(bPhase, 1));
    bulbGeo.setAttribute('aY', new THREE.Float32BufferAttribute(bY, 1));
    const bulbMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 1 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aY;
        uniform float uTime;
        uniform float uReveal;
        uniform float uPixelRatio;
        varying float vA;
        void main() {
          vec3 p = position;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float size = 5.2 * uPixelRatio * (240.0 / max(-mv.z, 0.1)) * 0.42;
          gl_PointSize = min(size, 64.0);
          float wave = 0.72 + 0.34 * sin(uTime * 1.4 - aPhase);
          float reveal = smoothstep(aY - 0.06, aY + 0.04, uReveal * 1.04);
          vA = wave * reveal;
        }
      `,
      fragmentShader: `
        varying float vA;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.0, d);
          a = pow(a, 2.0);
          vec3 col = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.88, 0.68), a);
          gl_FragColor = vec4(col * a * vA, a * vA);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const bulbGlow = new THREE.Points(bulbGeo, bulbMat);
    bulbGlow.frustumCulled = false;
    group.add(bulbGlow);

    const bulbCoreGeo = new THREE.SphereGeometry(0.021, 6, 5);
    const bulbCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe0ae, toneMapped: false });
    const bulbCores = new THREE.InstancedMesh(bulbCoreGeo, bulbCoreMat, bulbCount);
    for (let i = 0; i < bulbCount; i++) {
      dummy.position.set(bPos[i * 3], bPos[i * 3 + 1], bPos[i * 3 + 2]);
      dummy.quaternion.identity();
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bulbCores.setMatrixAt(i, dummy.matrix);
    }
    bulbCores.instanceMatrix.needsUpdate = true;
    group.add(bulbCores);

    /* ---- 缎带 ---- */
    function ribbonCurve(turns, y0, y1, phase, extra) {
      const pts = [];
      const n = 90;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const h = y0 + (y1 - y0) * t;
        const a = phase + t * Math.PI * 2 * turns;
        const r = radiusAt(h) * 1.02 + 0.012;
        pts.push(new THREE.Vector3(Math.sin(a) * r, h, Math.cos(a) * r));
      }
      return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
    }
    const velvet = new THREE.Mesh(
      U.stripGeometry(ribbonCurve(2.05, 0.3, 3.0, 0.9), 0.115, 220, 0.5),
      new THREE.MeshStandardMaterial({
        color: 0x8e2130,
        roughness: 0.58,
        metalness: 0.04,
        side: THREE.DoubleSide
      })
    );
    velvet.castShadow = true;
    group.add(velvet);

    const gold = new THREE.Mesh(
      U.stripGeometry(ribbonCurve(1.75, 0.26, 2.92, 3.4), 0.062, 200, 0.35),
      new THREE.MeshStandardMaterial({
        color: 0xd8b06a,
        roughness: 0.28,
        metalness: 0.85,
        side: THREE.DoubleSide
      })
    );
    group.add(gold);

    /* ---- 树顶星 ---- */
    const starGroup = new THREE.Group();
    const starPos = new THREE.Vector3(0, TREE_H + 0.3, 0);
    starGroup.position.copy(starPos);
    group.add(starGroup);

    const shape = new THREE.Shape();
    const outerR = 0.34;
    const innerR = 0.145;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      /* 从正上方起笔：第一个外尖点朝 +Y，星尖竖直朝上 */
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const starGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 3,
      curveSegments: 4
    });
    starGeo.center();
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: 0xffb066,
      emissiveIntensity: 1.0,
      metalness: 0.55,
      roughness: 0.38
    });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    starMesh.castShadow = true;
    starGroup.add(starMesh);

    const starGlow = new THREE.Group();
    starGroup.add(starGlow);
    const glowCore = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: U.glowTexture(128, '255,248,220'),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
    glowCore.scale.setScalar(1.15);
    const glowWarm = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: U.glowTexture(256, '255,180,90'),
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
    glowWarm.scale.setScalar(2.4);
    const rays = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: U.rayTexture(256, renderer),
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        rotation: 0.2
      })
    );
    rays.scale.setScalar(3.1);
    const rays2 = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: U.rayTexture(256, renderer),
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    );
    rays2.scale.setScalar(2.2);
    rays2.material.rotation = Math.PI / 4;
    starGlow.add(glowCore, glowWarm, rays, rays2);

    const starLight = new THREE.PointLight(0xffe6bd, 1.9, 5.2, 2);
    starLight.position.copy(starPos);
    group.add(starLight);

    /* ---- 礼物 ---- */
    const gifts = [];
    gifts.push(
      buildGift(scene, 0.5, new THREE.Vector3(1.32, 0.2, 0.72), -0.35, { body: 0x7c1c2b, ribbon: 0xd8b06a, metal: 0.7 })
    );
    gifts.push(
      buildGift(scene, 0.4, new THREE.Vector3(-1.28, 0.16, 0.86), 0.45, { body: 0x1f4a44, ribbon: 0xe8d2a4, metal: 0.3 })
    );
    gifts.push(
      buildGift(scene, 0.34, new THREE.Vector3(-0.62, 0.13, 1.42), 0.9, { body: 0xd8b06a, ribbon: 0x7c1c2b, metal: 0.6 })
    );

    const pickables = [];
    starMesh.userData = { kind: 'star' };
    pickables.push(starMesh);
    gifts.forEach((g, i) => {
      g.traverse((o) => {
        if (o.isMesh) {
          o.userData = { kind: 'gift', index: i };
          pickables.push(o);
        }
      });
    });

    const state = {
      reveal: 1,
      starScale: 1
    };

    return {
      group,
      starMesh,
      starGroup,
      starPos,
      starLight,
      gifts,
      pickables,
      radiusAt,
      height: TREE_H,
      get cleared() {
        return state.cleared || 0;
      },
      update(t, dt, camera) {
        const breath = 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 4.2 - Math.PI / 2);
        const micro = Math.sin(t * 0.37) * 0.04 + Math.sin(t * 0.19 + 2.1) * 0.02;
        const k = 0.72 + 0.28 * breath + micro * 0.2;
        /* 星永远正面朝镜头：整组对齐相机朝向。父级（树）没有旋转，
           所以直接拷贝相机四元数即可；星不再左右摇摆 */
        if (camera) starGroup.quaternion.copy(camera.quaternion);
        glowCore.material.opacity = 0.42 + 0.3 * breath;
        glowWarm.material.opacity = 0.2 + 0.26 * breath;
        rays.material.opacity = 0.22 + 0.28 * breath;
        rays2.material.opacity = 0.1 + 0.16 * (1 - breath);
        const pulse = 1 + 0.07 * breath;
        glowCore.scale.setScalar(1.05 * pulse * STAR_SCALE);
        glowWarm.scale.setScalar(2.15 * (0.95 + 0.1 * breath) * STAR_SCALE);
        rays.scale.setScalar(2.85 * (0.97 + 0.08 * breath) * STAR_SCALE);
        rays.material.rotation += dt * 0.03;
        rays2.material.rotation -= dt * 0.05;
        starLight.intensity = 0.92 + 0.32 * breath;
        starMesh.scale.setScalar(state.starScale * STAR_SCALE * (0.98 + 0.02 * k));
        bulbMat.uniforms.uTime.value = t;
        bulbMat.uniforms.uReveal.value = state.reveal;
        under.intensity = 1.3 + 0.35 * Math.sin(t * 0.9);
        // 礼物轻微呼吸式的暖光
        gifts.forEach((g, i) => {
          g.rotation.z = Math.sin(t * 0.4 + i * 1.7) * 0.004;
        });
      },
      setReveal(v) {
        state.reveal = v;
        bulbMat.uniforms.uReveal.value = v;
      },
      setStarScale(s) {
        state.starScale = s;
        starMesh.scale.setScalar(s * STAR_SCALE);
      },
      /* 相框周围让出空间：角度/高度窗口内的松针缩小并向内收，
         边缘用 smoothstep 做软过渡，避免出现一圈生硬的洞 */
      clearNearFrames(layout) {
        const m = new THREE.Matrix4();
        const p = new THREE.Vector3();
        const q = new THREE.Quaternion();
        const s3 = new THREE.Vector3();
        let touched = 0;
        for (let i = 0; i < TUFT_COUNT; i++) {
          tufts.getMatrixAt(i, m);
          m.decompose(p, q, s3);
          const a = Math.atan2(p.x, p.z);
          let w = 0;
          for (let k = 0; k < layout.length; k++) {
            const c = layout[k];
            const ca = (c.a * Math.PI) / 180;
            const dA = Math.abs(Math.atan2(Math.sin(a - ca), Math.cos(a - ca)));
            const dh = Math.abs(p.y - c.h);
            const wa = 1 - U.smoothstep(0.16, 0.32, dA);
            const wh = 1 - U.smoothstep(0.18, 0.36, dh);
            w = Math.max(w, wa * wh);
          }
          if (w <= 0.001) continue;
          s3.multiplyScalar(1 - 0.3 * w);
          p.x *= 1 - 0.12 * w;
          p.z *= 1 - 0.12 * w;
          m.compose(p, q, s3);
          tufts.setMatrixAt(i, m);
          touched++;
        }
        tufts.instanceMatrix.needsUpdate = true;
        state.cleared = touched;
        return touched;
      },
      setPixelRatio(p) {
        bulbMat.uniforms.uPixelRatio.value = p;
      }
    };
  }

  window.XMAS.Tree = { build: buildTree, radiusAt };
})();