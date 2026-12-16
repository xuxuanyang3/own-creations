# -*- coding: utf-8 -*-
"""线上冒烟：确认部署后的 slides.js 在浏览器里跑得通（占位/回退逻辑生效）。"""
import io
import json
import sys

import cdp  # noqa: E402
from probe_photo_tex import JS  # noqa: E402

URL = 'https://xuxuanyang3.github.io/own-creations/xmas/index.html?shot=1&diag=1'


def main():
    r = cdp.run_case('live_photo_tex', URL, 1440, 900, False, 3.6, [JS], portoff=231)
    payload = (r.get('extra') or [None])[0]
    print('ready=', r.get('ready'), 'errors=', r.get('console'))
    if isinstance(payload, str):
        data = json.loads(payload)
        print(json.dumps(data, ensure_ascii=False, indent=1))
        ok = (data.get('ver') and data.get('aImmediate', {}).get('kind') == 'CANVAS'
              and data.get('aReady') and not data.get('aFailed')
              and data.get('bFailed') and data.get('bKindAfter') == 'CANVAS'
              and data.get('cFitSize') == [640, 800])
        print('VERDICT', 'PASS' if ok else 'FAIL')
    else:
        print('VERDICT FAIL', r.get('error'))


if __name__ == '__main__':
    main()
