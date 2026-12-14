#!/usr/bin/env python3
"""用 CDP 驱动无头 Edge：每个场景独立浏览器进程，真实截图 + 运行时诊断。"""
import base64
import json
import os
import pathlib
import socket
import struct
import subprocess
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pngstats import stats  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDGE = os.environ.get('EDGE_BIN') or r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
BASE = pathlib.Path(ROOT, 'index.html').as_uri()
OUT = os.path.join(ROOT, 'test', 'out')
os.makedirs(OUT, exist_ok=True)


class WS:
    def __init__(self, port, path):
        self.port = port
        self.sock = socket.create_connection(('127.0.0.1', port), timeout=240)
        self.sock.settimeout(240)
        key = base64.b64encode(os.urandom(16)).decode()
        req = ('GET %s HTTP/1.1\r\nHost: 127.0.0.1:%d\r\nUpgrade: websocket\r\n'
               'Connection: Upgrade\r\nSec-WebSocket-Key: %s\r\n'
               'Sec-WebSocket-Version: 13\r\n\r\n') % (path, port, key)
        self.sock.sendall(req.encode())
        data = b''
        while b'\r\n\r\n' not in data:
            data += self.sock.recv(4096)
        if b'101' not in data.split(b'\r\n')[0]:
            raise RuntimeError('ws handshake failed: ' + repr(data[:200]))
        self.buf = b''
        self.next_id = 0
        self.events = []
        self.frag = None

    def _frame(self, payload, opcode=1):
        mask = os.urandom(4)
        n = len(payload)
        head = bytes([0x80 | opcode])
        if n < 126:
            head += bytes([0x80 | n])
        elif n < 65536:
            head += bytes([0x80 | 126]) + struct.pack('>H', n)
        else:
            head += bytes([0x80 | 127]) + struct.pack('>Q', n)
        raw = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        return head + mask + raw

    def send(self, method, params=None):
        self.next_id += 1
        msg_id = self.next_id
        self.sock.sendall(self._frame(json.dumps({'id': msg_id, 'method': method,
                                                   'params': params or {}}).encode()))
        return msg_id

    def _next(self, deadline):
        while True:
            if len(self.buf) >= 2:
                b0, b1 = self.buf[0], self.buf[1]
                fin = bool(b0 & 0x80)
                opcode = b0 & 0x0F
                n = b1 & 0x7F
                pos = 2
                if n == 126:
                    if len(self.buf) >= 4:
                        n = struct.unpack('>H', self.buf[2:4])[0]
                        pos = 4
                elif n == 127:
                    if len(self.buf) >= 10:
                        n = struct.unpack('>Q', self.buf[2:10])[0]
                        pos = 10
                known = (not (pos == 2 and n == 126)) and (not (pos == 2 and n == 127))
                if known and len(self.buf) >= pos + n:
                    payload = self.buf[pos:pos + n]
                    self.buf = self.buf[pos + n:]
                    return fin, opcode, payload
            if time.time() > deadline:
                raise TimeoutError('ws read timeout')
            chunk = self.sock.recv(1 << 16)
            if not chunk:
                raise RuntimeError('ws closed')
            self.buf += chunk

    def wait(self, msg_id, deadline):
        while True:
            fin, opcode, payload = self._next(deadline)
            if opcode == 9:
                self.sock.sendall(self._frame(payload, opcode=10))
                continue
            if opcode == 8:
                raise RuntimeError('ws closed by peer')
            if opcode == 1:
                if not fin:
                    self.frag = (self.frag or b'') + payload
                    continue
                if self.frag:
                    payload = self.frag + payload
                    self.frag = None
                try:
                    msg = json.loads(payload.decode('utf-8'))
                except Exception:
                    continue
                if msg.get('id') == msg_id:
                    if 'error' in msg:
                        raise RuntimeError('cdp error: ' + json.dumps(msg['error'])[:300])
                    return msg.get('result', {})
                if 'method' in msg:
                    self.events.append(msg)

    def call(self, method, params=None, timeout=40):
        return self.wait(self.send(method, params), time.time() + timeout)


def http_json(path, port):
    with urllib.request.urlopen('http://127.0.0.1:%d%s' % (port, path), timeout=5) as r:
        return json.loads(r.read().decode('utf-8'))


DIAG_EXPR = r"""(() => {
  try {
    const c = document.getElementById('scene');
    const A = window.XMAS && XMAS.App;
    const app = window.XMAS && XMAS.app;
    return {
      ready: !!window.__xmasReady,
      errors: (window.__errors || []).slice(0, 8),
      canvas: [c.width, c.height],
      calls: A && A.renderer ? A.renderer.info.render.calls : -1,
      tris: A && A.renderer ? A.renderer.info.render.triangles : -1,
      pickables: app ? app.orn.pickables.length + app.tree.pickables.length : -1,
      fps: A ? Math.round(A.fps) : -1,
      quality: A ? A.qualityLevel : -1,
      body: document.body.className,
      card: !document.getElementById('card').hidden,
      greet: !document.getElementById('greeting').hidden,
      cardImg: document.getElementById('cardImg').className,
      entryHidden: document.getElementById('entry').classList.contains('is-gone')
    };
  } catch (e) { return { evalError: String((e && e.stack) || e) }; }
})()"""


