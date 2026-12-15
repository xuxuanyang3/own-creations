#!/usr/bin/env python3
"""只读生日页自检：桌面/移动/无 WebGL 兜底。"""
import json
import sys
import os
import pathlib
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cdp

DESK = r"""
(async () => {
  const X = XMAS.app, sleep = ms => new Promise(r => setTimeout(r, ms));
  const out = {};
  const card = document.getElementById('card');
  out.initialCard = { open: card.classList.contains('is-open'), idx: document.getElementById('cardIndex').textContent.trim() };
  XMAS.debug.close(); await sleep(350);
  out.store = { mode: X.store.mode, persistent: X.store.persistent, ls: Object.keys(localStorage).length };
  out.captions = X.slides.slots.map(s => X.slides.caption(s.index));
  out.customCount = X.slides.slots.filter(s => X.slides.hasCustom(s.index)).length;
  out.meta = {
    replaceHidden: document.getElementById('cardReplace').hidden,
    resetHidden: document.getElementById('cardResetPhoto').hidden,
    titleEditable: document.getElementById('cardTitle').isContentEditable,
    greetTitleEditable: document.getElementById('greetTitle').isContentEditable,
    editButtons: document.querySelectorAll('#btnExport, #btnImport, #btnBatch, #btnReset').length,
  };
  X.tree.update(performance.now() / 1000, 0.016, X.app.camera);
  const w = X.tree.starMesh.getWorldPosition(new THREE.Vector3()).project(X.app.camera);
  const rect = X.app.canvas.getBoundingClientRect();
  out.starPick = XMAS.debug.pickAt((w.x + 1) / 2 * rect.width + rect.left, (1 - w.y) / 2 * rect.height + rect.top);
  const s0 = X.tree.starMesh.scale.x;
  X.tree.pulseHint(); out.hintActive0 = X.tree.hintActive;
  X.tree.update(performance.now() / 1000, 1.3, X.app.camera);
  const sMid = X.tree.starMesh.scale.x; out.hintActiveMid = X.tree.hintActive;
  X.tree.update(performance.now() / 1000, 1.5, X.app.camera);
  out.hint = { s0: +s0.toFixed(4), sMid: +sMid.toFixed(4), sEnd: +X.tree.starMesh.scale.x.toFixed(4) };
  out.writeRejected = (await X.store.setPhoto('p1', { dataUrl: 'data:image/png;base64,AAAA' })) === false;
  XMAS.debug.openPhoto(0); await sleep(320);
  out.photoTitle = document.getElementById('cardTitle').textContent;
  out.photoOpen = document.getElementById('card').classList.contains('is-open');
  XMAS.debug.close(); await sleep(300);
  XMAS.debug.openGreeting(); await sleep(320);
  out.greet = { title: document.getElementById('greetTitle').textContent, body: document.getElementById('greetBody').textContent, sig: document.getElementById('greetSig').textContent };
  XMAS.debug.close();
  try { out.dbs = (await indexedDB.databases()).map(d => d.name); } catch (e) { out.dbs = ['err']; }
  return JSON.stringify(out);
})()
"""

MOBILE = r"""
(async () => {
  const out = {};
  const doc = document.documentElement;
  out.viewport = { w: innerWidth, sw: doc.scrollWidth };
  out.overflow = doc.scrollWidth > innerWidth + 1;
  const btn = document.getElementById('enterBtn');
  out.entryEnabled = !btn.disabled;
  btn.click();
  await new Promise(r => setTimeout(r, 1900));
  out.started = document.body.classList.contains('is-started');
  out.stageOpacity = getComputedStyle(document.getElementById('scene')).opacity;
  out.audio = XMAS.app.audio.sourceLabel;
  const music = document.querySelector('[data-act=music]');
  music.click();
  out.musicPressed = music.getAttribute('aria-pressed');
  return JSON.stringify(out);
})()
"""

FALLBACK = r"""
(() => JSON.stringify({
  page: location.pathname.split('/').pop(),
  title: document.getElementById('greetTitle').textContent,
  body: document.getElementById('greetBody').textContent,
  sig: document.getElementById('greetSig').textContent,
  count: document.getElementById('grid').children.length,
  captions: [].slice.call(document.querySelectorAll('figcaption')).map(e => e.textContent),
  canvases: document.querySelectorAll('#grid canvas, #grid img').length,
  three: typeof window.THREE
}))()
"""

CASES = [
    ('view-desktop', cdp.BASE + '?shot=1&diag=1&open=2', 1440, 900, False, 1.5, 'index.html', [DESK]),
    ('view-mobile', cdp.BASE + '?diag=1', 390, 844, True, 1.5, 'index.html', [MOBILE]),
    ('view-nogl', cdp.BASE + '?nogl=1', 390, 844, True, 1.2, 'fallback.html', [FALLBACK]),
    ('view-fallback', cdp.BASE.replace('index.html', 'fallback.html'), 390, 844, True, 1.0, 'fallback.html', [FALLBACK]),
]


