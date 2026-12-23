// 真實的天空：耶魯亮星表的方向向量，加上沿著二十八宿移動的觀星鏡頭。

import { MANSIONS } from '../data/mansions.js';
import { LAP } from '../core/world.js';
import { Rng } from '../core/rng.js';

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mod = (a, n) => ((a % n) + n) % n;

/** 在真實亮星之外，補上肉眼看不清的暗星：沿銀河帶較密，只當作背景質感 */
function withFaint(real, n) {
  const out = new Uint8Array(real.length + n * 8), dv = new DataView(out.buffer), g = new Rng('faint'); out.set(real);
  for (let i = 0; i < n;) {
    const z = g.range(-1, 1), a = g.range(0, 6.2832), s = Math.sqrt(1 - z * z), x = s * Math.cos(a), y = s * Math.sin(a);
    const b = x * -0.8677 + y * -0.1981 + z * 0.456; // 與銀河北極的夾角餘弦
    if (g.next() > 0.16 + 0.84 * Math.exp(-b * b * 22)) continue;
    const o = real.length + i * 8; dv.setInt16(o, x * 32767, true); dv.setInt16(o + 2, y * 32767, true); dv.setInt16(o + 4, z * 32767, true);
    out[o + 6] = (g.range(5.6, 6.9) + 1.5) * 30; out[o + 7] = g.range(15, 120); i++;
  }
  return out;
}

export class Sky {
  constructor(buffer) {
    this.count = new DataView(buffer).getUint32(0, true);
    this.stars = withFaint(new Uint8Array(buffer, 4), 9000); this.total = this.count + 9000;
    const s = new Int16Array(buffer.slice(4, 4 + this.count * 8));
    this.dir = (i) => [s[i * 4] / 32767, s[i * 4 + 1] / 32767, s[i * 4 + 2] / 32767];
    this.figures = MANSIONS.map(([, , , , c, idx, links]) => {
      const pts = idx.map(this.dir);
      const ext = Math.max(0.04, ...pts.map((p) => Math.acos(Math.min(1, p[0] * c[0] + p[1] * c[1] + p[2] * c[2]))));
      return { c, pts, links, scale: Math.min(4200, Math.max(1450, 235 / ext)) };
    });
    // 鏡頭路徑先平滑過，避免赤緯忽上忽下時整片天空亂晃
    this.path = this.figures.map((f, i) => {
      const a = this.figures[mod(i - 1, LAP)].c, b = this.figures[mod(i + 1, LAP)].c, w = i === 28 ? 0 : i === 27 || i === 0 ? 0.08 : 0.3;
      return norm([0, 1, 2].map((k) => f.c[k] * (1 - w) + (a[k] + b[k]) * 0.5 * w));
    });
    this.m = new Float32Array(9); this.scale = 1525; this.r = [1, 0, 0]; this.u = [0, 1, 0]; this.f = [0, 0, 1];
  }

  #point(p) { // Catmull-Rom，宿的正中央對應 p = n + 0.5
    const q = p - 0.5, i = Math.floor(q), t = q - i;
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => this.path[mod(i + k, LAP)]);
    return norm([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }

  /** p：以「宿」為單位的前進量（可帶小數） */
  orient(p) {
    const f = this.#point(p), g = this.#point(p + 0.02);
    let r = [0, 1, 2].map((k) => g[k] - f[k]);
    const d = r[0] * f[0] + r[1] * f[1] + r[2] * f[2];
    r = norm([0, 1, 2].map((k) => r[k] - f[k] * d));
    const u = cross(r, f);
    this.r = r; this.u = u; this.f = f;
    for (let k = 0; k < 3; k++) { this.m[k * 3] = r[k]; this.m[k * 3 + 1] = u[k]; this.m[k * 3 + 2] = f[k]; }
    const q = p - 0.5, i = Math.floor(q), t = q - i, e = t * t * (3 - 2 * t);
    this.scale = this.figures[mod(i, LAP)].scale * (1 - e) + this.figures[mod(i + 1, LAP)].scale * e;
    return this;
  }

  /** 投影到「前進、橫向」平面；背後的星回傳 false */
  project(d, out) {
    const z = d[0] * this.f[0] + d[1] * this.f[1] + d[2] * this.f[2];
    if (z < 0.2) return false;
    out.x = ((d[0] * this.r[0] + d[1] * this.r[1] + d[2] * this.r[2]) / z) * this.scale;
    out.y = ((d[0] * this.u[0] + d[1] * this.u[1] + d[2] * this.u[2]) / z) * this.scale;
    return true;
  }
}
