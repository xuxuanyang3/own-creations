"""树影与松针突出度量化：在首页 pose 渲染一帧读像素（纯 JS 统计，仅回传标量）。"""
import json, sys
import cdp

JS = r"""
(() => {
  const X = XMAS.app; const cam = X.app.camera;
  X.tree.update(performance.now() / 1000, 0.016, cam);
  let tufts = null;
  X.app.scene.traverse((o) => { if (o.isInstancedMesh && o.count === 640) tufts = o; });
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tips = [];
  let geoLen = 0;
  if (tufts) {
    tufts.geometry.computeBoundingBox();
    geoLen = tufts.geometry.boundingBox.max.y;
    for (let i = 0; i < tufts.count; i++) {
      tufts.getMatrixAt(i, m);
      m.decompose(p, q, sc);
      const len = geoLen * sc.y;
      const t = p.clone().add(up.clone().applyQuaternion(q).multiplyScalar(len));
      tips.push(Math.hypot(t.x, t.z) - X.tree.radiusAt(t.y));
    }
  }
  tips.sort((a, b) => a - b);
  const q95 = tips.length ? tips[Math.floor(tips.length * 0.95)] : 0;

  const r = X.app.renderer, gl = r.getContext();
  r.render(X.app.scene, X.app.camera);
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const buf = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.2126 * buf[i * 4] + 0.7152 * buf[i * 4 + 1] + 0.0722 * buf[i * 4 + 2];
  const x0 = Math.floor(w * 0.1), x1 = Math.floor(w * 0.9);
  const y0 = Math.floor(h * 0.38), y1 = Math.floor(h * 0.98);   // readPixels 原点在左下
  let sum = 0, cnt = 0, dark = 0, edge = 0, eTot = 0;
  const ys = [];
  for (let y = y0; y < y1 - 1; y++) for (let x = x0; x < x1 - 1; x++) {
    const v = lum[y * w + x]; sum += v; cnt++; if (v < 18) dark++;
    const g = Math.max(Math.abs(lum[y * w + x + 1] - v), Math.abs(lum[(y + 1) * w + x] - v));
    if (g > 10) edge++;
    eTot++;
  }
  const key = X.app.scene.children.find((o) => o.isDirectionalLight && o.castShadow);
  return JSON.stringify({
    geoLen: +geoLen.toFixed(3),
    tips: { max: +Math.max(...tips).toFixed(3), p95: +q95.toFixed(3), over10: tips.filter((v) => v > 0.10).length, over16: tips.filter((v) => v > 0.16).length },
    ground: { mean: +(sum / cnt).toFixed(2), darkFrac: +(dark / cnt).toFixed(4), edgeFrac: +(edge / eTot).toFixed(4) },
    shadow: key ? { map: key.shadow.mapSize.x, bias: +key.shadow.bias.toFixed(5), normalBias: key.shadow.normalBias, box: [key.shadow.camera.left, key.shadow.camera.right, key.shadow.camera.top, key.shadow.camera.bottom], keyIntensity: key.intensity, tuftCast: tufts ? tufts.castShadow : null } : null,
    errors: (window.__diag && window.__diag.errors || []).slice(0, 3)
  });
})()
"""

def run(tag, base='file'):
    url = (cdp.BASE if base != 'live' else 'https://xuxuanyang3.github.io/own-creations/xmas/') + '?shot=1&pose=0.35,1.5,11'
    r = cdp.run_case('probe-' + tag, url, width=1280, height=800, settle=1.2, extra=[JS])
    raw = r.get('extra') or []
    print(tag, raw[0] if raw else ('NO DATA', r.get('error')))
    return json.loads(raw[0]) if raw else None

if __name__ == '__main__':
    run(sys.argv[1] if len(sys.argv) > 1 else 'base', sys.argv[2] if len(sys.argv) > 2 else 'file')
