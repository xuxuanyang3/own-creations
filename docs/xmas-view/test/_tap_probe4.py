import json, sys, time
sys.path.insert(0, r"E:\deepseek workspace\2\docs\xmas-view\test")
import cdp
BASE = "http://127.0.0.1:8791/index.html"

def ev(ws, expr):
    r = ws.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
    if 'exceptionDetails' in r:
        return 'EXC ' + json.dumps(r['exceptionDetails'])[:400]
    return r.get('result', {}).get('value')

def hook(ws):
    ws.call('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 2})
    time.sleep(0.3)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 195, 'y': 176}]})
    time.sleep(0.15)
    print('during:', ev(ws, 'JSON.stringify({ps: XMAS.app.rig.pointers.size, drag: !!XMAS.app.rig._drag, dragMoved: XMAS.app.rig._drag && XMAS.app.rig._drag.moved})'))
    ws.call('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    time.sleep(0.6)
    print('after:', ev(ws, 'JSON.stringify({ps: XMAS.app.rig.pointers.size, greet: XMAS.Overlay.greetOpen})'))
    return {}

r = cdp.run_case('tap-star4', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, hook=hook)
print('console:', json.dumps([c for c in r.get('console', []) if 'CORS' not in c and 'ERR_FAILED' not in c])[:800])