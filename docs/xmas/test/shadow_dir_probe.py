"""沿“远离月亮”方向采样地面亮度，验证树影方向与是否被投影盒截断。"""
import json, sys
import cdp

JS = r"""
(() => {
  const X = XMAS.app; const cam = X.app.camera;
  X.tree.update(performance.now() / 1000, 0.016, cam);
  const r = X.app.renderer, gl = r.getContext();
  r.render(X.app.scene, cam);
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const buf = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const lum = (x, y) => {
    const xi = Math.max(0, Math.min(w - 1, Math.round(x))), yi = Math.max(0, Math.min(h - 1, Math.round(y)));
    const i = (yi * w + xi) * 4;
    return 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2];
  };
  const s = new THREE.Vector3(0.35, 0, 0.89).normalize();
  const sample = (dir, dist) => {
    const p = new THREE.Vector3(dir.x * dist, 0.02, dir.z * dist);
    const q = p.clone().project(cam);
    return +lum((q.x * 0.5 + 0.5) * w, (1 - (q.y * 0.5 + 0.5)) * h).toFixed(1);
  };
  const dists = [1.2, 2.0, 2.8, 3.6, 4.4, 5.2, 6.0, 6.8, 7.6, 8.4];
  const along = dists.map((d) => sample(s, d));
  const opp = dists.map((d) => sample(s.clone().negate(), d));
  const base = new THREE.Vector3(0, 0.05, 0).project(cam);
  const tip = new THREE.Vector3(0, 3.4, 0).project(cam);
  const sh = X.app.scene.children.find((o) => o.isDirectionalLight && o.castShadow);
  return JSON.stringify({
    along, opp,
    baseY: +((1 - (base.y * 0.5 + 0.5)) * h).toFixed(0),
    tipY: +((1 - (tip.y * 0.5 + 0.5)) * h).toFixed(0),
    light: sh ? sh.position.toArray().map((v) => +v.toFixed(1)) : null,
    box: sh ? [sh.shadow.camera.left, sh.shadow.camera.right, sh.shadow.camera.top, sh.shadow.camera.bottom] : null,
    i: sh ? sh.intensity : null
  });
})()
"""

def main():
    r = cdp.run_case('shadowdir', cdp.BASE + '?shot=1&pose=-0.36,1.6,10.7', 1280, 800, settle=1.1, extra=[JS])
    raw = r.get('extra') or []
    print(raw[0] if raw else ('NO DATA', r.get('error')))

if __name__ == '__main__':
    main()
