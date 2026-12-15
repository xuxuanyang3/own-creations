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

def ev(ws, expr):
    r = ws.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
    if 'exceptionDetails' in r:
        ex = r['exceptionDetails']
        return 'EXC ' + json.dumps(ex)[:300]
    return r.get('result', {}).get('value')

def hook(ws):
    ws.call('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 2})
    ev(ws, "window.__tap=0; window.__err=[]; window.addEventListener('error', function(e){ __err.push(String(e.message)); }); 'ok'")
    time.sleep(0.3)
    x, y = json.loads(ev(ws, FIND))
    print('pickAt before:', ev(ws, 'JSON.stringify(XMAS.debug.pickAt(%d,%d))' % (x, y)))
    print('overlay before:', ev(ws, 'JSON.stringify([XMAS.Overlay.open, XMAS.Overlay.greetOpen])'))
    ws.call('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    time.sleep(0.05)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    time.sleep(0.15)
    print('at 150ms:', ev(ws, 'JSON.stringify([XMAS.Overlay.open, XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden])'))
    time.sleep(1.0)
    print('at 1150ms:', ev(ws, 'JSON.stringify([XMAS.Overlay.open, XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden])'))
    print('errors:', ev(ws, 'JSON.stringify(window.__err)'))
    return {'star': [x, y]}

r = cdp.run_case('tap-star2', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, hook=hook)
print('hook_error:', r.get('hook_error'))