def _ghost_click_check(ws):
    """手机抬手时浏览器补发的 click 会落到刚出现的遮罩上：打开后 0.1s 内点一下必须不关闭，
    0.8s 之后再点才关闭。"""
    def ev(expr):
        r = ws.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
        return r.get('result', {}).get('value')

    def tap(x, y):
        for kind in ('mousePressed', 'mouseReleased'):
            ws.call('Input.dispatchMouseEvent', {'type': kind, 'x': x, 'y': y, 'button': 'left', 'clickCount': 1})
            time.sleep(0.03)

    ev('XMAS.debug.openGreeting()')
    time.sleep(0.1)
    tap(195, 176)
    time.sleep(0.4)
    kept = ev('JSON.stringify([XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden])')
    time.sleep(0.5)
    tap(195, 176)
    time.sleep(0.4)
    closed = ev('JSON.stringify([XMAS.Overlay.greetOpen, document.getElementById("greeting").hidden])')
    return {'ghostKept': kept, 'ghostClosed': closed}


def main():
    failures = []
    for name, url, w, h, mobile, settle, page_match, extra in CASES:
        r = cdp.run_case(name, url, width=w, height=h, mobile=mobile, settle=settle,
                         page_match=page_match, extra=extra)
        print('==', name, 'ready=', r.get('ready'), 'errors=', r.get('diag', {}).get('errors'))
        if r.get('error'):
            print('   error:', r['error'])
        data = None
        ex = r.get('extra') or []
        if ex and isinstance(ex[0], str):
            try:
                data = json.loads(ex[0])
            except Exception:
                print('   raw extra:', ex[0][:400])
        print('   data:', json.dumps(data, ensure_ascii=False) if data else None)
        print('   shot mean:', round((r.get('stats') or {}).get('mean', 0), 1))

        if name == 'view-desktop' and data:
            if data['initialCard']['idx'] != '03 / 09':
                failures.append(name + ': open=2 未打开照片卡')
            if data['store']['mode'] != 'fixed' or data['store']['persistent']:
                failures.append(name + ': store 非只读')
            if data['store']['ls'] != 0:
                failures.append(name + ': 写入了 localStorage')
            if data['customCount'] != 5:
                failures.append(name + ': 预设照片数应为 5，实际 %s' % data['customCount'])
            if data['captions'] != ['照片 %d' % i for i in range(1, 10)]:
                failures.append(name + ': 照片标题不符')
            if not data['meta']['replaceHidden'] or not data['meta']['resetHidden'] or data['meta']['editButtons']:
                failures.append(name + ': 编辑入口未隐藏')
            if data['meta']['titleEditable'] or data['meta']['greetTitleEditable']:
                failures.append(name + ': 文案仍可编辑')
            if not data['starPick'] or data['starPick'].get('kind') != 'star':
                failures.append(name + ': 星星不可点')
            if not data['writeRejected']:
                failures.append(name + ': 写入未被拒绝')
            if data['photoTitle'] != '照片 1':
                failures.append(name + ': 照片卡标题错误')
            if data['greet']['title'] != '爸，生日快乐' or '元旦回家' not in data['greet']['body']:
                failures.append(name + ': 祝福文案错误')
            h = data['hint']
            if not (h['sMid'] > h['s0'] * 1.02 and abs(h['sEnd'] - h['s0']) < h['s0'] * 0.02):
                failures.append(name + ': 星星呼吸提示异常 %s' % h)
            if data['dbs']:
                failures.append(name + ': 创建了 IndexedDB %s' % data['dbs'])
        if name == 'view-mobile' and data:
            if data['overflow']:
                failures.append(name + ': 横向溢出')
            if not data['entryEnabled'] or not data['started'] or data['stageOpacity'] != '1':
                failures.append(name + ': 进入流程异常 %s' % json.dumps(data, ensure_ascii=False))
        if name in ('view-nogl', 'view-fallback') and data:
            if data['page'] != 'fallback.html':
                failures.append(name + ': 未落到兜底页')
            if data['count'] != 9:
                failures.append(name + ': 兜底页照片数 %s' % data['count'])
            if data['three'] != 'undefined':
                failures.append(name + ': 兜底页仍加载了 THREE')
            if data['captions'] != ['照片 %d' % i for i in range(1, 10)]:
                failures.append(name + ': 兜底页标题不符')
            if data['title'] != '爸，生日快乐':
                failures.append(name + ': 兜底页标题不符')

    ghost = cdp.run_case('view-ghost', cdp.BASE + '?shot=1&diag=1', 390, 844, mobile=True,
                         settle=1.5, page_match='index.html', hook=_ghost_click_check)
    print('\n== view-ghost', json.dumps({k: v for k, v in ghost.items()
                                         if k in ('ghostKept', 'ghostClosed', 'hook_error')}, ensure_ascii=False))
    if ghost.get('hook_error'):
        failures.append('view-ghost: ' + ghost['hook_error'])
    if ghost.get('ghostKept') != '[true,false]':
        failures.append('view-ghost: 打开瞬间被误关 %s' % ghost.get('ghostKept'))
    if ghost.get('ghostClosed') != '[false,true]':
        failures.append('view-ghost: 遮罩点击不再关闭 %s' % ghost.get('ghostClosed'))

    print('\n=== summary ===')
    if failures:
        print('FAIL')
        for f in failures:
            print(' -', f)
        sys.exit(1)
    print('PASS')


if __name__ == '__main__':
    main()
