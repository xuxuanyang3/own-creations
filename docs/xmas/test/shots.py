import base64, os, struct, sys, zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

JS_TMPL = """(async () => {
  const A = XMAS.app;
  A.rig.snapTo(%(th)s, %(ph)s, %(r)s);
  A.rig.update(0.016, 0);
  const R = A.app.renderer, gl = R.getContext();
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  R.render(A.app.scene, A.app.camera);
  const px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const stride = w * 4;
  const out = new Uint8Array((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    out[y * (stride + 1)] = 0;
    out.set(px.subarray((h - 1 - y) * stride, (h - y) * stride), y * (stride + 1) + 1);
  }
  const cs = new CompressionStream('deflate');
  const wr = cs.writable.getWriter();
  wr.write(out);
  wr.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  const bytes = new Uint8Array(buf);
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  }
  // 同一帧、同一相机状态下投影热区，保证与像素严格对齐（挂饰会轻微浮动，必须同帧取）
  const cr = A.app.camera;
  const pts = [];
  for (let k = 0; k < 8; k++) {
    const m = A.orn.pickables.filter((o) => o.userData.kind === 'photo' && o.userData.index === k)[0];
    if (!m) { pts.push([50, 50]); continue; }
    const v = new THREE.Vector3();
    m.getWorldPosition(v);
    v.project(cr);
    pts.push([+((v.x * 0.5 + 0.5) * 100).toFixed(1), +((-v.y * 0.5 + 0.5) * 100).toFixed(1)]);
  }
  const star = A.tree.pickables.filter((o) => o.userData.kind === 'star')[0];
  if (star) {
    const v = new THREE.Vector3();
    star.getWorldPosition(v);
    v.project(cr);
    pts.push([+((v.x * 0.5 + 0.5) * 100).toFixed(1), +((-v.y * 0.5 + 0.5) * 100).toFixed(1)]);
  } else {
    pts.push([50, 25]);
  }
  return JSON.stringify({ w: w, h: h, b64: btoa(s), pts: pts });
})()"""


def chunk(tag, data):
    return (
        struct.pack('>I', len(data))
        + tag
        + data
        + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


def write_png(path, w, h, raw):
    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    idat = zlib.compress(raw, 6)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', ihdr))
        f.write(chunk(b'IDAT', idat))
        f.write(chunk(b'IEND', b''))


def capture(cdp, name, th, ph, r, outdir='preview'):
    import json, time

    js = JS_TMPL % {'th': th, 'ph': ph, 'r': r}
    t0 = time.time()
    res = cdp.run_case(
        'shot' + name,
        'file:///E:/deepseek%20workspace/2/index.html?pose=0,1.55,9',
        1280,
        800,
        mobile=False,
        settle=0.35,
        extra=[js],
    )
    if res.get('error'):
        print('[%s] ERROR %s' % (name, res['error'][:300]))
        return False
    extra = res.get('extra') or []
    payload = extra[-1] if extra else None
    if not payload:
        print('[%s] no payload' % name)
        return False
    obj = json.loads(payload)
    w, h = obj['w'], obj['h']
    comp = base64.b64decode(obj['b64'])
    try:
        raw = zlib.decompress(comp)
    except zlib.error:
        raw = zlib.decompress(comp, -15)
    os.makedirs(outdir, exist_ok=True)
    path = os.path.join(outdir, name + '.png')
    write_png(path, w, h, raw)
    print(
        '[%s] %dx%d bytes=%d deflate=%d png=%d %.1fs'
        % (
            name,
            w,
            h,
            len(raw),
            len(comp),
            os.path.getsize(path),
            time.time() - t0,
        )
    )
    return True