def run_case(name, url, width=1440, height=900, mobile=False, settle=2.6, extra=None, portoff=0, page_match='index.html', hook=None):
    profile = os.path.join(OUT, 'prof-' + name)
    subprocess.run(['cmd', '/c', 'rmdir', '/s', '/q', profile], capture_output=True)
    import random as _rnd
    port = 10500 + _rnd.randrange(0, 3000) + portoff
    proc = subprocess.Popen([EDGE, '--headless=new', '--no-sandbox', '--no-first-run',
                             '--no-default-browser-check', '--disable-sync', '--disable-extensions',
                             '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
                             '--hide-scrollbars', '--remote-debugging-port=%d' % port,
                             '--user-data-dir=' + profile,
                             '--window-size=%d,%d' % (width, height), url],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ws = None
    out = {'name': name}
    try:
        page = None
        for _ in range(80):
            time.sleep(0.25)
            try:
                for t in http_json('/json/list', port):
                    if t.get('type') == 'page' and page_match in (t.get('url') or ''):
                        page = t
                        break
            except Exception:
                continue
            if page:
                break
        if not page:
            return dict(out, error='page target not found')
        print('[cdp] page', page.get('url')[:50]);
        ws = WS(port, page['webSocketDebuggerUrl'].split('%d' % port, 1)[1])
        print('[cdp] ws connected')
        ws.call('Page.enable'); print('[cdp] page.enabled')
        ws.call('Runtime.enable'); print('[cdp] runtime.enabled')
        ws.call('Log.enable')
        ws.call('Emulation.setDeviceMetricsOverride',
                {'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': mobile})
        ready = False
        deadline = time.time() + 35
        while time.time() < deadline:
            time.sleep(0.5)
            r = ws.call('Runtime.evaluate', {'expression': 'window.__xmasReady === true',
                                             'returnByValue': True})
            if r.get('result', {}).get('value'):
                ready = True
                break
        print('[cdp] ready=', ready); time.sleep(settle)
        if hook:
            try:
                out.update(hook(ws) or {})
            except Exception as exc:
                out['hook_error'] = '%s: %s' % (type(exc).__name__, str(exc)[:300])
        extra_out = []
        if extra:
            for expr in extra:
                er = ws.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
                extra_out.append(er.get('result', {}).get('value'))
                if er.get('result', {}).get('value') is None:
                    import json as _j
                    print('EXTRA RAW:', _j.dumps(er)[:600])
                if er.get('exceptionDetails'):
                    ex = er['exceptionDetails']
                    print('EXTRA EXC:', str(ex.get('text'))[:200], str((ex.get('exception') or {}).get('description'))[:400])
                time.sleep(0.7)
        print('[cdp] extras done'); diag = ws.call('Runtime.evaluate', {'expression': DIAG_EXPR, 'returnByValue': True})
        png = ws.call('Page.captureScreenshot', {'format': 'png', 'fromSurface': True})
        fp = os.path.join(OUT, name + '.png')
        with open(fp, 'wb') as f:
            f.write(base64.b64decode(png['data']))
        out.update({'ready': ready, 'diag': diag.get('result', {}).get('value'), 'stats': stats(fp), 'extra': extra_out})

        errs = []
        for ev in ws.events:
            m = ev.get('method')
            if m == 'Runtime.exceptionThrown':
                d = ev['params'].get('exceptionDetails', {})
                errs.append('EXC ' + str(d.get('text'))[:160] + ' @' + str(d.get('url'))[-40:] + ':' + str(d.get('lineNumber')))
            elif m == 'Log.entryAdded':
                e = ev['params'].get('entry', {})
                if e.get('level') == 'error':
                    errs.append('LOG ' + str(e.get('text'))[:160])
            elif m == 'Runtime.consoleAPICalled' and ev['params'].get('type') == 'error':
                errs.append('CONSOLE ' + str(ev['params'].get('args'))[:160])
        out['console'] = errs[:12]
    except Exception as exc:
        out['error'] = '%s: %s' % (type(exc).__name__, str(exc)[:300])
    finally:
        try:
            if ws:
                ws.sock.close()
        except Exception:
            pass
        subprocess.run(['taskkill', '/F', '/T', '/PID', str(proc.pid)], capture_output=True)
    return out


def main():
    only = sys.argv[1] if len(sys.argv) > 1 else ''
    cases = [
        ('base', BASE + '?shot=1&diag=1', 1440, 900, False, 2.8, None),
        ('close', BASE + '?shot=1&diag=1&pose=0.6,1.2,5.4', 1440, 900, False, 2.8, None),
        ('entry', BASE + '?diag=1', 1440, 900, False, 3.8, None),
        ('card', BASE + '?shot=1&diag=1&open=0', 1440, 900, False, 2.8, None),
        ('greet', BASE + '?shot=1&diag=1&open=99', 1440, 900, False, 2.8, None),
        ('mobile', BASE + '?shot=1&diag=1', 390, 844, True, 3.4, None),
        ('hover', BASE + '?shot=1&diag=1', 1440, 900, False, 3.2,
         ['XMAS.debug.openPhoto(2)', 'document.getElementById("card").hidden = true; '
          'document.getElementById("card").style.transition = "none"']),
    ]
    results = []
    for i, (name, url, w, h, mob, settle, extra) in enumerate(cases):
        if only and only != name:
            continue
        r = run_case(name, url, w, h, mob, settle, extra, portoff=i)
        results.append(r)
        print(json.dumps(r, ensure_ascii=False), flush=True)
    print('DONE')


if __name__ == '__main__':
    main()