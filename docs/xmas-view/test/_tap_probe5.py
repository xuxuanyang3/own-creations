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
    print('direct onTap:', ev(ws, '(() => { XMAS.app.rig.tapCallback(195,176); return JSON.stringify([XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden]); })()'))
    time.sleep(0.5)
    print('direct state:', ev(ws, 'JSON.stringify([XMAS.Overlay.open, XMAS.Overlay.greetOpen])'))
    ev(ws, 'XMAS.Overlay.closeGreeting(); XMAS.Overlay.close(); window.__t=0; XMAS.app.rig.tapCallback=function(){window.__t=1;};')
    time.sleep(0.4)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 195, 'y': 176}]})
    time.sleep(0.12)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    time.sleep(0.6)
    print('tap callback fired:', ev(ws, 'window.__t'))
    return {}

r = cdp.run_case('tap-star5', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, hook=hook)
print('hook_error:', r.get('hook_error'))