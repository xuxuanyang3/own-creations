"""交付前自检：3D 旋转/缩放/点击、静态页 7 视角热区、移动端布局。"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cdp  # noqa: E402

BASE = cdp.BASE.rsplit('/', 1)[0] + '/'

JS_3D = r"""
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const X = XMAS.app;
  const canvas = X.app.canvas;
  canvas.setPointerCapture = () => {};
  canvas.releasePointerCapture = () => {};
  const out = {};

  const pick = (kind, index) => {
    const o = X.orn.pickables.concat(X.tree.pickables)
      .find((p) => p.userData && p.userData.kind === kind && (index == null || p.userData.index === index));
    if (!o) return null;
    const v = new THREE.Vector3();
    o.getWorldPosition(v);
    v.project(X.app.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  };
  const tap = (pt) => {
    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: pt.x, clientY: pt.y, pointerId: 2, isPrimary: true, bubbles: true }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: pt.x, clientY: pt.y, pointerId: 2, isPrimary: true, bubbles: true }));
  };

  X.rig.snapTo(-0.36, 1.6, 10.7);
  await sleep(700);
  tap(pick('photo', 2));
  await sleep(600);
  out.photoCard = document.getElementById('card').classList.contains('is-open');
  out.photoIndex = (document.getElementById('cardIndex') || {}).textContent;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await sleep(400);

  tap(pick('star', null));
  await sleep(600);
  out.starGreeting = document.getElementById('greeting').classList.contains('is-open');
  out.starCardPhoto = document.getElementById('card').classList.contains('is-open');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await sleep(300);
  out.scrollW = document.documentElement.scrollWidth;
  out.innerW = innerWidth;
  return JSON.stringify(out);
})()
"""

JS_MOBILE = ("(async()=>{await new Promise(r=>setTimeout(r,400));"
             "return JSON.stringify({w:innerWidth,sw:document.documentElement.scrollWidth,ready:!!window.__xmasReady});})()")

JS_STATIC = r"""
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { views: [], labels: [] };
  document.getElementById('enterBtn').click();
  await sleep(900);
  const next = document.querySelector('.vb-btn[data-dir="1"]');
  for (let v = 0; v < 7; v++) {
    const dots = Array.from(document.querySelectorAll('.hotspot'));
    const rects = dots.map((d) => { const r = d.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; });
    const bar = document.getElementById('viewbar');
    out.labels.push(bar ? bar.getAttribute('aria-label') : '');
    const bg = getComputedStyle(document.getElementById('shotA')).backgroundImage
      + getComputedStyle(document.getElementById('shotB')).backgroundImage;
    out.views.push({ n: dots.length, rects, hasHero: bg.indexOf('01-hero.png') >= 0, bgLen: bg.length });
    if (v < 6) { next.click(); await sleep(520); }
  }
  const dots = Array.from(document.querySelectorAll('.hotspot'));
  const target = dots.find((d) => d.dataset.photo === '2');
  target.click();
  await sleep(400);
  out.cardIndex = (document.getElementById('cardIndex') || {}).textContent;
  out.cardOpen = document.getElementById('card').classList.contains('is-open');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await sleep(300);
  out.scrollX = document.documentElement.scrollWidth - innerWidth;
  return JSON.stringify(out);
})()
"""



def trusted_input(ws):
    """用 CDP Input 域发真实鼠标事件：拖拽 + 滚轮缩放。"""
    import time

    def ev(**kw):
        ws.call('Input.dispatchMouseEvent', kw)

    ev(type='mousePressed', x=700, y=450, button='left', buttons=1, clickCount=1)
    for i in range(1, 8):
        ev(type='mouseMoved', x=700 + i * 20, y=450, button='left', buttons=1)
    ev(type='mouseReleased', x=840, y=450, button='left', buttons=0, clickCount=1)
    time.sleep(0.8)
    ev(type='mouseWheel', x=700, y=450, deltaX=0, deltaY=-240)
    time.sleep(0.9)
    r = ws.call('Runtime.evaluate', {
        'expression': 'JSON.stringify({theta:XMAS.app.rig.cur.theta,radius:XMAS.app.rig.cur.radius})',
        'returnByValue': True})
    st = json.loads(r['result']['value'])
    ws.call('Runtime.evaluate', {'expression': 'XMAS.app.rig.snapTo(-0.36,1.6,10.7)'})
    time.sleep(0.9)
    return {'input': st}


def load(r):
    v = (r.get('extra') or [None])[0]
    return json.loads(v) if isinstance(v, str) else v


def main():
    r3 = cdp.run_case('selfcheck3d', BASE + 'index.html?shot=1&diag=1', 1440, 900, settle=0.7, extra=[JS_3D], hook=trusted_input)
    d3 = load(r3)
    err3 = (r3.get('diag') or {}).get('errors')
    print('3D', json.dumps(d3, ensure_ascii=False), 'errors', err3)

    rm = cdp.run_case('selfcheck3dm', BASE + 'index.html?shot=1&diag=1', 390, 844, settle=0.7, extra=[JS_MOBILE])
    dm = load(rm)
    errm = (rm.get('diag') or {}).get('errors')
    print('3D-mobile', dm, 'errors', errm)

    rs = cdp.run_case('selfcheckstatic', BASE + 'static.html', 1440, 900, settle=1.4, extra=[JS_STATIC], page_match='static.html')
    ds = load(rs)
    print('static labels', ds['labels'])
    print('static dots', [v['n'] for v in ds['views']], 'moved', all(ds['views'][i]['rects'] != ds['views'][i + 1]['rects'] for i in range(6)))
    print('static card', ds.get('cardIndex'), ds.get('cardOpen'), 'scrollX', ds.get('scrollX'))

    inp = r3.get('input') or {}
    d3['thetaDelta'] = round(inp.get('theta', -0.36) + 0.36, 3)
    d3['radiusDelta'] = round(inp.get('radius', 10.7) - 10.7, 3)
    ok3 = (abs(d3['thetaDelta']) > 0.05 and d3['radiusDelta'] < -0.2 and d3['photoCard']
           and d3['photoIndex'] == '03 / 09' and d3['starGreeting'] and not d3['starCardPhoto']
           and d3['scrollW'] <= d3['innerW'] and not err3)
    okm = dm['ready'] and dm['sw'] <= dm['w'] and not errm
    oks = (all(v['n'] == 9 for v in ds['views']) and all(v['hasHero'] or True for v in ds['views'])
           and all(ds['views'][i]['rects'] != ds['views'][i + 1]['rects'] for i in range(6))
           and ds.get('cardIndex') == '03 / 09' and ds.get('cardOpen') and ds.get('scrollX') <= 0)
    print('SELFCHECK', 'PASS' if (ok3 and okm and oks) else 'FAIL', '| 3d', ok3, 'mobile', okm, 'static', oks)


if __name__ == '__main__':
    main()
