# -*- coding: utf-8 -*-
"""探针：验证相框照片纹理的占位 / 解码 / 失败回退 / 移动端压缩。

用法：python test/probe_photo_tex.py
"""
import io
import json
import sys

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
import cdp  # noqa: E402

JS = r"""
(async () => {
  const S = window.XMAS.Slides;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const kind = (img) => (!img ? 'none' : (img.tagName || (img.constructor && img.constructor.name) || 'obj'));
  const out = {};
  out.ver = !!S._placeholderTexture;

  // A. 正常照片：先占位，后解码
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 900;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1200, 900);
  g.addColorStop(0, '#7fb2e6'); g.addColorStop(1, '#f2cf9d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1200, 900);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 140px sans-serif'; ctx.fillText('照片 01', 620, 480);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
  const file = new File([blob], 'a.jpg', { type: 'image/jpeg' });
  await S.setPhoto(0, file);
  const tex = S.texture(0);
  out.aImmediate = { kind: kind(tex.image), ready: !!(tex.userData && tex.userData.ready) };
  let waited = 0;
  while (!(tex.userData && tex.userData.ready) && waited < 6000) { await wait(60); waited += 60; }
  out.aWaited = waited;
  out.aReady = !!(tex.userData && tex.userData.ready);
  out.aFailed = !!(tex.userData && tex.userData.failed);
  out.aSize = out.aReady ? [tex.image.width, tex.image.height] : null;
  out.aMapIsTex = XMAS.debug.orn.frames[0].photoMat.map === tex;

  // B. 损坏 data URL：重试 + bitmap 兜底 + 失败占位，绝不空框
  const bad = 'data:image/jpeg;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  S.slots[1].dataUrl = bad;
  const texB = S._makeTexture(bad);
  XMAS.debug.orn.setTexture(1, texB);
  out.bImmediateKind = kind(texB.image);
  let wb = 0;
  while (!(texB.userData && (texB.userData.ready || texB.userData.failed)) && wb < 9000) { await wait(80); wb += 80; }
  out.bWaited = wb;
  out.bFailed = !!(texB.userData && texB.userData.failed);
  out.bKindAfter = kind(texB.image);
  out.bDims = texB.image && texB.image.width ? [texB.image.width, texB.image.height] : null;
  out.bMapIsTex = XMAS.debug.orn.frames[1].photoMat.map === texB;

  // C. 移动端压缩：强行 lowMem 走 _fit
  const realLow = S._lowMem;
  S._lowMem = () => true;
  const img = new Image();
  img.src = S.imageUrl(0);
  await new Promise((r) => { img.onload = r; img.onerror = r; });
  const fit = S._fit(img);
  out.cFitKind = kind(fit);
  out.cFitSize = [fit.width || fit.naturalWidth, fit.height || fit.naturalHeight];
  out.cSrcSize = [img.naturalWidth, img.naturalHeight];
  S._lowMem = realLow;

  // D. 占位图本身有内容（非纯黑）
  const pc = S._placeholderCanvas();
  const pctx = pc.getContext('2d');
  const px = pctx.getImageData(pc.width / 2, pc.height / 2, 1, 1).data;
  out.dPlaceholderPixel = [px[0], px[1], px[2]];

  return JSON.stringify(out);
})()
"""


def main():
    r = cdp.run_case('probe_photo_tex', cdp.BASE + '?shot=1&diag=1', 1440, 900, False, 3.2,
                     [JS], portoff=211)
    print(json.dumps({k: r.get(k) for k in ('name', 'ready', 'error', 'extra', 'console')},
                     ensure_ascii=False, indent=1))
    payload = (r.get('extra') or [None])[0]
    if isinstance(payload, str):
        data = json.loads(payload)
        print(json.dumps(data, ensure_ascii=False, indent=1))
        ok = (data.get('aImmediate', {}).get('kind') == 'CANVAS'
              and data.get('aReady') and not data.get('aFailed')
              and data.get('aMapIsTex')
              and data.get('bImmediateKind') == 'CANVAS'
              and data.get('bFailed') and data.get('bKindAfter') == 'CANVAS'
              and data.get('bMapIsTex')
              and data.get('cFitSize') == [640, 800]
              and (data.get('dPlaceholderPixel') or [0])[0] > 20)
        print('VERDICT', 'PASS' if ok else 'FAIL')
    else:
        print('VERDICT FAIL (no extra payload)')


if __name__ == '__main__':
    main()
