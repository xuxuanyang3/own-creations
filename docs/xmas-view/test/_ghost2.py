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
    # 控制组：关掉拦截，模拟修复前的行为
    ev(ws, 'XMAS.debug.openGreeting()')
    time.sleep(0.10)
    ev(ws, 'XMAS.Overlay._swallowUntil = 0')
    tap(ws, 195, 176)
    time.sleep(0.45)
    out['control'] = ev(ws, 'JSON.stringify([XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden])')
    # 修复组：photo card
    ev(ws, 'XMAS.Overlay.closeGreeting(); XMAS.debug.openPhoto(2)')
    time.sleep(0.10)
    tap(ws, 195, 176)
    time.sleep(0.45)
    out['photoGuard'] = ev(ws, 'JSON.stringify([XMAS.Overlay.open, document.getElementById("card").hidden])')
    print(json.dumps(out, ensure_ascii=False))
    return out

r = cdp.run_case('ghost-control', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, hook=hook)
print('hook_error:', r.get('hook_error'))