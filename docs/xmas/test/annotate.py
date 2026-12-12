"""Draw the calibrated hotspots onto each preview so they can be eyeballed."""
import glob
import json
import os
import struct
import zlib


def read_png(path):
    data = open(path, 'rb').read()
    pos = 8
    w = h = None
    idat = b''
    while pos < len(data):
        (n,) = struct.unpack('>I', data[pos:pos + 4])
        tag = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + n]
        pos += 12 + n
        if tag == b'IHDR':
            w, h, depth, ctype = struct.unpack('>IIBB', body[:10])
            assert depth == 8 and ctype == 6, (depth, ctype)
        elif tag == b'IDAT':
            idat += body
    raw = zlib.decompress(idat)
    stride = w * 4
    rows = []
    for y in range(h):
        off = y * (stride + 1)
        f = raw[off]
        line = bytearray(raw[off + 1:off + 1 + stride])
        if f == 2:
            prev = rows[-1]
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        rows.append(line)
    return w, h, rows


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path, w, h, rows):
    raw = bytearray()
    for row in rows:
        raw.append(0)
        raw += row
    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', ihdr))
        f.write(chunk(b'IDAT', zlib.compress(bytes(raw), 6)))
        f.write(chunk(b'IEND', b''))


def dot(rows, w, h, x, y, color, r=5):
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r:
                continue
            px, py = x + dx, y + dy
            if 0 <= px < w and 0 <= py < h:
                i = px * 4
                rows[py][i:i + 3] = bytes(color)


def main():
    with open('test/hotspots.json') as f:
        table = json.load(f)
    os.makedirs('preview/_check', exist_ok=True)
    for path in sorted(glob.glob('preview/0*.png')):
        name = os.path.basename(path)[:-4]
        if name not in table:
            continue
        w, h, rows = read_png(path)
        pts = table[name]
        for idx, p in enumerate(pts[:9]):
            u, v, vis = p
            if not vis:
                continue
            color = (255, 60, 60) if idx == 8 else (60, 220, 255)
            dot(rows, w, h, int(round(u * w)), int(round(v * h)), color)
        out = os.path.join('preview/_check', name + '.png')
        write_png(out, w, h, rows)
        print('wrote', out)


if __name__ == '__main__':
    main()
