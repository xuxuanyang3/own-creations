import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cdp  # noqa: E402

BASE = cdp.BASE.rsplit('/', 1)[0] + '/'

JS = r"""
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const X = XMAS.app;
  const rig = X.rig;
  const s = X.tree;
  const out = {};

  // 1) 仰视穿模：拉到最远（最小仰角）+ 拉近（最大仰角）都不能低于地面
  rig.snapTo(0.3, 1.86, 13.5);
  await sleep(900);
  out.farY = +X.app.camera.position.y.toFixed(3);
  out.farPhi = +rig.cur.phi.toFixed(3);
  rig.snapTo(0.3, 1.86, 2.0);
  await sleep(900);
  out.nearY = +X.app.camera.position.y.toFixed(3);
  out.nearPhi = +rig.cur.phi.toFixed(3);

  // 2) 星体摆正：屏幕坐标里尖顶必须高于中心
  rig.snapTo(-0.36, 1.6, 10.7);
  await sleep(900);
  const center = new THREE.Vector3();
  s.starMesh.getWorldPosition(center);
  const tipLocal = new THREE.Vector3(0, 0.31, 0).applyMatrix4(s.starMesh.matrixWorld);
  const cp = center.clone().project(X.app.camera);
  const tp = tipLocal.project(X.app.camera);
  out.tipAbove = tp.y > cp.y;
  out.tipDx = Math.abs(tp.x - cp.x) < 0.02;

  // 3) 永远正对镜头：组四元数与相机一致（先手动同步一帧，避免无头 rAF 节流读到旧值）
  s.update(performance.now() / 1000, 0.016, X.app.camera);
  out.billboardDeg = +(s.starGroup.quaternion.angleTo(X.app.camera.quaternion) * 180 / Math.PI).toFixed(2);

  // 3.5) 相框外移 + 局部稀疏
  const f = X.orn.frames && X.orn.frames[0];
  out.frameGap = f ? +(Math.hypot(f.pivot.position.x, f.pivot.position.z) - s.radiusAt(f.cfg.h)).toFixed(2) : null;
  out.tuftsThinned = s.cleared;

  // 3.6) 星星 0.90 + 远景松林后移 10%
  out.starScale = +s.starMesh.scale.x.toFixed(3);
  let pines = null;
  X.app.scene.traverse((o) => { if (o.isInstancedMesh && o.count === 42) pines = o; });
  if (pines) {
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    let min = 1e9;
    for (let i = 0; i < pines.count; i++) { pines.getMatrixAt(i, m); p.setFromMatrixPosition(m); min = Math.min(min, Math.hypot(p.x, p.z)); }
    out.pineMinR = +min.toFixed(1);
  }

  // 3.8) 影子由月光投射：投影灯方向与月亮一致，地面影子落在远离月亮一侧
  let shLight = null;
  X.app.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) shLight = o; });
  if (shLight) {
    const md = new THREE.Vector3(-13.5, 15.5, -34).normalize();
    out.shadowLightDot = +shLight.position.clone().normalize().dot(md).toFixed(4);
    out.shadowMapSize = shLight.shadow.mapSize.x;
    const r2 = X.app.renderer, gl2 = r2.getContext();
    const w2 = gl2.drawingBufferWidth, h2 = gl2.drawingBufferHeight;
    const grab = () => {
      r2.render(X.app.scene, X.app.camera);
      const b2 = new Uint8Array(w2 * h2 * 4);
      gl2.readPixels(0, 0, w2, h2, gl2.RGBA, gl2.UNSIGNED_BYTE, b2);
      const l2 = new Float32Array(w2 * h2);
      for (let i2 = 0; i2 < w2 * h2; i2++) l2[i2] = 0.2126 * b2[i2 * 4] + 0.7152 * b2[i2 * 4 + 1] + 0.0722 * b2[i2 * 4 + 2];
      return l2;
    };
    const on = grab();
    r2.shadowMap.enabled = false;
    X.app.scene.traverse((o) => { if (o.material) { const mm = Array.isArray(o.material) ? o.material : [o.material]; mm.forEach((x) => { x.needsUpdate = true; }); } });
    const offPx = grab();
    r2.shadowMap.enabled = true;
    X.app.scene.traverse((o) => { if (o.material) { const mm = Array.isArray(o.material) ? o.material : [o.material]; mm.forEach((x) => { x.needsUpdate = true; }); } });
    const bp = new THREE.Vector3(0, 0.05, 0).project(X.app.camera);
    const bx = (bp.x * 0.5 + 0.5) * w2, bTop = h2 - (bp.y * 0.5 + 0.5) * h2;
    let sx = 0, sy = 0, n2 = 0;
    for (let t = Math.floor(bTop + 30); t < h2; t++) for (let x = 0; x < w2; x++) {
      const row = h2 - 1 - t;
      if (offPx[row * w2 + x] - on[row * w2 + x] > 6) { sx += x; sy += t; n2++; }
    }
    out.shadowCoverage = +(n2 / (w2 * h2) * 100).toFixed(2);
    out.shadowDx = n2 ? +((sx / n2) - bx).toFixed(0) : null;
    out.shadowDy = n2 ? +((sy / n2) - bTop).toFixed(0) : null;
  }

  // 4) 柔和光源
  out.light = { color: '#' + s.starLight.color.getHexString(), intensity: +s.starLight.intensity.toFixed(2), distance: s.starLight.distance };
  out.starMat = { color: '#' + s.starMesh.material.color.getHexString(), emissive: '#' + s.starMesh.material.emissive.getHexString(), metalness: s.starMesh.material.metalness, roughness: s.starMesh.material.roughness };
  out.errors = (window.__diag && window.__diag.errors || []).slice(0, 3);
  return JSON.stringify(out);
})()
"""


def main():
    r = cdp.run_case('verify', BASE + 'index.html?shot=1&diag=1', 1440, 900, settle=0.7, extra=[JS])
    raw = r.get('extra') or []
    print(json.dumps(raw, ensure_ascii=False))
    if not raw:
        raise SystemExit('FAIL no data')
    d = json.loads(raw[0])
    checks = {
        'billboard0': abs(d['billboardDeg']) < 0.01,
        'frameGap': abs(d['frameGap'] - 0.15) < 0.01,
        'starScale': abs(d['starScale'] - 0.90) < 0.01,
        'pineMinR': d['pineMinR'] >= 13.7,
        'shadowMoonAligned': abs(d.get('shadowLightDot', 0) - 1) < 0.01,
        'shadowRenders': d.get('shadowCoverage', 0) > 1.0,
        'shadowRightOfTree': (d.get('shadowDx') or 0) > 50,
        'shadowInFrontOfTree': (d.get('shadowDy') or 0) > 20,
        'noErrors': not d.get('errors')
    }
    bad = [k for k, v in checks.items() if not v]
    print('VERIFY', 'PASS' if not bad else 'FAIL ' + ','.join(bad))
    if bad:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
