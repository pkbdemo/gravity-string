"""圖示：一顆玉色的星、一條金弦、一顆繞行中的彗星。輸出 SVG 與各尺寸 PNG。
python tools/build_icons.py <專案根目錄>
"""
import math, os, sys
import numpy as np
from PIL import Image
OUT = sys.argv[1] + '/assets/icons'; os.makedirs(OUT, exist_ok=True)
C, R, D, A = (208, 288), 104, 202, -42  # 星的位置、半徑、彗星距離、彗星方位（度）
pt = lambda a, r: (C[0] + r * math.cos(math.radians(a)), C[1] + r * math.sin(math.radians(a)))
head, root = pt(A, D), pt(A, R - 2)

def tail(n=40, span=128, w=21):
    a = [A - 0 + span * i / n for i in range(n + 1)]  # 尾巴沿著軌道往後收細
    f = [w * (1 - i / n) ** 0.85 for i in range(n + 1)]
    return [pt(x, D + y) for x, y in zip(a, f)] + [pt(x, D - y) for x, y in reversed(list(zip(a, f)))]

P = ' '.join(f'{x:.1f},{y:.1f}' for x, y in tail())
t1 = pt(A + 128, D)
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<radialGradient id="b" cx=".68" cy=".26" r="1"><stop offset="0" stop-color="#25407c"/><stop offset=".55" stop-color="#14213f"/><stop offset="1" stop-color="#0a1122"/></radialGradient>
<radialGradient id="p" cx=".7" cy=".28" r=".85"><stop offset="0" stop-color="#c8fbe4"/><stop offset=".32" stop-color="#4fc3a0"/><stop offset=".75" stop-color="#14564f"/><stop offset="1" stop-color="#0b2c30"/></radialGradient>
<radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#ffe9b4" stop-opacity=".9"/><stop offset="1" stop-color="#e7c987" stop-opacity="0"/></radialGradient>
<linearGradient id="t" gradientUnits="userSpaceOnUse" x1="{head[0]:.0f}" y1="{head[1]:.0f}" x2="{t1[0]:.0f}" y2="{t1[1]:.0f}"><stop offset="0" stop-color="#fff3d2"/><stop offset=".5" stop-color="#e7c987" stop-opacity=".75"/><stop offset="1" stop-color="#8fe6c4" stop-opacity="0"/></linearGradient>
</defs>
<rect width="512" height="512" rx="112" fill="url(#b)"/>
<polygon points="{P}" fill="url(#t)"/>
<circle cx="{C[0]}" cy="{C[1]}" r="{R}" fill="url(#p)"/>
<path d="M{root[0]:.1f} {root[1]:.1f}L{head[0]:.1f} {head[1]:.1f}" stroke="#ffe3a0" stroke-width="9" stroke-linecap="round"/>
<circle cx="{head[0]:.1f}" cy="{head[1]:.1f}" r="74" fill="url(#g)"/><circle cx="{head[0]:.1f}" cy="{head[1]:.1f}" r="25" fill="#fffaf0"/>
</svg>
'''
open(OUT + '/icon.svg', 'w', encoding='utf-8', newline='\n').write(svg)

def render(size, corner=112, zoom=1.0):
    """以解析式畫同一張圖（4 倍取樣再縮小），不依賴 SVG 轉檔工具"""
    n = size * 4; y, x = np.mgrid[0:n, 0:n].astype(np.float32); x = ((x + .5) / n * 512 - 256) / zoom + 256; y = ((y + .5) / n * 512 - 256) / zoom + 256
    hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    def ramp(t, stops):
        out = np.zeros(t.shape + (3,), np.float32); ts = [s[0] for s in stops]
        for k in range(3): out[..., k] = np.interp(t, ts, [hexc(s[1])[k] for s in stops])
        return out
    aa = 512 / n / zoom; edge = lambda d: np.clip(.5 - d / aa, 0, 1)[..., None]
    img = ramp(np.hypot(x / 512 - .68, y / 512 - .26), [(0, '#25407c'), (.55, '#14213f'), (1, '#0a1122')])
    ang = np.degrees(np.arctan2(y - C[1], x - C[0])); u = ((ang - A) % 360) / 128; rad = np.hypot(x - C[0], y - C[1]); w = 21 * np.clip(1 - u, 0, 1) ** .85
    a = edge(np.abs(rad - D) - w) * (u < 1)[..., None] * np.interp(u, [0, .5, 1], [1, .75, 0])[..., None]; img = img * (1 - a) + ramp(u, [(0, '#fff3d2'), (.5, '#e7c987'), (1, '#8fe6c4')]) * a
    q = np.hypot((x - C[0]) / (2 * R) + .5 - .7, (y - C[1]) / (2 * R) + .5 - .28) / .85; a = edge(rad - R); img = img * (1 - a) + ramp(q, [(0, '#c8fbe4'), (.32, '#4fc3a0'), (.75, '#14564f'), (1, '#0b2c30')]) * a
    dx, dy = head[0] - root[0], head[1] - root[1]; h = np.clip(((x - root[0]) * dx + (y - root[1]) * dy) / (dx * dx + dy * dy), 0, 1); a = edge(np.hypot(x - root[0] - h * dx, y - root[1] - h * dy) - 4.5); img = img * (1 - a) + hexc('#ffe3a0') * a
    g = np.hypot(x - head[0], y - head[1]); a = np.interp(g / 74, [0, .25, 1], [1, .9, 0])[..., None]; img = img * (1 - a) + ramp(g / 74, [(0, '#ffffff'), (.25, '#ffe9b4'), (1, '#e7c987')]) * a; a = edge(g - 25); img = img * (1 - a) + hexc('#fffaf0') * a
    alpha = np.ones((n, n, 1), np.float32)
    if corner:
        cx, cy = np.abs(x - 256) - (256 - corner), np.abs(y - 256) - (256 - corner); alpha = edge(np.hypot(np.maximum(cx, 0), np.maximum(cy, 0)) + np.minimum(np.maximum(cx, cy), 0) - corner)
    im = Image.fromarray((np.clip(np.concatenate([img, alpha], -1), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').resize((size, size), Image.LANCZOS)
    return im if corner else im.convert('RGB')
render(192).save(OUT + '/icon-192.png', optimize=True); render(512).save(OUT + '/icon-512.png', optimize=True); render(180, 0).save(OUT + '/icon-180.png', optimize=True); render(512, 0, .8).save(OUT + '/maskable-512.png', optimize=True)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(f'{OUT}/{f}') // 1024, 'KB')
