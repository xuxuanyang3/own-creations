import json, sys, time
sys.path.insert(0, r"E:\deepseek workspace\2\docs\xmas-view\test")
import cdp
BASE = "http://127.0.0.1:8791/index.html"

FIND = """(() => {
  var A = window.XMAS && XMAS.app;
  var stars = A.tree.pickables.filter(function (p) { return p.userData && p.userData.kind === 'star'; });
  var v = new THREE.Vector3();
  stars[0].getWorldPosition(v);
  v.project(A.rig.camera);
  return JSON.stringify([Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]);
})()"""

PATCH = """(() => {
  window.__log = [];
  var A = window.XMAS;
  var oOG = A.Overlay.openGreeting;
  A.Overlay.openGreeting = function () {
    window.__log.push('openGreeting called');
    try { return oOG.apply(this, arguments); } catch (e) { window.__log.push('openGreeting throw ' + e); throw e; }
  };
  var oChime = A.Audio && A.Audio.chime;
  if (oChime) A.Audio.chime = function (k) {
    window.__log.push('chime ' + k);
    try { return oChime.apply(this, arguments); } catch (e) { window.__log.push('chime throw ' + e); }
  };
  var rig = A.app.rig;
  var oTap = rig.tapCallback;
  rig.tapCallback = function (x, y) {
    window.__log.push('tap ' + Math.round(x) + ',' + Math.round(y) + ' pick=' + JSON.stringify(A.debug.pickAt(x, y)));
    return oTap.apply(this, arguments);
  };
  return 'patched';
})()"""

def ev(ws, expr):
    r = ws.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
    if 'exceptionDetails' in r:
        return 'EXC ' + json.dumps(r['exceptionDetails'])[:300]
    return r.get('result', {}).get('value')

def hook(ws):
    ws.call('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 2})
    print('patch:', ev(ws, PATCH))
    time.sleep(0.3)
    x, y = json.loads(ev(ws, FIND))
    ws.call('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    time.sleep(0.05)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    time.sleep(1.2)
    print('log:', ev(ws, 'JSON.stringify(window.__log)'))
    print('state:', ev(ws, 'JSON.stringify([XMAS.Overlay.open, XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden])'))
    return {}

r = cdp.run_case('tap-star3', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, hook=hook)
print('hook_error:', r.get('hook_error'))