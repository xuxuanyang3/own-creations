"""P0 行为回归：照片卡只响一次、星星开问候卡且只响一次、clearAll 不抛错、?open=abc 不锁死。"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cdp  # noqa: E402

STATIC = 'file:///E:/deepseek%20workspace/2/static.html'

JS_STATIC = """
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let chimes = [];
  const orig = XMAS.Audio && XMAS.Audio.chime;
  if (XMAS.Audio) XMAS.Audio.chime = (k) => { chimes.push(k); return orig ? orig.call(XMAS.Audio, k) : null; };
  document.getElementById('enterBtn').click();
  await sleep(900);
  const dots = Array.from(document.querySelectorAll('.hotspot'));
  dots[2].click();
  await sleep(400);
  const afterPhoto = chimes.slice();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await sleep(300);
  dots[8].click();
  await sleep(400);
  const afterStar = chimes.slice();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await sleep(200);
  let clearErr = null;
  let count = -1;
  let custom = -1;
  try {
    await XMAS.Slides.clearAll();
    count = XMAS.Slides.count();
    custom = XMAS.Slides.slots.filter((s) => XMAS.Slides.hasCustom(s.index)).length;
  } catch (e) {
    clearErr = String(e && e.message || e);
  }
  return JSON.stringify({ afterPhoto, afterStar, clearErr, count, custom });
})()
"""

JS_OPEN = """
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(2200);
  const card = document.getElementById('card');
  const overlay = XMAS.Overlay;
  return JSON.stringify({
    cardOpen: !!(card && card.classList.contains('is-open')),
    overlayOpen: !!(overlay && overlay.isOpen),
    enterEnabled: !document.getElementById('enterBtn').disabled
  });
})()
"""


def main():
    r1 = cdp.run_case('p0static', STATIC, 1440, 900, settle=1.6, extra=[JS_STATIC], page_match='static.html')
    e1 = (r1.get('extra') or [None])[0]
    print('case1 raw:', e1)
    d1 = json.loads(e1) if e1 else {}
    ok1 = (d1.get('afterPhoto') == ['photo'] and d1.get('afterStar') == ['photo', 'star']
           and d1.get('clearErr') is None and d1.get('count') == 9 and d1.get('custom') == 0)

    r2 = cdp.run_case('p0open', 'file:///E:/deepseek%20workspace/2/index.html?open=abc&shot=1&diag=1',
                      1440, 900, settle=0.6, extra=[JS_OPEN])
    e2 = (r2.get('extra') or [None])[0]
    print('case2 raw:', e2)
    d2 = json.loads(e2) if e2 else {}
    ok2 = (d2.get('cardOpen') is False and d2.get('overlayOpen') is False and d2.get('enterEnabled') is True)

    print('RESULT', 'PASS' if (ok1 and ok2) else 'CHECK', 'case1', ok1, 'case2', ok2)


main()