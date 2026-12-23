"""把 Blender 輸出的 PNG 壓成遊戲用 WebP，並用真實星表畫出「渾象」天球儀貼圖。
python tools/build_textures.py <星球 PNG 夾> <星雲 PNG 夾> <bsc5-short.json> <專案根目錄> [planets|nebula|globe ...]
"""
import json, math, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from concurrent.futures import ThreadPoolExecutor
PL, NB, BSC, ROOT, *only = sys.argv[1:]
only = only or ['globe', 'planets', 'nebula']
PO, NO = f'{ROOT}/assets/planets', f'{ROOT}/assets/nebula'
os.makedirs(PO, exist_ok=True); os.makedirs(NO, exist_ok=True)
rng = np.random.default_rng(5)


def load(p):
    a = np.asarray(Image.open(p), dtype=np.float32)
    return a / (65535 if a.max() > 255 or Image.open(p).mode.startswith('I') else 255)


def pack(name, col, h, g):
    """顏色一張；高度與發光疊成上下兩半的灰階圖（只用亮度通道，壓縮不會糊掉法線）"""
    Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{PO}/{name}_c.webp', quality=84, method=6)
    lo, hi = np.percentile(h, (.5, 99.5)); h = np.clip((h - lo) / max(1e-3, hi - lo), 0, 1) if hi - lo > .02 else np.full_like(h, .5)
    x = np.concatenate([h, np.clip(g, 0, 1)], 0)
    Image.fromarray((x * 255 + rng.random(x.shape)).clip(0, 255).astype(np.uint8)).save(f'{PO}/{name}_x.webp', quality=78, method=6)


def globe():
    S = 3; W, H = 1024 * S, 512 * S
    line = Image.new('L', (W, H), 0); d = ImageDraw.Draw(line)
    ll = lambda ra, dec: (ra / 360 * W, (.5 - dec / 180) * H)
    def path(pts, w, v=255):
        for a, b in zip(pts, pts[1:]):
            if abs(a[0] - b[0]) < W / 2: d.line([a, b], fill=v, width=w)
    for ra in range(0, 360, 30): path([ll(ra, x) for x in range(-78, 79, 2)], S, 150)
    for dec in (-60, -30, 30, 60): path([ll(x, dec) for x in range(0, 361, 3)], S, 150)
    for o in (-1.1, 1.1): path([ll(x, o) for x in range(0, 361, 3)], S + 1, 230)
    ecl = [ll(math.degrees(math.atan2(math.sin(math.radians(l)) * .9175, math.cos(math.radians(l)))) % 360, math.degrees(math.asin(math.sin(math.radians(l)) * .3978))) for l in range(0, 361, 2)]
    path(ecl, S * 2, 255)
    star = Image.new('L', (W, H), 0); e = ImageDraw.Draw(star)
    for s in json.load(open(BSC, encoding='utf-8')):
        v = float(s.get('V', 9))
        if v > 5.2: continue
        h, m, sec = map(float, re.findall(r'[\d.]+', s['RA'])); q = list(map(float, re.findall(r'[\d.]+', s['Dec']))); dec = (q[0] + q[1] / 60) * (-1 if s['Dec'][0] in '-−' else 1)
        x, y = ll((h + m / 60) * 15, dec); r = S * max(.55, 3.1 - v * .5); k = min(4, 1 / max(.2, math.cos(math.radians(dec))))
        e.ellipse([x - r * k, y - r, x + r * k, y + r], fill=255)
    small = lambda im: np.asarray(im.resize((1024, 512), Image.LANCZOS), dtype=np.float32) / 255
    L, T = small(line), small(star)
    n = np.zeros((512, 1024), np.float32)
    for o in range(1, 7):
        k = 2 ** o; a = rng.random((k + 1, k * 2)); a = np.concatenate([a, a[:, :1]], 1)
        n += np.asarray(Image.fromarray(a.astype(np.float32)).resize((1024, 512), Image.BICUBIC)) / k
    n = (n - n.min()) / (n.max() - n.min())
    base = np.array([.035, .085, .30]) * (.55 + n[..., None] * 1.0) + np.array([.01, .10, .16]) * (n[..., None] ** 3)
    gold = np.array([.96, .76, .38]); m = np.clip(L + T, 0, 1)[..., None]
    pack('globe', np.clip(base * (1 - m) + gold * m, 0, 1), .4 + L * .5 + T * .6, np.clip(T * .9 + L * .3, 0, 1))


def one(n):
    pack(n, np.asarray(Image.open(f'{PL}/{n}_c.png').convert('RGB'), dtype=np.float32) / 255, load(f'{PL}/{n}_h.png'), load(f'{PL}/{n}_g.png'))


def neb(n):
    import subprocess
    a = np.asarray(Image.open(f'{NB}/{n}.png').convert('RGB'), dtype=np.float32) / 255
    a = np.clip(a + (rng.random(a.shape) - .5) / 255, 0, 1)
    Image.fromarray((a * 255 + .5).astype(np.uint8)).resize((1536, 768), Image.LANCZOS).save(f'{NO}/{n}.webp', quality=80, method=6)


if 'globe' in only: globe()
with ThreadPoolExecutor(6) as ex:
    if 'planets' in only: list(ex.map(one, sorted({f[:-6] for f in os.listdir(PL) if f.endswith('_c.png')})))
    if 'nebula' in only: list(ex.map(neb, [f[:-4] for f in os.listdir(NB) if f.endswith('.png')]))
for d_ in (PO, NO): print(d_.split('/')[-1], len(os.listdir(d_)), 'files', sum(os.path.getsize(f'{d_}/{f}') for f in os.listdir(d_)) // 1024, 'KB')
