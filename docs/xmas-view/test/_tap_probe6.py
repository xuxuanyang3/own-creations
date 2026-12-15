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
    ev(ws, """(() => {
      window.__t0=[]; window.__t1=[]; window.__t2=[];
      var c = document.getElementById('scene');
      c.addEventListener('pointerdown', function(e){ window.__t0.push(performance.now()); }, true);
      c.addEventListener('pointerup', function(e){ window.__t1.push(performance.now()); }, true);
      document.addEventListener('click', function(e){ window.__t2.push([performance.now(), e.target.id || e.target.className]); }, true);
      window.__tap=0;
      XMAS.app.rig.tapCallback = function(){ window.__tap++; };
      return 'ok';
    })()""")
    time.sleep(0.4)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 195, 'y': 176}]})
    time.sleep(0.12)
    ws.call('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    time.sleep(0.8)
    print('times:', ev(ws, 'JSON.stringify({down: __t0, up: __t1, click: __t2, tap: __tap})'))
    return {}

r = cdp.run_case('tap-star6', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, hook=hook)
print('hook_error:', r.get('hook_error'))