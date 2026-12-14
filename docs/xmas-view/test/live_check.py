#!/usr/bin/env python3
"""线上复核：对已部署的 /xmas-view/ 与 /xmas/ 跑同一套断言。"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cdp
import view_check as vc

LIVE = 'https://xuxuanyang3.github.io/own-creations'
ROOT_JS = r"""
(() => JSON.stringify({
  star: XMAS.app.tree.starMesh.material.emissive.getHexString(),
  snow: XMAS.app.env.snow.points.material.color.getHexString(),
  main: document.querySelector('script[src*="main.js"]').getAttribute('src'),
  ping: XMAS.app.state().running
}))()
"""

vc.cdp.BASE = LIVE + '/xmas-view/index.html'
vc.CASES = [
    ('view-desktop', LIVE + '/xmas-view/index.html?shot=1&diag=1&open=2', 1440, 900, False, 2.6, 'index.html', [vc.DESK]),
    ('view-mobile', LIVE + '/xmas-view/index.html?diag=1', 390, 844, True, 2.6, 'index.html', [vc.MOBILE]),
    ('view-fallback', LIVE + '/xmas-view/fallback.html', 390, 844, True, 1.5, 'fallback.html', [vc.FALLBACK]),
    ('root-xmas', LIVE + '/xmas/index.html?shot=1&diag=1', 1280, 800, False, 2.6, 'index.html', [ROOT_JS]),
]

if __name__ == '__main__':
    vc.main()
