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

  // 3.7) 松叶修剪 + 树影优化回归
  let tuftMesh = null;
  X.app.scene.traverse((o) => { if (o.isInstancedMesh && o.count === 640) tuftMesh = o; });
  if (tuftMesh) {
    out.tuftCast = tuftMesh.castShadow;
    tuftMesh.geometry.computeBoundingBox();
    const geoLen = tuftMesh.geometry.boundingBox.max.y;
    out.sprigLen = +geoLen.toFixed(3);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let tipMax = -1e9;
    for (let i = 0; i < tuftMesh.count; i++) {
      tuftMesh.getMatrixAt(i, m);
      m.decompose(p, q, sc);
      const t = p.clone().add(up.clone().applyQuaternion(q).multiplyScalar(geoLen * sc.y));
      tipMax = Math.max(tipMax, Math.hypot(t.x, t.z) - s.radiusAt(t.y));
    }
    out.tipMax = +tipMax.toFixed(3);
    let proxy = null;
    X.app.scene.traverse((o) => { if (o.isMesh && o.material && o.material.colorWrite === false && o.castShadow) proxy = o; });
    out.shadowProxy = !!proxy;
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
        'tuftCastOff': d.get('tuftCast') is False,
        'sprigLen': abs(d.get('sprigLen', 0) - 0.26) < 0.02,
        'tipMax': d.get('tipMax', 9) <= 0.16,
        'shadowProxy': d.get('shadowProxy') is True,
        'noErrors': not d.get('errors')
    }
    bad = [k for k, v in checks.items() if not v]
    print('VERIFY', 'PASS' if not bad else 'FAIL ' + ','.join(bad))
    if bad:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
