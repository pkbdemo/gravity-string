// 鏡頭：彗星停在畫面後側約三成處，繞行時以星球為錨，不跟著來回晃。

export class Camera {
  constructor() { this.x = 0; this.y = 0; this.vx = 0; this.halfL = 700; this.halfS = 400; this.zoom = 1; this.trauma = 0; this.kx = 0; this.ky = 0; this.t = 0; this.sx = 0; this.sy = 0; this.motion = 1; this.punch = 0; }

  size(w, h) {
    this.portrait = h > w * 1.05;
    const long = Math.max(w, h), short = this.portrait ? w : h, a = (this.portrait ? h : w) / short;
    this.baseS = Math.max(396, 560 / a); this.aspect = a; this.long = long;
    this.rx = this.portrait ? 0 : 1; this.ry = this.portrait ? 1 : 0;
    this.apply();
  }

  apply() { const z = this.zoom * (1 - this.punch * 0.05); this.halfS = this.baseS * z; this.halfL = this.halfS * this.aspect; this.halfW = this.portrait ? this.halfS : this.halfL; this.halfH = this.portrait ? this.halfL : this.halfS; }

  jump(x, y = 0) { this.x = x + this.lead(); this.y = y * 0.16; this.vx = 0; this.sx = this.sy = this.kx = this.ky = 0; this.trauma = 0; this.zoom = 1; this.punch = 0; this.apply(); }
  lead() { return this.halfL * (this.portrait ? 0.42 : 0.37); }

  /** focus：{x, y, vx, ax(錨點 x 或 null), sp, cruise, nova} */
  update(dt, focus) {
    const zoom = 1 + Math.min(0.12, Math.max(0, focus.sp / focus.cruise - 1) * 0.16) + (focus.nova ? 0.07 : 0);
    this.zoom += (zoom - this.zoom) * (1 - Math.exp(-dt / 0.6)); this.punch *= Math.exp(-dt / 0.18); this.apply();
    const tied = focus.ax !== null, want = (tied ? focus.x * 0.3 + focus.ax * 0.7 : focus.x) + this.lead();
    const k = tied ? 16 : 30, c = 2 * Math.sqrt(k), vt = tied ? 26 : focus.vx;
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) { this.vx += (k * (want - this.x) + c * (vt - this.vx)) * h; this.x += this.vx * h; }
    // 無論如何都要讓彗星留在畫面裡
    const lo = focus.x + this.halfL * 0.05 * -1, hi = focus.x + this.halfL * 0.8;
    if (this.x < lo) { this.x = lo; this.vx = Math.max(this.vx, focus.vx); }
    if (this.x > hi) { this.x = hi; this.vx = Math.min(this.vx, Math.max(0, focus.vx)); }
    this.y += (focus.y * 0.16 - this.y) * (1 - Math.exp(-dt / 0.34));
    this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 1.5);
    const s = this.trauma * this.trauma * 20 * this.motion, t = this.t;
    this.kx *= Math.exp(-dt / 0.09); this.ky *= Math.exp(-dt / 0.09);
    this.sx = s * (Math.sin(t * 61) + Math.sin(t * 97 + 1)) * 0.5 + this.kx * this.motion; this.sy = s * (Math.sin(t * 71 + 2) + Math.sin(t * 109)) * 0.5 + this.ky * this.motion;
  }

  shake(k) { this.trauma = Math.min(1, Math.max(this.trauma, k)); }
  kick(x, y) { this.kx += x; this.ky += y; }

  /** 世界座標 → 以畫面中心為原點的遊戲單位座標（給後製扭曲用） */
  view(x, y, out) { const dx = x - this.x - this.sx, dy = y - this.y - this.sy; out.x = this.rx * dx - this.ry * dy; out.y = this.ry * dx + this.rx * dy; return out; }

  /** 世界座標 → 螢幕比例座標（0~1，左上為原點），給 DOM 文字用 */
  screen(x, y, out) {
    const dx = x - this.x - this.sx, dy = y - this.y - this.sy, X = this.rx * dx - this.ry * dy, Y = this.ry * dx + this.rx * dy;
    out.x = 0.5 + (X / this.halfW) * 0.5; out.y = 0.5 - (Y / this.halfH) * 0.5; return out;
  }
}
