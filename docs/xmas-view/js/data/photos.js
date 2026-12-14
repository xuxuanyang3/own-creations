/* 9 张程序生成的"冬夜胶片"占位照片 + 用户照片预处理。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;
  const W = 640;
  const H = 800;

  const SLOTS = [
    { id: 'p1', caption: '初雪那天', seed: 101 },
    { id: 'p2', caption: '窗里有灯', seed: 202 },
    { id: 'p3', caption: '松枝上的风', seed: 303 },
    { id: 'p4', caption: '一串小灯', seed: 404 },
    { id: 'p5', caption: '湖面结冰前', seed: 505 },
    { id: 'p6', caption: '烛光很慢', seed: 606 },
    { id: 'p7', caption: '雪落无声', seed: 707 },
    { id: 'p8', caption: '抬头有星', seed: 808 },
    { id: 'p9', caption: '系好蝴蝶结', seed: 909 }
  ];

  /* ---------- 绘制原语 ---------- */

  function sky(ctx, stops) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    stops.forEach(([t, c]) => g.addColorStop(t, c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function glowDot(ctx, x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(0.55, `rgba(${color},${alpha * 0.35})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function bokeh(ctx, rng, n, palette, yMin, yMax, rMin, rMax, alphaMax) {
    for (let i = 0; i < n; i++) {
      const x = rng() * W;
      const y = yMin + rng() * (yMax - yMin);
      const r = U.range(rng, rMin, rMax);
      glowDot(ctx, x, y, r, U.pick(rng, palette), U.range(rng, 0.06, alphaMax));
    }
  }

  function hill(ctx, yBase, amp, color, rng, steps) {
    ctx.beginPath();
    ctx.moveTo(-10, H + 10);
    let y = yBase;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * (W + 20) - 10;
      y = yBase + Math.sin(i * 0.55 + rng() * 0.4) * amp + (rng() - 0.5) * amp * 0.5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 10, H + 10);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function snowSpecks(ctx, rng, n, color, alpha) {
    for (let i = 0; i < n; i++) {
      const x = rng() * W;
      const y = rng() * H;
      const r = U.range(rng, 0.6, 2.4);
      ctx.fillStyle = `rgba(${color},${U.range(rng, alpha * 0.3, alpha)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function moon(ctx, x, y, r) {
    glowDot(ctx, x, y, r * 5.5, '190,214,255', 0.1);
    glowDot(ctx, x, y, r * 2.1, '226,238,255', 0.22);
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, '#fbfdff');
    g.addColorStop(0.75, '#e8f0fb');
    g.addColorStop(1, '#c3d4ea');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function vignette(ctx, strength) {
    const g = ctx.createRadialGradient(W / 2, H * 0.46, W * 0.28, W / 2, H * 0.5, W * 0.92);
    g.addColorStop(0, 'rgba(2,6,14,0)');
    g.addColorStop(1, `rgba(2,6,14,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function grain(ctx, rng, amount) {
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rng() - 0.5) * amount;
      d[i] = U.clamp(d[i] + n, 0, 255);
      d[i + 1] = U.clamp(d[i + 1] + n, 0, 255);
      d[i + 2] = U.clamp(d[i + 2] + n * 0.9, 0, 255);
    }
    ctx.putImageData(img, 0, 0);
  }

  function edgeLight(ctx, fromTop) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (fromTop) {
      g.addColorStop(0, 'rgba(255,214,166,0.1)');
      g.addColorStop(0.32, 'rgba(255,214,166,0)');
    } else {
      g.addColorStop(0.6, 'rgba(255,206,150,0)');
      g.addColorStop(1, 'rgba(255,206,150,0.12)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function needle(ctx, x, y, ang, len, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(ang) * len * 0.55 + (Math.random() - 0.5) * 4,
      y + Math.sin(ang) * len * 0.55,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len
    );
    ctx.stroke();
  }

  /* ---------- 9 个场景 ---------- */

  const SCENES = [
    // 1 初雪那天：月夜雪原
    function (ctx, rng) {
      sky(ctx, [[0, '#081226'], [0.42, '#1c3a58'], [0.62, '#3d6283'], [0.7, '#6f89a6'], [1, '#9db2c8']]);
      bokeh(ctx, rng, 26, ['180,205,240', '210,225,250'], 0, H * 0.55, 8, 34, 0.12);
      moon(ctx, W * 0.66, H * 0.2, 30);
      hill(ctx, H * 0.62, 16, 'rgba(18,38,60,0.55)', rng, 12);
      hill(ctx, H * 0.7, 12, 'rgba(30,55,80,0.75)', rng, 14);
      hill(ctx, H * 0.8, 10, 'rgba(120,150,180,0.55)', rng, 16);
      hill(ctx, H * 0.88, 8, 'rgba(206,224,242,0.92)', rng, 18);
      snowSpecks(ctx, rng, 220, '235,245,255', 0.7);
      // 前景雪面柔光
      glowDot(ctx, W * 0.3, H * 0.95, 260, '60,95,130', 0.25);
      edgeLight(ctx, true);
      vignette(ctx, 0.55);
      grain(ctx, rng, 16);
    },

    // 2 窗里有灯：失焦暖灯与窗框
    function (ctx, rng) {
      sky(ctx, [[0, '#050b14'], [0.5, '#0b1522'], [1, '#121d2b']]);
      ctx.filter = 'blur(18px)';
      bokeh(ctx, rng, 22, ['255,176,96', '255,205,140', '255,140,70'], H * 0.12, H * 0.72, 26, 78, 0.55);
      bokeh(ctx, rng, 14, ['120,170,220'], H * 0.05, H * 0.5, 20, 60, 0.18);
      ctx.filter = 'none';
      // 窗框
      ctx.strokeStyle = 'rgba(6,10,16,0.94)';
      ctx.lineWidth = 26;
      ctx.strokeRect(-6, -6, W + 12, H + 12);
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(W * 0.5, 0);
      ctx.lineTo(W * 0.5, H);
      ctx.moveTo(0, H * 0.42);
      ctx.lineTo(W, H * 0.42);
      ctx.stroke();
      // 玻璃反光
      ctx.globalCompositeOperation = 'screen';
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, 'rgba(120,160,210,0.06)');
      g.addColorStop(0.5, 'rgba(255,220,180,0.03)');
      g.addColorStop(1, 'rgba(120,160,210,0.08)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      snowSpecks(ctx, rng, 90, '200,225,255', 0.45);
      vignette(ctx, 0.6);
      grain(ctx, rng, 14);
    },

    // 3 松枝上的风
    function (ctx, rng) {
      sky(ctx, [[0, '#0a1820'], [0.45, '#16323a'], [1, '#0b1a1f']]);
      bokeh(ctx, rng, 30, ['150,200,190', '210,230,220', '255,200,140'], 0, H * 0.8, 10, 46, 0.16);
      ctx.filter = 'blur(6px)';
      glowDot(ctx, W * 0.18, H * 0.28, 150, '255,190,120', 0.16);
      ctx.filter = 'none';
      // 三根主枝
      ctx.strokeStyle = '#1a2e26';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(-20, H * 1.02);
      ctx.quadraticCurveTo(W * 0.35, H * 0.72, W * 0.92, H * 0.3);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(W * 0.34, H * 0.73);
      ctx.quadraticCurveTo(W * 0.3, H * 0.5, W * 0.62, H * 0.36);
      ctx.stroke();
      // 针叶
      for (let i = 0; i < 210; i++) {
        const t = rng();
        const bx = -20 + (W * 1.12) * t;
        const by = H * 1.02 - (H * 0.7) * Math.pow(t, 1.15);
        const ang = -Math.PI / 2 + (rng() - 0.5) * 2.4;
        needle(ctx, bx, by, ang, U.range(rng, 16, 52), U.range(rng, 1, 2.6),
          rng() > 0.78 ? 'rgba(104,150,124,0.85)' : 'rgba(28,64,50,0.95)');
      }
      // 积雪
      for (let i = 0; i < 70; i++) {
        const t = rng();
        const x = -20 + W * 1.1 * t;
        const y = H * 1.0 - H * 0.68 * Math.pow(t, 1.15) - U.range(rng, 0, 18);
        glowDot(ctx, x, y, U.range(rng, 2, 6), '226,240,255', U.range(rng, 0.2, 0.7));
      }
      edgeLight(ctx, false);
      vignette(ctx, 0.62);
      grain(ctx, rng, 18);
    },

    // 4 一串小灯
    function (ctx, rng) {
      sky(ctx, [[0, '#060a12'], [0.55, '#0b1420'], [1, '#050810']]);
      // 失焦灯串（悬链线）
      ctx.filter = 'blur(10px)';
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const x = W * (0.04 + 0.92 * t);
        const y = H * 0.34 + Math.sin(t * Math.PI) * H * 0.14;
        glowDot(ctx, x, y, U.range(rng, 16, 34), i % 2 ? '255,186,104' : '255,214,150', 0.34);
      }
      ctx.filter = 'none';
      ctx.strokeStyle = 'rgba(18,26,34,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const x = W * (0.04 + 0.92 * t);
        const y = H * 0.34 + Math.sin(t * Math.PI) * H * 0.14;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      // 一颗合焦灯泡
      const bx = W * 0.63;
      const by = H * 0.5;
      glowDot(ctx, bx, by, 120, '255,196,120', 0.3);
      ctx.fillStyle = '#ffcf8a';
      ctx.beginPath();
      ctx.ellipse(bx, by, 13, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,240,0.95)';
      ctx.beginPath();
      ctx.ellipse(bx - 3, by - 4, 5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,26,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx, by - 18);
      ctx.lineTo(bx, by - 30);
      ctx.stroke();
      // 暗角与雪
      snowSpecks(ctx, rng, 60, '220,235,255', 0.35);
      vignette(ctx, 0.72);
      grain(ctx, rng, 15);
    },

    // 5 湖面结冰前
    function (ctx, rng) {
      const hz = H * 0.52;
      sky(ctx, [[0, '#0a1730'], [0.3, '#1e3e5e'], [0.52, '#7d94ab'], [1, '#25405a']]);
      moon(ctx, W * 0.3, H * 0.26, 22);
      ctx.fillStyle = 'rgba(10,20,34,0.85)';
      ctx.fillRect(0, hz, W, H - hz);
      // 水面反射
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, hz, W, H - hz);
      ctx.clip();
      for (let i = 0; i < 120; i++) {
        const x = W * 0.3 + (rng() - 0.5) * W * 0.5;
        const y = hz + rng() * (H - hz);
        const len = U.range(rng, 6, 46);
        ctx.strokeStyle = `rgba(200,220,245,${U.range(rng, 0.02, 0.16)})`;
        ctx.lineWidth = U.range(rng, 0.8, 2.4);
        ctx.beginPath();
        ctx.moveTo(x - len / 2, y);
        ctx.lineTo(x + len / 2, y);
        ctx.stroke();
      }
      for (let i = 0; i < 40; i++) {
        const t = i / 40;
        glowDot(ctx, W * 0.3 + (rng() - 0.5) * 40, hz + t * (H - hz), 24 * (1 + t), '255,240,205', 0.05 * (1 - t));
      }
      ctx.restore();
      // 芦苇剪影
      ctx.strokeStyle = 'rgba(6,12,20,0.92)';
      for (let i = 0; i < 22; i++) {
        const x = W * (0.62 + rng() * 0.36);
        const h = U.range(rng, 40, 150);
        ctx.lineWidth = U.range(rng, 1.5, 3);
        ctx.beginPath();
        ctx.moveTo(x, hz + 8);
        ctx.quadraticCurveTo(x + 6, hz - h * 0.5, x + U.range(rng, -18, 18), hz - h);
        ctx.stroke();
      }
      snowSpecks(ctx, rng, 80, '225,238,255', 0.4);
      vignette(ctx, 0.6);
      grain(ctx, rng, 18);
    },

    // 6 烛光很慢
    function (ctx, rng) {
      sky(ctx, [[0, '#0c0805'], [0.45, '#1d1209'], [1, '#080604']]);
      glowDot(ctx, W * 0.5, H * 0.46, 320, '255,150,60', 0.24);
      // 桌面
      ctx.fillStyle = '#0a0705';
      ctx.fillRect(0, H * 0.78, W, H * 0.22);
      // 蜡烛
      const cx = W * 0.5;
      const cw = 54;
      const top = H * 0.42;
      const bottom = H * 0.8;
      const g = ctx.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
      g.addColorStop(0, '#e8d3ac');
      g.addColorStop(0.45, '#fff4d8');
      g.addColorStop(1, '#c9a97a');
      ctx.fillStyle = g;
      ctx.fillRect(cx - cw / 2, top, cw, bottom - top);
      // 蜡面
      ctx.fillStyle = '#ffe9c2';
      ctx.beginPath();
      ctx.ellipse(cx, top, cw / 2, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      // 烛芯与火苗
      ctx.strokeStyle = '#2a1a10';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.lineTo(cx + 2, top - 12);
      ctx.stroke();
      glowDot(ctx, cx + 2, top - 40, 96, '255,170,70', 0.5);
      const fg = ctx.createLinearGradient(cx, top - 70, cx, top - 8);
      fg.addColorStop(0, 'rgba(255,230,170,0.2)');
      fg.addColorStop(0.4, 'rgba(255,200,110,0.95)');
      fg.addColorStop(1, 'rgba(255,250,230,1)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(cx + 2, top - 70);
      ctx.quadraticCurveTo(cx + 16, top - 34, cx + 2, top - 10);
      ctx.quadraticCurveTo(cx - 12, top - 34, cx + 2, top - 70);
      ctx.fill();
      // 散景
      ctx.filter = 'blur(14px)';
      bokeh(ctx, rng, 14, ['255,170,90', '255,210,150'], H * 0.05, H * 0.7, 14, 48, 0.28);
      ctx.filter = 'none';
      // 雪
      snowSpecks(ctx, rng, 50, '255,225,190', 0.3);
      vignette(ctx, 0.66);
      grain(ctx, rng, 16);
    },

    // 7 雪落无声：微距散景
    function (ctx, rng) {
      sky(ctx, [[0, '#071322'], [0.5, '#0f2337'], [1, '#060d18']]);
      ctx.filter = 'blur(3px)';
      for (let i = 0; i < 34; i++) {
        const r = U.range(rng, 20, 76);
        glowDot(ctx, rng() * W, rng() * H, r, U.pick(rng, ['190,215,245', '220,235,255', '150,185,225']), U.range(rng, 0.05, 0.18));
      }
      ctx.filter = 'none';
      // 合焦雪花
      const fx = W * 0.56, fy = H * 0.44;
      glowDot(ctx, fx, fy, 70, '200,225,255', 0.18);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.strokeStyle = 'rgba(245,250,255,0.92)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -52);
        ctx.stroke();
        ctx.lineWidth = 3.5;
        for (let k = 1; k <= 2; k++) {
          ctx.beginPath();
          ctx.moveTo(0, -18 * k);
          ctx.lineTo(13, -18 * k - 12);
          ctx.moveTo(0, -18 * k);
          ctx.lineTo(-13, -18 * k - 12);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
      snowSpecks(ctx, rng, 120, '235,245,255', 0.55);
      vignette(ctx, 0.5);
      grain(ctx, rng, 14);
    },

    // 8 抬头有星
    function (ctx, rng) {
      sky(ctx, [[0, '#040814'], [0.5, '#0a1730'], [1, '#050a15']]);
      // 银河带
      ctx.save();
      ctx.rotate(-0.42);
      ctx.filter = 'blur(22px)';
      const g = ctx.createLinearGradient(0, H * 0.1, W, H * 0.6);
      g.addColorStop(0, 'rgba(120,150,200,0)');
      g.addColorStop(0.45, 'rgba(150,170,220,0.16)');
      g.addColorStop(0.7, 'rgba(200,170,200,0.12)');
      g.addColorStop(1, 'rgba(120,150,200,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-W, H * 0.05, W * 3, H * 0.7);
      ctx.filter = 'none';
      ctx.restore();
      // 星点
      for (let i = 0; i < 900; i++) {
        const x = rng() * W;
        const y = rng() * H * 0.92;
        const band = Math.exp(-Math.pow((y - (H * 0.62 - x * 0.28)) / 90, 2));
        if (rng() > 0.45 + band * 0.5) continue;
        const r = U.range(rng, 0.4, 1.7);
        ctx.fillStyle = `rgba(${U.pick(rng, ['255,255,255', '210,225,255', '255,235,205'])},${U.range(rng, 0.25, 0.95)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 亮星与光芒
      globals.brightStars.forEach((s) => {
        glowDot(ctx, s[0] * W, s[1] * H, 26, '255,246,220', 0.5);
        ctx.strokeStyle = 'rgba(255,250,235,0.7)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s[0] * W - 14, s[1] * H);
        ctx.lineTo(s[0] * W + 14, s[1] * H);
        ctx.moveTo(s[0] * W, s[1] * H - 14);
        ctx.lineTo(s[0] * W, s[1] * H + 14);
        ctx.stroke();
      });
      // 松树尖剪影
      ctx.fillStyle = 'rgba(4,9,16,0.96)';
      for (let i = 0; i < 12; i++) {
        const x = (i / 11) * W + (rng() - 0.5) * 20;
        const h = H * U.range(rng, 0.1, 0.3);
        ctx.beginPath();
        ctx.moveTo(x - 32, H + 10);
        ctx.lineTo(x, H - h);
        ctx.lineTo(x + 32, H + 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.filter = 'blur(2px)';
      snowSpecks(ctx, rng, 40, '220,235,255', 0.3);
      ctx.filter = 'none';
      vignette(ctx, 0.58);
      grain(ctx, rng, 17);
    },

    // 9 系好蝴蝶结
    function (ctx, rng) {
      sky(ctx, [[0, '#0a1310'], [0.5, '#12211b'], [1, '#070d0a']]);
      ctx.filter = 'blur(16px)';
      bokeh(ctx, rng, 12, ['255,190,120', '230,220,190'], 0, H, 30, 90, 0.16);
      ctx.filter = 'none';
      // 缎带主体（三笔曲线）
      const ribbon = (w, color, offset) => {
        ctx.strokeStyle = color;
        ctx.lineCap = 'round';
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(-30, H * 0.92 + offset);
        ctx.bezierCurveTo(W * 0.3, H * 0.7 + offset, W * 0.6, H * 0.55 + offset, W * 0.9, H * 0.22 + offset);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(W * 0.2, H * 0.86 + offset);
        ctx.bezierCurveTo(W * 0.35, H * 0.6 + offset, W * 0.55, H * 0.5 + offset, W * 0.72, H * 0.18 + offset);
        ctx.stroke();
      };
      ribbon(46, '#5c1420', 8);
      ribbon(40, '#8e2130', 0);
      ribbon(10, 'rgba(216,176,106,0.85)', -8);
      // 蝴蝶结
      const bx = W * 0.5, by = H * 0.46;
      glowDot(ctx, bx, by, 120, '255,220,170', 0.12);
      ctx.fillStyle = '#8e2130';
      ctx.beginPath();
      ctx.ellipse(bx - 42, by - 12, 44, 26, -0.5, 0, Math.PI * 2);
      ctx.ellipse(bx + 42, by - 12, 44, 26, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a52a3a';
      ctx.beginPath();
      ctx.ellipse(bx - 38, by - 14, 34, 18, -0.5, 0, Math.PI * 2);
      ctx.ellipse(bx + 38, by - 14, 34, 18, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6f1725';
      ctx.beginPath();
      ctx.ellipse(bx, by, 16, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      // 金色高光
      ctx.strokeStyle = 'rgba(255,214,150,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(bx - 40, by - 18, 31, 15, -0.5, Math.PI * 0.9, Math.PI * 1.9);
      ctx.stroke();
      snowSpecks(ctx, rng, 60, '235,242,255', 0.4);
      edgeLight(ctx, false);
      vignette(ctx, 0.66);
      grain(ctx, rng, 16);
    }
  ];

  const globals = {
    brightStars: [
      [0.22, 0.18],
      [0.68, 0.12],
      [0.44, 0.34],
      [0.82, 0.44],
      [0.12, 0.52]
    ]
  };

  function render(i, seed) {
    const c = U.canvas(W, H);
    const ctx = c.getContext('2d');
    const rng = U.rng(seed || SLOTS[i].seed);
    SCENES[i](ctx, rng);
    // 统一胶片质感：轻微暖高光 + 顶部冷光
    ctx.globalCompositeOperation = 'screen';
    const warm = ctx.createLinearGradient(0, H * 0.55, 0, H);
    warm.addColorStop(0, 'rgba(255,180,110,0)');
    warm.addColorStop(1, 'rgba(255,180,110,0.06)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    // 暗角内再压一点点黑，让画面对比更实
    const g = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.85);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return c;
  }

  const Photos = {
    SLOTS,
    W,
    H,
    texture(i, renderer) {
      return U.textureFromCanvas(render(Number(i) % SCENES.length, SLOTS[i].seed), renderer);
    },
    canvas: render,
    /* 覆盖裁切到 4:5，输出 800x1000 JPEG */
    fitFile(file) {
      return new Promise((resolve, reject) => {
        if (!file || !/^image\//.test(file.type)) {
          reject(new Error('不是图片文件'));
          return;
        }
        if (file.size > 12 * 1024 * 1024) {
          reject(new Error('图片过大（超过 12MB）'));
          return;
        }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          try {
            const tw = 800, th = 1000;
            const c = U.canvas(tw, th);
            const ctx = c.getContext('2d');
            const scale = Math.max(tw / img.naturalWidth, th / img.naturalHeight);
            const dw = img.naturalWidth * scale;
            const dh = img.naturalHeight * scale;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, (tw - dw) / 2, (th - dh) / 2, dw, dh);
            resolve(c.toDataURL('image/jpeg', 0.86));
          } catch (e) {
            reject(e);
          } finally {
            URL.revokeObjectURL(url);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('图片无法解码'));
        };
        img.src = url;
      });
    }
  };

  window.XMAS.Photos = Photos;
})();