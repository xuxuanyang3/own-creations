/* 通用数学、随机数与程序化贴图工具。依赖 window.THREE 已加载。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';

  const U = {};

  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smoothstep = (e0, e1, x) => {
    const t = U.clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
  };
  U.easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  U.easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  U.easeOutBack = (t, s) => {
    const k = s === undefined ? 1.70158 : s;
    return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2);
  };
  U.damp = (cur, target, lambda, dt) => U.lerp(cur, target, 1 - Math.exp(-lambda * dt));

  /* mulberry32，保证每次打开占位照片一致 */
  U.rng = (seed) => {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.range = (rng, a, b) => a + (b - a) * rng();
  U.pick = (rng, arr) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

  U.canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  U.tagTexture = (tex, renderer) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const maxAniso = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 1;
    tex.anisotropy = Math.min(8, maxAniso || 1);
    tex.needsUpdate = true;
    return tex;
  };

  /* 圆形径向渐变贴图，用于雪、光点、辉光 */
  U.radialTexture = (size, inner, outer, power) => {
    const c = U.canvas(size, size);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    const p = power === undefined ? 1 : power;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const a = Math.pow(1 - t, p);
      g.addColorStop(t, inner.replace('ALPHA', a.toFixed(3)));
    }
    g.addColorStop(1, outer.replace('ALPHA', '0'));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  };

  U.textureFromCanvas = (c, renderer) => U.tagTexture(new THREE.CanvasTexture(c), renderer);

  /* 软辉光 sprite 贴图 */
  U.glowTexture = (size, rgb, renderer) =>
    U.textureFromCanvas(U.radialTexture(size, `rgba(${rgb},ALPHA)`, `rgba(${rgb},ALPHA)`, 2.2), renderer);

  /* 星芒（十字 + 对角短芒） */
  U.rayTexture = (size, renderer) => {
    const c = U.canvas(size, size);
    const ctx = c.getContext('2d');
    ctx.translate(size / 2, size / 2);
    const drawSpike = (len, width, alpha) => {
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, 'rgba(255,246,214,' + alpha + ')');
      g.addColorStop(0.35, 'rgba(255,214,150,' + alpha * 0.45 + ')');
      g.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -width);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, width);
      ctx.closePath();
      ctx.fill();
    };
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      drawSpike(size * 0.5, size * 0.022, 0.95);
      ctx.restore();
    }
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2);
      drawSpike(size * 0.26, size * 0.012, 0.5);
      ctx.restore();
    }
    return U.textureFromCanvas(c, renderer);
  };

  U.snowflakeTexture = (size, renderer) => {
    const c = U.canvas(size, size);
    const ctx = c.getContext('2d');
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.lineWidth = size * 0.035;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -size * 0.44);
      ctx.stroke();
      ctx.lineWidth = size * 0.022;
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.26);
      ctx.lineTo(size * 0.1, -size * 0.35);
      ctx.moveTo(0, -size * 0.26);
      ctx.lineTo(-size * 0.1, -size * 0.35);
      ctx.stroke();
      ctx.restore();
    }
    return U.textureFromCanvas(c, renderer);
  };

  /* 松针簇：底部中心向上散开的针叶，alpha 通道用于 alphaTest */
  U.needleTexture = (renderer) => {
    const size = 128;
    const c = U.canvas(size, size);
    const ctx = c.getContext('2d');
    const rng = U.rng(9137);
    ctx.translate(size * 0.5, size * 0.94);
    ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const ang = -Math.PI / 2 + (rng() - 0.5) * 1.85;
      const len = size * (0.42 + rng() * 0.46);
      const bend = (rng() - 0.5) * 0.5;
      const g = ctx.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
      const lit = rng() > 0.72;
      g.addColorStop(0, lit ? 'rgba(96,146,104,0.98)' : 'rgba(38,78,56,0.98)');
      g.addColorStop(1, lit ? 'rgba(58,104,72,0.55)' : 'rgba(20,50,38,0.4)');
      ctx.strokeStyle = g;
      ctx.lineWidth = size * (0.012 + rng() * 0.012);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(
        Math.cos(ang + bend) * len * 0.55,
        Math.sin(ang + bend) * len * 0.6,
        Math.cos(ang) * len,
        Math.sin(ang) * len
      );
      ctx.stroke();
    }
    return U.textureFromCanvas(c, renderer);
  };

  U.roundedRectShape = (w, h, r) => {
    const s = new THREE.Shape();
    const x = -w / 2;
    const y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  };

  U.roundedRectPath = (w, h, r) => {
    const p = new THREE.Path();
    const x = -w / 2;
    const y = -h / 2;
    p.moveTo(x + r, y);
    p.lineTo(x + w - r, y);
    p.quadraticCurveTo(x + w, y, x + w, y + r);
    p.lineTo(x + w, y + h - r);
    p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    p.lineTo(x + r, y + h);
    p.quadraticCurveTo(x, y + h, x, y + h - r);
    p.lineTo(x, y + r);
    p.quadraticCurveTo(x, y, x + r, y);
    return p;
  };

  /* 沿曲线生成扁平缎带几何体（宽 width，带轻微扭转） */
  U.stripGeometry = (curve, width, segments, twist) => {
    const pos = [];
    const uv = [];
    const idx = [];
    const up = new THREE.Vector3(0, 1, 0);
    const tmpT = new THREE.Vector3();
    const side = new THREE.Vector3();
    const tw = twist || 0;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      side.crossVectors(tan, up);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      const roll = Math.sin(t * Math.PI * 2.4) * tw;
      const s = side.clone().multiplyScalar(Math.cos(roll)).addScaledVector(tmpT.crossVectors(tan, side).normalize(), Math.sin(roll));
      const w = width * (0.5 + 0.5 * Math.sin(t * Math.PI));
      pos.push(p.x + s.x * w, p.y + s.y * w, p.z + s.z * w);
      pos.push(p.x - s.x * w, p.y - s.y * w, p.z - s.z * w);
      uv.push(0, t, 1, t);
      if (i < segments) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  U.disposeObject = (obj) => {
    obj.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          Object.keys(m).forEach((k) => {
            if (m[k] && m[k].isTexture) m[k].dispose();
          });
          m.dispose();
        });
      }
    });
  };

  window.XMAS.U = U;
})();