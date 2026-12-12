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

  // 3) 永远正对镜头：组四元数与相机一致
  out.billboardDeg = +(s.starGroup.quaternion.angleTo(X.app.camera.quaternion) * 180 / Math.PI).toFixed(2);

  // 4) 柔和光源
  out.light = { color: '#' + s.starLight.color.getHexString(), intensity: +s.starLight.intensity.toFixed(2), distance: s.starLight.distance };
  out.starMat = { color: '#' + s.starMesh.material.color.getHexString(), emissive: '#' + s.starMesh.material.emissive.getHexString(), metalness: s.starMesh.material.metalness, roughness: s.starMesh.material.roughness };
  out.errors = (window.__diag && window.__diag.errors || []).slice(0, 3);
  return JSON.stringify(out);
})()
"""


def main():
    r = cdp.run_case('verify', BASE + 'index.html?shot=1&diag=1', 1440, 900, settle=0.7, extra=[JS])
    print(json.dumps(r.get('extra'), ensure_ascii=False))


if __name__ == '__main__':
    main()
