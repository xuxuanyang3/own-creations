"""静态版热区/交互回归：进入后 9 个热区可见、切视角后位置变化、星星开问候卡、照片开照片卡。"""
import json
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cdp  # noqa: E402

URL = cdp.BASE.replace('index.html', 'static.html')

JS = """
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  document.getElementById('enterBtn').click();
  await sleep(900);
  const dots = Array.from(document.querySelectorAll('.hotspot'));
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.top), Math.round(r.width)];
  };
  const snap = () => dots.map(rect);
  const hero = snap();
  const vis = dots.filter((d) => d.hidden === false && d.offsetWidth > 0).length;
  document.querySelector('.vb-dot[data-view="1"]').click();
  await sleep(1100);
  const side = snap();
  const moved = hero.filter((r, i) => Math.abs(r[0] - side[i][0]) > 2 || Math.abs(r[1] - side[i][1]) > 2).length;
  const star = dots[dots.length - 1];
  star.click();
  await sleep(400);
  const gr = document.getElementById('greeting');
  const greetOpen = !!(gr && gr.classList.contains('is-open'));
  const card = document.getElementById('card');
  const cardOpenAfterStar = !!(card && card.classList.contains('is-open'));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await sleep(300);
  dots[2].click();
  await sleep(400);
  const idxText = (document.getElementById('cardIndex') || {}).textContent || '';
  const photoOpen = !!(card && card.classList.contains('is-open'));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  return JSON.stringify({ vis, moved, greetOpen, cardOpenAfterStar, photoOpen, idxText,
    hero: hero.map((r) => r.join(',')), side: side.map((r) => r.join(',')) });
})()
"""


def main():
    r = cdp.run_case('static2', URL, 1440, 900, settle=1.6, extra=[JS], page_match='static.html')
    extra = r.get('extra') or []
    print('ready', r.get('ready'), 'errors', (r.get('diag') or {}).get('errors'))
    payload = extra[0] if extra else None
    if not payload:
        print('no payload', r.get('error'))
        return
    d = json.loads(payload)
    print('visible hotspots:', d['vis'])
    print('moved after view switch:', d['moved'])
    print('greeting open by star:', d['greetOpen'], 'photo card opened instead:', d['cardOpenAfterStar'])
    print('photo card by hotspot 3:', d['photoOpen'], 'index:', d['idxText'])
    print('hero:', d['hero'])
    print('side:', d['side'])
    ok = (d['vis'] == 9 and d['moved'] >= 6 and d['greetOpen'] and not d['cardOpenAfterStar']
          and d['photoOpen'] and '03' in d['idxText'])
    print('RESULT', 'PASS' if ok else 'CHECK')


if __name__ == '__main__':
    main()
