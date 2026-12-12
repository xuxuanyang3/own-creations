/* 天空、星空、月亮、雪地、远景松林、散景与飘雪。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;

  const SKY_VERT = `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
    }
  `;

  const SKY_FRAG = `
    varying vec3 vDir;
    uniform vec3 uZenith;
    uniform vec3 uHorizon;
    uniform vec3 uHaze;
    uniform vec3 uMoonDir;
    void main() {
      float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.46, 0.92, h), 0.9));
      col = mix(uHaze, col, smoothstep(0.44, 0.62, h));
      float m = max(dot(normalize(vDir), normalize(uMoonDir)), 0.0);
      col += vec3(0.16, 0.21, 0.30) * pow(m, 6.0) * 0.55;
      col += vec3(0.05, 0.07, 0.10) * pow(m, 60.0);
      // 抖动，消除色带
      float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      col += (dither - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const POINT_VERT = `
    attribute float aSize;
    attribute float aPhase;
    attribute vec3 aColor;
    attribute float aAlpha;
    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uScale;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float tw = 0.62 + 0.38 * sin(uTime * 0.9 + aPhase * 6.2831);
      float dist = max(-mv.z, 0.5);
      gl_PointSize = clamp(aSize * uPixelRatio * uScale * (240.0 / dist), 1.0, 54.0) * (0.85 + 0.15 * tw);
      vColor = aColor;
      vAlpha = aAlpha * mix(0.55, 1.0, tw);
    }
  `;

  const POINT_FRAG = `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec2 uv = gl_PointCoord - 0.5;
      float d = length(uv);
      if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.0, d);
      a = pow(a, 2.6);
      gl_FragColor = vec4(vColor * a * vAlpha, a * vAlpha);
    }
  `;

  function makePoints(count, build) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const color = new Float32Array(count * 3);
    const alpha = new Float32Array(count);
    const extra = build({ pos, size, phase, color, alpha, count });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: POINT_VERT,
      fragmentShader: POINT_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uScale: { value: 1 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const points = new THREE.Points(g, mat);
    points.frustumCulled = false;
    points.userData.extra = extra || {};
    return points;
  }

  function buildEnvironment(scene, renderer) {
    const group = new THREE.Group();
    group.name = 'environment';
    scene.add(group);

    const rng = U.rng(20241225);
    const sunDir = new THREE.Vector3(-0.42, 0.3, -0.86).normalize();

    /* ---- 天空穹顶 ---- */
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(0x050c1e) },
        uHorizon: { value: new THREE.Color(0x16344e) },
        uHaze: { value: new THREE.Color(0x24445e) },
        uMoonDir: { value: sunDir }
      }
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(70, 40, 24), skyMat);
    sky.name = 'sky';
    group.add(sky);

    /* ---- 星空 ---- */
    const stars = makePoints(1100, ({ pos, size, phase, color, alpha, count }) => {
      for (let i = 0; i < count; i++) {
        const u = rng();
        const v = rng();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(0.08 + v * 0.9);
        const r = 58;
        pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        pos[i * 3 + 1] = r * Math.cos(phi) * 0.9 + 4;
        pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        size[i] = U.range(rng, 0.9, 3.2);
        phase[i] = rng();
        const warm = rng() > 0.82;
        const c = new THREE.Color(warm ? 0xffe6c0 : 0xdbe7ff);
        color[i * 3] = c.r;
        color[i * 3 + 1] = c.g;
        color[i * 3 + 2] = c.b;
        alpha[i] = U.range(rng, 0.25, 0.85);
      }
    });
    stars.name = 'stars';
    group.add(stars);

    /* ---- 月亮 ---- */
    const moonGroup = new THREE.Group();
    const moonPos = new THREE.Vector3(-13.5, 11.5, -34);
    moonGroup.position.copy(moonPos);
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xf2f6ff, fog: false })
    );
    moonGroup.add(moon);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: U.glowTexture(128, '198,220,255'),
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      })
    );
    halo.scale.setScalar(7.5);
    moonGroup.add(halo);
    const halo2 = halo.clone();
    halo2.material = halo.material.clone();
    halo2.material.opacity = 0.22;
    halo2.scale.setScalar(17);
    moonGroup.add(halo2);
    group.add(moonGroup);

    /* ---- 雪地 ---- */
    const snowTex = (() => {
      const c = U.canvas(512, 512);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#e9f0fb';
      ctx.fillRect(0, 0, 512, 512);
      const r2 = U.rng(77);
      for (let i = 0; i < 900; i++) {
        const x = r2() * 512;
        const y = r2() * 512;
        const r = U.range(r2, 6, 40);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        const cool = r2() > 0.5;
        g.addColorStop(0, cool ? 'rgba(190,210,236,0.16)' : 'rgba(255,255,255,0.2)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = 'rgba(255,255,255,' + U.range(r2, 0.2, 0.9) + ')';
        ctx.fillRect(r2() * 512, r2() * 512, 1.2, 1.2);
      }
      const t = U.textureFromCanvas(c, renderer);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(10, 10);
      return t;
    })();

    const groundGeo = new THREE.PlaneGeometry(100, 100, 140, 140);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const d = Math.hypot(x, z);
      const damp = U.smoothstep(1.6, 6.5, d);
      const n =
        Math.sin(x * 0.32 + 1.3) * Math.cos(z * 0.27) * 0.22 +
        Math.sin(x * 0.11 - z * 0.14) * 0.35 +
        Math.cos(x * 0.06 + z * 0.09) * 0.3;
      pos.setY(i, n * damp * 0.9 + (d > 30 ? (d - 30) * 0.06 : 0));
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({
        color: 0x9fb0c6,
        map: snowTex,
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.35
      })
    );
    ground.receiveShadow = true;
    ground.name = 'ground';
    group.add(ground);

    /* 树下的柔光雪坡，把树干自然接进地面 */
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 40, 22, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xb9c8dd, roughness: 0.9, metalness: 0 })
    );
    mound.scale.set(1, 0.22, 1);
    mound.position.y = -0.02;
    mound.receiveShadow = true;
    group.add(mound);

    /* ---- 远景松林 ---- */
    const pineGeo = new THREE.ConeGeometry(1, 3.2, 7);
    pineGeo.translate(0, 1.6, 0);
    const pineMat = new THREE.MeshBasicMaterial({ color: 0x0a1928, fog: true });
    const pineCount = 42;
    const pines = new THREE.InstancedMesh(pineGeo, pineMat, pineCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pineCount; i++) {
      const a = (i / pineCount) * Math.PI * 2 + U.range(rng, -0.08, 0.08);
      const ring = i % 3;
      const r =
        ring === 0
          ? U.range(rng, 15.5, 19.8)
          : ring === 1
            ? U.range(rng, 21, 28.5)
            : U.range(rng, 29.8, 38.4);
      const s = (ring === 0 ? U.range(rng, 0.9, 1.7) : U.range(rng, 1.2, 2.6)) * 1.1;
      dummy.position.set(Math.sin(a) * r, U.range(rng, 0, 0.4), Math.cos(a) * r);
      dummy.rotation.y = rng() * Math.PI;
      dummy.scale.set(s * U.range(rng, 0.8, 1.2), s, s * U.range(rng, 0.8, 1.2));
      dummy.updateMatrix();
      pines.setMatrixAt(i, dummy.matrix);
    }
    pines.instanceMatrix.needsUpdate = true;
    group.add(pines);

    /* ---- 远处散景灯 ---- */
    const bokeh = makePoints(46, ({ pos, size, phase, color, alpha, count }) => {
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const r = U.range(rng, 9.3, 21.5);
        pos[i * 3] = Math.sin(a) * r;
        pos[i * 3 + 1] = U.range(rng, 0.5, 3.4);
        pos[i * 3 + 2] = Math.cos(a) * r;
        size[i] = U.range(rng, 2.4, 8.5);
        phase[i] = rng();
        const warm = rng() > 0.42;
        const c = new THREE.Color(warm ? 0xffb469 : 0x9fc4ee);
        color[i * 3] = c.r;
        color[i * 3 + 1] = c.g;
        color[i * 3 + 2] = c.b;
        alpha[i] = U.range(rng, 0.05, 0.22);
      }
    });
    bokeh.material.uniforms.uScale.value = 2.2;
    bokeh.name = 'bokeh';
    group.add(bokeh);

    /* ---- 飘雪：两层 ---- */
    function makeSnow(count, spread, height, sizeRange, speedRange, opacity) {
      const g = new THREE.BufferGeometry();
      const p = new Float32Array(count * 3);
      const spd = new Float32Array(count);
      const ph = new Float32Array(count);
      const sz = new Float32Array(count);
      const r2 = U.rng(count * 13 + 5);
      for (let i = 0; i < count; i++) {
        p[i * 3] = U.range(r2, -spread, spread);
        p[i * 3 + 1] = U.range(r2, 0, height);
        p[i * 3 + 2] = U.range(r2, -spread, spread);
        spd[i] = U.range(r2, speedRange[0], speedRange[1]);
        ph[i] = r2() * Math.PI * 2;
        sz[i] = U.range(r2, sizeRange[0], sizeRange[1]);
      }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
      const mat = new THREE.ShaderMaterial({
        vertexShader: `
          attribute float aSize;
          uniform float uPixelRatio;
          varying float vA;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            float z = max(-mv.z, 0.55);
            gl_PointSize = clamp(aSize * uPixelRatio * (260.0 / z), 1.0, 22.0);
            vA = smoothstep(1.1, 3.2, -mv.z);
          }
        `,
        fragmentShader: `
          varying float vA;
          uniform float uOpacity;
          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;
            float a = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(vec3(0.94, 0.97, 1.0), a * uOpacity * vA);
          }
        `,
        uniforms: { uPixelRatio: { value: 1 }, uOpacity: { value: opacity } },
        transparent: true,
        depthWrite: false
      });
      const pts = new THREE.Points(g, mat);
      pts.frustumCulled = false;
      pts.userData = { count, spread, height, speeds: spd, phases: ph };
      return pts;
    }

    const snowNear = makeSnow(460, 11, 12, [1.2, 2.6], [0.35, 0.85], 0.3);
    const snowFar = makeSnow(280, 20, 15, [0.9, 1.8], [0.15, 0.4], 0.18);
    group.add(snowNear, snowFar);

    /* ---- 雪面闪光 ---- */
    const sparkles = makePoints(320, ({ pos, size, phase, color, alpha, count }) => {
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * 13;
        pos[i * 3] = Math.sin(a) * r;
        pos[i * 3 + 1] = 0.035 + rng() * 0.02;
        pos[i * 3 + 2] = Math.cos(a) * r;
        size[i] = U.range(rng, 1.2, 3.2);
        phase[i] = rng();
        color[i * 3] = 0.85;
        color[i * 3 + 1] = 0.92;
        color[i * 3 + 2] = 1.0;
        alpha[i] = U.range(rng, 0.15, 0.6);
      }
    });
    sparkles.material.uniforms.uScale.value = 1.1;
    group.add(sparkles);

    /* ---- 环境贴图（给玻璃球反射） ---- */
    const envTex = (() => {
      const c = U.canvas(512, 256);
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#0a1730');
      g.addColorStop(0.42, '#23445f');
      g.addColorStop(0.5, '#3d5b74');
      g.addColorStop(0.56, '#1b2c3f');
      g.addColorStop(1, '#0b1119');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
      const blob = (x, y, r, col, a) => {
        const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
        gg.addColorStop(0, `rgba(${col},${a})`);
        gg.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      blob(120, 118, 46, '255,182,110', 0.85);
      blob(360, 132, 34, '255,150,80', 0.5);
      blob(270, 60, 70, '190,214,255', 0.35);
      blob(60, 90, 60, '120,160,220', 0.25);
      const t = U.textureFromCanvas(c, renderer);
      t.mapping = THREE.EquirectangularReflectionMapping;
      return t;
    })();
    let envMap = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envMap = pmrem.fromEquirectangular(envTex).texture;
      pmrem.dispose();
      scene.environment = envMap;
      envTex.dispose();
    } catch (e) {
      scene.environment = null;
    }

    /* ---- 树后氛围雾光 ---- */
    const haze = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: U.glowTexture(256, '255,190,130'),
        color: 0xffffff,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      })
    );
    haze.position.set(0, 2.0, -3.4);
    haze.scale.set(9, 7, 1);
    group.add(haze);

    const objs = {
      group,
      stars,
      bokeh,
      sparkles,
      snows: [snowNear, snowFar],
      snowNear,
      snowFar,
      sky,
      moonGroup,
      envMap,
      quality: 2
    };

    function updateSnow(pts, t, dt) {
      const ud = pts.userData;
      const arr = pts.geometry.attributes.position.array;
      const spread = ud.spread;
      const h = ud.height;
      for (let i = 0; i < ud.count; i++) {
        const i3 = i * 3;
        arr[i3 + 1] -= ud.speeds[i] * dt;
        arr[i3] += Math.sin(t * 0.55 + ud.phases[i]) * 0.16 * dt + 0.045 * dt;
        arr[i3 + 2] += Math.cos(t * 0.4 + ud.phases[i] * 1.3) * 0.12 * dt;
        if (arr[i3 + 1] < 0) {
          arr[i3 + 1] = h;
          arr[i3] = (Math.random() * 2 - 1) * spread;
          arr[i3 + 2] = (Math.random() * 2 - 1) * spread;
        }
        if (arr[i3] > spread) arr[i3] = -spread;
        if (arr[i3 + 2] > spread) arr[i3 + 2] = -spread;
      }
      pts.geometry.attributes.position.needsUpdate = true;
    }

    const pr = Math.min(window.devicePixelRatio || 1, 2);
    [stars, bokeh, sparkles].forEach((p) => (p.material.uniforms.uPixelRatio.value = pr));
    [snowNear, snowFar].forEach((p) => (p.material.uniforms.uPixelRatio.value = pr));

    return {
      group,
      update(t, dt) {
        stars.material.uniforms.uTime.value = t;
        bokeh.material.uniforms.uTime.value = t;
        sparkles.material.uniforms.uTime.value = t;
        moonGroup.rotation.y = Math.sin(t * 0.02) * 0.05;
        updateSnow(snowNear, t, dt);
        updateSnow(snowFar, t, dt);
      },
      setQuality(level) {
        bokeh.visible = level > 0;
        sparkles.visible = level > 0;
        snowFar.visible = level > 0;
        snowNear.geometry.setDrawRange(0, level > 1 ? 460 : level > 0 ? 320 : 160);
      },
      setPixelRatio(p) {
        [stars, bokeh, sparkles, snowNear, snowFar].forEach((o) => {
          o.material.uniforms.uPixelRatio.value = p;
        });
      }
    };
  }

  window.XMAS.Environment = { build: buildEnvironment };
})();