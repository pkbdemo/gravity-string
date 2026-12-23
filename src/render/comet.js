// 彗星本體與彗尾。彗尾沿著真正飛過的軌跡彎曲，所以繞行時會拉出圓弧。

const N = 160, Q = { x: 0, y: 0 }, A = { x: 0, y: 0 }, B = { x: 0, y: 0 }, C = [0, 0, 0];
const TAIL = 104; // 尾長（以模擬 tick 計）

export class Trail {
  constructor() { this.xs = new Float64Array(N); this.ys = new Float64Array(N); this.reset(0, 0, 400); }
  reset(x, y, sp) { for (let i = 0; i < N; i++) { this.xs[i] = x - (i * sp) / 60; this.ys[i] = y; } this.head = 0; this.tick = 0; this.dist = 0; this.x = x; this.y = y; }
  /** 每 2 tick 記一次 */
  push(tick, x, y) {
    if (tick & 1) return;
    this.dist += Math.hypot(x - this.xs[this.head], y - this.ys[this.head]);
    this.head = (this.head + N - 1) % N; this.xs[this.head] = x; this.ys[this.head] = y; this.tick = tick;
  }
  /** 往回推 back 個 tick 的位置 */
  at(now, back, out) {
    const j = (this.tick - now + back) / 2;
    if (j <= 0) { const k = back <= 0 ? 0 : Math.min(1, back / Math.max(0.001, now - this.tick)); const i = this.head; out.x = this.x + (this.xs[i] - this.x) * k; out.y = this.y + (this.ys[i] - this.y) * k; return out; }
    const i = Math.min(N - 2, Math.floor(j)), f = Math.min(1, j - i), a = (this.head + i) % N, b = (this.head + i + 1) % N;
    out.x = this.xs[a] + (this.xs[b] - this.xs[a]) * f; out.y = this.ys[a] + (this.ys[b] - this.ys[a]) * f; return out;
  }
}

const mix = (a, b, k) => { for (let i = 0; i < 3; i++) C[i] = a[i] + (b[i] - a[i]) * k; return C; };

/** o：{ now, time, k 亮度, nova 0~1, beat 0~1, vx, vy } */
export function drawComet(R, tr, skin, o) {
  const s = R.front, len = TAIL * (1 + 0.35 * o.nova), base = tr.dist / 300, n = R.small ? 24 : 34;
  for (const [off, w0, w1, ln, al, wave, freq, ph] of skin.strands) {
    R.strip(s, 1);
    for (let i = 0; i <= n; i++) {
      const u = i / n, back = u * len * ln;
      tr.at(o.now, back, Q); tr.at(o.now, Math.max(0, back - 2), A); tr.at(o.now, back + 2, B);
      let nx = A.y - B.y, ny = B.x - A.x; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const d = off * Math.pow(u, 1.25) + wave * Math.sin(freq * u * 6.283 - o.time * 7 + ph) * Math.min(1, u * 2.2);
      const w = (w0 + (w1 - w0) * u) * (0.55 + 0.45 * Math.min(1, u * 7)) * (1 + 0.6 * o.nova);
      R.pt(s, Q.x + nx * d, Q.y + ny * d, nx, ny, w, u * ln - base, mix(skin.inner, skin.outer, Math.pow(u, 0.75)), al * Math.pow(1 - u, 1.45) * 1.35 * o.k);
    }
    if (skin.eyes) { // 翟星：雉尾羽眼
      tr.at(o.now, len * ln * 0.8, Q); tr.at(o.now, len * ln * 0.76, A); let nx = A.y - Q.y, ny = Q.x - A.x; const l = Math.hypot(nx, ny) || 1;
      const d = off * 0.76 + wave * Math.sin(freq * 0.8 * 6.283 - o.time * 7 + ph);
      R.sprite(R.over, 2, Q.x + (nx / l) * d, Q.y + (ny / l) * d, 9, 9, 0, skin.outer, 0.75 * o.k); R.sprite(R.over, 0, Q.x + (nx / l) * d, Q.y + (ny / l) * d, 7, 7, 0, skin.inner, 0.9 * o.k);
    }
  }
  const mark = (u, fn) => { tr.at(o.now, u * len, Q); tr.at(o.now, u * len + 2, B); let tx = Q.x - B.x, ty = Q.y - B.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; fn(Q.x, Q.y, tx, ty, 1 - u); };
  if (skin.nodes) for (let i = 1; i <= skin.nodes; i++) mark((i / skin.nodes) * 1.05, (x, y, tx, ty, k) => R.line(s, 0, x - ty * 9, y + tx * 9, x + ty * 9, y - tx * 9, 4, skin.inner, 0.9 * Math.max(0.08, k) * o.k)); // 竹節
  if (skin.leaves) for (let i = 1; i <= skin.leaves; i++) mark(i / (skin.leaves + 1), (x, y, tx, ty, k) => { // 蒿葉
    for (const q of [-1, 1]) { const L = 34 * (0.4 + k * 0.6), a = 0.62 * q, c = Math.cos(a), d = Math.sin(a), bx = -(tx * c - ty * d), by = -(tx * d + ty * c); R.line(s, 1, x, y, x + bx * L, y + by * L, 4.5, skin.outer, 0.9 * k * o.k, 0, 0, 0.4); }
  });

  const x = tr.x, y = tr.y, a = Math.atan2(o.vy, o.vx), O = R.over, b = 1 + 0.22 * o.beat, g = 1 + 1.1 * o.nova;
  R.sprite(O, 0, x, y, 64 * g * b, 64 * g * b, 0, skin.outer, 0.30 * o.k);
  R.sprite(O, 0, x - Math.cos(a) * 7, y - Math.sin(a) * 7, 36 * g, 23 * g, a, skin.inner, 0.95 * o.k);
  R.sprite(O, 1, x, y, 40 * b * g, 40 * b * g, a + 0.785, skin.inner, 0.42 * o.k);
  R.sprite(O, 0, x, y, 15 * g, 15 * g, 0, skin.core, 2.4 * o.k);
}

/** 影子：先前的紀錄或對手，一顆淡藍色的彗星 */
export function drawGhost(R, tr, now, k) {
  const c = [0.42, 0.62, 1], s = R.back, base = tr.dist / 300; R.strip(s, 1);
  for (let i = 0; i <= 22; i++) { const u = i / 22; tr.at(now, u * 84, Q); tr.at(now, Math.max(0, u * 84 - 2), A); tr.at(now, u * 84 + 2, B); let nx = A.y - B.y, ny = B.x - A.x; const l = Math.hypot(nx, ny) || 1; R.pt(s, Q.x, Q.y, nx / l, ny / l, 5 + 9 * u, u - base, c, 0.95 * (1 - u) ** 1.6 * k); }
  R.sprite(R.under, 0, tr.x, tr.y, 44, 44, 0, c, 0.42 * k); R.sprite(R.under, 0, tr.x, tr.y, 15, 15, 0, [0.8, 0.9, 1], 1.15 * k);
}
