import json, sys, time
sys.path.insert(0, r"E:\deepseek workspace\2\docs\xmas-view\test")
import cdp
BASE = "http://127.0.0.1:8791/index.html"

SETUP = """(() => {
  window.__ev = [];
  function rec(e) {
    var t = e.target;
    window.__ev.push(e.type + '@' + (t && t.id ? '#' + t.id : (t && t.className ? '.' + String(t.className).split(' ')[0] : '?')));
  }
  ['pointerdown','pointerup','click'].forEach(function (k) { document.addEventListener(k, rec, true); });
  return 'ok';
})()"""

FIND = """(() => {
  try {
    var A = window.XMAS && XMAS.app;
    var stars = A.tree.pickables.filter(function (p) { return p.userData && p.userData.kind === 'star'; });
    var v = new THREE.Vector3();
    stars[0].getWorldPosition(v);
    v.project(A.rig.camera);
    return JSON.stringify([Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]);
  } catch (e) { return 'ERR ' + e; }
})()"""

STATE = """(() => JSON.stringify({
  card: XMAS.Overlay.open, greet: XMAS.Overlay.greetOpen,
  cardHidden: document.getElementById('card').hidden,
  greetHidden: document.getElementById('greeting').hidden,
  ev: window.__ev.slice(0, 14)
}))()"""

def hook(ws):
    ws.call('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 2})
    ws.call('Runtime.evaluate', {'expression': SETUP, 'returnByValue': True})
    time.sleep(0.4)
    r = ws.call('Runtime.evaluate', {'expression': FIND, 'returnByValue': True})
    pt = r.get('result', {}).get('value')
    print('star at', pt)
    if not pt or str(pt).startswith('ERR'):
        return {'error': 'star not found: %s' % pt}
    x, y = json.loads(pt)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    time.sleep(0.06)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    time.sleep(1.0)
    st = ws.call('Runtime.evaluate', {'expression': STATE, 'returnByValue': True})
    out = json.loads(st['result']['value'])
    print('after tap:', json.dumps(out, ensure_ascii=False))
    return out

r = cdp.run_case('tap-star', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, hook=hook)
print('case:', json.dumps({k: v for k, v in r.items() if k not in ('diag', 'stats', 'console')}, ensure_ascii=False))