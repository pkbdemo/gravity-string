// 彗星譜的彗星：逐點累加光量，最後才轉成顏色，邊緣像墨暈開，內外色也沒有接縫。
// 構圖照帛書的樣子：彗核在下、彗尾朝上。

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const GAMMA = Uint8ClampedArray.from({ length: 4097 }, (_, i) => 255 * (i / 4096) ** (1 / 2.2) + 0.5);
const GHOST = [0.36, 0.45, 0.62];

export function paintComet(canvas, s, has) {
  const W = canvas.width, H = canvas.height, lean = s.strands.reduce((n, k) => n + k[0], 0) / s.strands.length, x0 = W / 2 - lean * 1.15, y0 = H - 66, L = 430, K = has ? 1 : 0.26, light = new Float32Array(W * H * 3);
  const col = (c) => (has ? c : GHOST);
  /** 在方框內加光；f(dx, dy) 回傳光量 */
  const add = (x, y, rx, ry, c, f) => {
    for (let j = Math.max(0, Math.floor(y - ry)); j <= Math.min(H - 1, Math.ceil(y + ry)); j++) for (let i = Math.max(0, Math.floor(x - rx)), e = Math.min(W - 1, Math.ceil(x + rx)); i <= e; i++) {
      const v = f(i + 0.5 - x, j + 0.5 - y) * K, o = (j * W + i) * 3; if (v > 0.0008) { light[o] += c[0] * v; light[o + 1] += c[1] * v; light[o + 2] += c[2] * v; }
    }
  };
  /** 近似高斯、但在半徑 r 處剛好歸零，畫面上才不會出現方框 */
  const bell = (r) => { const q = 1 / (r * r); return (d2) => { const v = 1 - d2 * q; return v > 0 ? v * v * v * v : 0; }; }, a = col(s.inner), b = col(s.outer), mix = [0, 0, 0];

  for (const [off, w0, w1, len, bright, wave, freq, ph] of s.strands) { // 彗尾：一列一列往上畫
    const n = L * Math.min(1, len * 0.78), path = (u) => x0 + (off * u ** 1.25 + wave * Math.sin(freq * u * 6.283 + ph) * Math.min(1, u * 2.2)) * 1.9;
    for (let k = 0; k < n; k++) {
      const u = k / n, w = Math.max(3, (w0 + (w1 - w0) * u) * 2.45 * (0.42 + 0.58 * smooth(0, 0.16, u))), g = bell(w), m = smooth(0.08, 0.72, u), amp = bright * 0.95 * (1 - u) ** 1.5 * smooth(1, 0.86, u) ** 0.5; for (let i = 0; i < 3; i++) mix[i] = a[i] + (b[i] - a[i]) * m;
      add(path(u), y0 - k, w, 0.49, mix, (dx) => amp * g(dx * dx));
    }
    if (s.eyes) { const y = y0 - n * 0.74, x = path(0.74), r = bell(5), p = bell(8); add(x, y, 22, 22, b, (dx, dy) => { const d = Math.hypot(dx, dy); return 1.5 * r((d - 12) ** 2) + 0.9 * p(d * d); }); } // 雉尾的眼斑
  }
  const at = (u) => y0 - u * L * 0.8;
  for (let i = 1; i <= (s.nodes || 0); i++) { const g = bell(5), k = 1 - (i / s.nodes) * 0.72; add(x0, at(i / s.nodes), 26, 7, a, (dx, dy) => 1.3 * k * g(dy * dy) * smooth(24, 13, Math.abs(dx))); } // 竹節
  for (let i = 1; i <= (s.leaves || 0); i++) for (const q of [-1, 1]) { // 蒿葉
    const f = 1 - i / (s.leaves + 1), size = 0.4 + f * 0.6, lx = q * 48 * size, ly = -52 * size, ll = lx * lx + ly * ly, y = at(i / (s.leaves + 1));
    add(x0 + lx / 2, y + ly / 2, Math.abs(lx) / 2 + 12, -ly / 2 + 12, b, (dx, dy) => { const px = dx + lx / 2, py = dy + ly / 2, t = Math.min(1, Math.max(0, (px * lx + py * ly) / ll)), r = 3 + 7 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06)), v = 1 - ((px - t * lx) ** 2 + (py - t * ly) ** 2) / (r * r); return v > 0 ? 1.5 * f * v ** 4 : 0; });
  }
  const g1 = bell(19), g2 = bell(38), g3 = bell(65); // 彗核
  add(x0, y0, 66, 66, b, (dx, dy) => 0.6 * g3(dx * dx + dy * dy)); add(x0, y0, 44, 44, a, (dx, dy) => 1.25 * g2(dx * dx + dy * dy)); add(x0, y0, 22, 22, col(s.core), (dx, dy) => 3.6 * g1(dx * dx + dy * dy));

  const g = canvas.getContext('2d'), img = g.createImageData(W, H), d = img.data; // 光量轉成顏色與透明度
  for (let i = 0, o = 0; i < light.length; i += 3, o += 4) {
    const r = 1 - Math.exp(-light[i]), gr = 1 - Math.exp(-light[i + 1]), bl = 1 - Math.exp(-light[i + 2]), m = Math.max(r, gr, bl); if (m < 0.0004) continue; const k = 4096 / m;
    d[o] = GAMMA[(r * k) | 0]; d[o + 1] = GAMMA[(gr * k) | 0]; d[o + 2] = GAMMA[(bl * k) | 0]; d[o + 3] = GAMMA[(m * 4096) | 0];
  }
  g.putImageData(img, 0, 0);
}
