"""Re-render the 7 preview stills in shot mode (lights on, ornaments visible)."""
import base64
import os
import sys
import time
import zlib

sys.path.insert(0, 'test')
import cdp  # noqa: E402
import shots  # noqa: E402

VIEWS = [
    ('01-hero', -0.36, 1.60, 10.7),
    ('02-side', 0.85, 1.52, 8.6),
    ('03-low', 0.30, 1.95, 12.0),
    ('04-back', 2.35, 1.66, 9.6),
    ('05-crown', -0.15, 1.30, 8.2),
    ('06-wide', -0.90, 1.62, 13.6),
    ('07-star', 0.05, 0.95, 7.4),
]

URL = 'file:///E:/deepseek%20workspace/2/docs/xmas/index.html?shot=1&diag=1'


def one(cdpmod, name, th, ph, r):
    js = shots.JS_TMPL % {'th': th, 'ph': ph, 'r': r}
    t0 = time.time()
    res = cdpmod.run_case('re-' + name, URL, 1280, 800, False, 0.5, [js], portoff=3)
    extra = res.get('extra') or []
    payload = extra[-1] if extra else None
    if not payload:
        print('[%s] FAIL %s' % (name, res.get('error') or res.get('console')))
        return False
    import json
    obj = json.loads(payload)
    if not obj or 'b64' not in obj:
        print('[%s] no payload' % name)
        return False
    w, h = obj['w'], obj['h']
    comp = base64.b64decode(obj['b64'])
    try:
        raw = zlib.decompress(comp)
    except zlib.error:
        raw = zlib.decompress(comp, -15)
    # 先落 PNG 再转 WebP：shots.write_png 输出的 raw 带行首 filter 字节，不能直接喂 PIL
    png = os.path.join('preview', name + '.png')
    shots.write_png(png, w, h, raw)
    try:
        from PIL import Image
        webp = os.path.join('preview', name + '.webp')
        Image.open(png).convert('RGB').save(webp, 'WEBP', quality=82, method=6)
        os.remove(png)
        print('[%s] %dx%d webp=%.1fKB %.1fs pts=%s'
              % (name, w, h, os.path.getsize(webp) / 1024, time.time() - t0, obj.get('pts')))
    except Exception as exc:
        print('[%s] %dx%d 保留 PNG（PIL 不可用：%s）' % (name, w, h, exc))
    return obj.get('pts')


def main():
    import json
    table = {}
    for name, th, ph, r in VIEWS:
        pts = one(cdp, name, th, ph, r)
        if not pts:
            print('stop at', name)
            break
        table[name] = [[p[0], p[1], 1] for p in pts]
        with open(os.path.join('test', 'hotspots_render.json'), 'w') as f:
            json.dump(table, f, indent=1)


if __name__ == '__main__':
    main()