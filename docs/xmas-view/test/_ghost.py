import json, sys, time
sys.path.insert(0, r"E:\deepseek workspace\2\docs\xmas-view\test")
import cdp
BASE = "http://127.0.0.1:8791/index.html"

def ev(ws, expr):
    r = ws.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
    if 'exceptionDetails' in r:
        return 'EXC ' + json.dumps(r['exceptionDetails'])[:400]
    return r.get('result', {}).get('value')

def tap(ws, x, y):
    ws.call('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': x, 'y': y, 'button': 'left', 'clickCount': 1})
    time.sleep(0.03)
    ws.call('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': x, 'y': y, 'button': 'left', 'clickCount': 1})

def hook(ws):
    out = {}
    # 1) open greeting then immediate ghost click
    print('open:', ev(ws, 'XMAS.debug.openGreeting(); "opened"'))
    time.sleep(0.10)
    tap(ws, 195, 176)
    time.sleep(0.45)
    out['afterGhost'] = ev(ws, 'JSON.stringify([XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden])')
    # 2) after the guard window a real backdrop tap must still close
    time.sleep(0.5)
    tap(ws, 195, 176)
    time.sleep(0.45)
    out['afterReal'] = ev(ws, 'JSON.stringify([XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden])')
    print(json.dumps(out, ensure_ascii=False))
    return out

r = cdp.run_case('ghost-click', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, hook=hook)
print('hook_error:', r.get('hook_error'))