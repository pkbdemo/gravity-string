// 場景：每一幀把模擬狀態翻譯成要畫的東西。

import { bodyPos, rockPos, beamState, CELL, H, LAP, HOLE, CRACK } from '../core/world.js';
import { DT, RC } from '../core/sim.js';
import { SKINS } from '../data/skins.js';
import { Camera } from './camera.js';
import { Grade, airOf, lookOf, rockLook } from './palette.js';
import { Fx } from './fx.js';
import { Trail, drawComet, drawGhost } from './comet.js';

const P = { x: 0, y: 0, vx: 0, vy: 0 }, Q = { x: 0, y: 0 }, W = { x: 0, y: 0 }, Z = { x: 0, y: 0 }, BM = { on: false, k: 0, warn: 0 };
const GOLD = [1, 0.72, 0.32], PALE = [0.8, 0.86, 1], FIRE = [1, 0.30, 0.06], DANGER = [1, 0.22, 0.16], SIGN = [1, 0.70, 0.34], VR = 2300;
const mod = (a, n) => ((a % n) + n) % n;

export class Scene {
  constructor(R, sky) {
    this.R = R; this.lib = R.lib; this.sky = sky;
    this.cam = new Camera(); this.grade = new Grade(); this.fx = new Fx(R.small);
    this.trail = new Trail(); this.ghostTrail = new Trail();
    this.skin = SKINS[0]; this.x = 0; this.y = 0; this.T = 0; this.voidS = 0; this.alive = 1; this.nova = 0;
    this.signOf = null; this.signs = new Map();
    this.out = { lamp: [0, 0, 1], lampC: [1, 1, 1], void: [0, 0, VR, 0] };
  }

  reset(sim) {
    this.sim = sim; this.fx.reset(); this.trail.reset(sim.x, sim.y, sim.sp); this.x = sim.x; this.y = sim.y; this.voidS = sim.voidX; this.alive = 1; this.nova = 0; this.grade.at(sim.x);
    this.cam.jump(sim.x, sim.y);
  }

  // 宿名大字：比星球遠一層，會比前景慢一點退後
  #sign(st) {
    const { R, cam } = this; R.signs.length = 0; const K = st.signK ?? 1; if (!this.signOf || K < 0.01) return; const c0 = Math.max(0, Math.floor(cam.x / CELL));
    for (const [c, s] of this.signs) if (c < c0 - 1 || c > c0 + 1) { R.gl.deleteTexture(s.tex); this.signs.delete(c); }
    for (let c = c0; c <= c0 + 1; c++) {
      const v = (c * CELL + 560 - cam.x) * 0.6, L = cam.halfL; if (v > L * 1.5 || v < -L * 1.5) continue;
      let s = this.signs.get(c); if (!s) { const t = this.signOf(c); s = { tex: R.signTexture(t.canvas), w: t.w, h: t.h }; this.signs.set(c, s); }
      const e = Math.min(1, Math.max(0, (L * 1.05 - v) / (L * 0.5))) * Math.min(1, Math.max(0, (v + L * 0.92) / (L * 0.62))); if (e <= 0) continue;
      R.signs.push({ tex: s.tex, x: cam.x + v, y: cam.y * 0.9, w: s.w, h: s.h, c: SIGN, a: (c % LAP % 7 === 0 ? 0.52 : 0.38) * e * K });
    }
  }
  forgetSigns() { for (const s of this.signs.values()) this.R.gl.deleteTexture(s.tex); this.signs.clear(); }

  /** 模擬每走一步都要呼叫，記下軌跡 */
  track(sim) { this.trail.push(sim.tick, sim.x, sim.y); }
  handle(e) { this.fx.handle(e, this); }
  pos(p, out) { bodyPos(p, this.T, P); out.x = P.x; out.y = P.y; return out; }

  /** st：{ a 內插, dt 遊戲時間差, real 真實時間差, time, skin, aim, hint, beat, ghost, bestX, grey, expo, reduce } */
  frame(st) {
    const { R, cam, fx, grade } = this, sim = this.sim, a = st.a, dt = st.dt;
    this.skin = st.skin || SKINS[0];
    const now = sim.tick - 1 + a, T = (this.T = Math.max(0, now * DT));
    const x = (this.x = sim.px + (sim.x - sim.px) * a), y = (this.y = sim.py + (sim.y - sim.py) * a);
    this.trail.x = x; this.trail.y = y;
    const nova = sim.nova > 0 ? Math.min(1, sim.nova / 90) : 0; this.nova += (nova - this.nova) * (1 - Math.exp(-dt / 0.15));
    let ax = null;
    if (sim.tp) { bodyPos(sim.tp, T, P); ax = P.x; }
    if (!sim.dead) cam.update(dt, { x, y, vx: sim.vx, ax, sp: sim.sp, cruise: sim.diff.cruise, nova: sim.nova > 0 });
    else cam.update(dt, { x, y, vx: 0, ax: null, sp: 0, cruise: 1, nova: false });
    cam.motion = st.reduce ? 0.25 : 1;
    fx.update(dt, x, y, st.real); if (!sim.dead) fx.shed(dt, this, this.nova + Math.max(0, sim.sp / sim.diff.cruise - 1));
    this.alive += ((sim.dead ? 0 : 1) - this.alive) * (1 - Math.exp(-dt / 0.03));
    grade.at(cam.x);
    const prog = cam.x / CELL; this.sky.orient(prog);

    R.begin();
    this.#sign(st); this.#constellations(prog, st);
    this.#strings(st, x, y);
    this.#field(st, T, x, y);
    if (st.ghost) { const g = st.ghost; this.ghostTrail.x = g.px + (g.x - g.px) * a; this.ghostTrail.y = g.py + (g.y - g.py) * a; if (!g.dead) drawGhost(R, this.ghostTrail, now, 0.9); }
    this.#tether(st, T, x, y);
    if (this.alive > 0.02) this.#comet(st, now, x, y);
    fx.draw(R, this);

    const o = this.out; cam.view(x, y, W);
    o.lamp[0] = W.x; o.lamp[1] = W.y; o.lamp[2] = (0.85 + 0.25 * st.beat + 2.2 * this.nova) * this.alive;
    for (let i = 0; i < 3; i++) o.lampC[i] = this.skin.inner[i] * 0.75 + this.skin.core[i] * 0.25;
    this.voidS += (sim.voidX - this.voidS) * (1 - Math.exp(-dt / (this.voidS > sim.voidX + 60 ? 0.5 : 0.05)));
    const near = Math.max(0, 1 - (x - this.voidS) / 900); o.void[0] = this.voidS - VR; o.void[1] = cam.y; o.void[3] = sim.zen || st.noVoid ? 0 : 0.42 + 0.58 * near;
    R.render({ cam, grade, sky: this.sky, time: st.time % 4000, lamp: o.lamp, lampC: o.lampC, void: o.void, expo: st.expo ?? 1, grey: st.grey || 0, flash: fx.flash * (st.reduce ? 0.15 : 1), flashC: fx.flashC, aberr: st.reduce ? 0 : fx.aberr + 0.0022 * this.nova, bloom: 0.085 + 0.03 * this.nova });
    return near;
  }

  // 星宿連線：飛進一宿時一筆一筆亮起
  #constellations(prog, st) {
    const { R, cam, sky } = this, lat = cam.y * 0.12, c0 = Math.floor(prog);
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0) continue;
      const f = sky.figures[mod(c, LAP)], t = prog - c, k = Math.min(1, Math.max(0, (t - 0.1) / 0.42)), fade = t > 1 ? Math.max(0, 1 - (t - 1) / 0.45) : t < 0 ? 0.35 * Math.max(0, 1 + t / 0.4) : 1;
      if (fade <= 0) continue;
      const lit = t < 0 ? 0 : k * f.links.length, dim = st.dimSky ? 0.6 : 1;
      f.links.forEach(([i, j], n) => {
        const g = Math.min(1, Math.max(0, lit - n));
        if (!sky.project(f.pts[i], W) || !sky.project(f.pts[j], Z)) return;
        const x1 = cam.x + W.x, y1 = cam.y + W.y - lat, x2 = cam.x + Z.x, y2 = cam.y + Z.y - lat, l = Math.hypot(x2 - x1, y2 - y1) || 1, m = Math.min(0.3, 11 / l);
        const px = x1 + (x2 - x1) * m, py = y1 + (y2 - y1) * m, qx = x2 - (x2 - x1) * m, qy = y2 - (y2 - y1) * m;
        R.line(R.back, 4, px, py, qx, qy, 0.7, PALE, 0.10 * fade * dim);
        if (g > 0) R.line(R.back, 0, px, py, px + (qx - px) * g, py + (qy - py) * g, 5, GOLD, 0.62 * fade * dim);
      });
      f.pts.forEach((p, n) => { if (!sky.project(p, W)) return; const g = Math.min(1, Math.max(0, lit * 1.2 + 0.6 - n * (f.links.length / f.pts.length))); R.sprite(R.under, 0, cam.x + W.x, cam.y + W.y - lat, 13, 13, 0, GOLD, (0.16 + 0.75 * g) * fade * dim); R.sprite(R.under, 1, cam.x + W.x, cam.y + W.y - lat, 22, 22, 0.785, GOLD, 0.3 * g * fade * dim); });
    }
  }

  // 航道兩側的弦與每宿之間的琴柱
  #strings(st, x, y) {
    const { R, cam, fx, sim } = this, lo = cam.x - cam.halfL - 40, hi = cam.x + cam.halfL + 40, col = this.skin.string, back = R.back;
    for (let c = Math.max(0, Math.floor(lo / CELL)); c <= Math.floor(hi / CELL); c++) {
      const a = Math.max(lo, c * CELL), b = Math.min(hi, (c + 1) * CELL);
      if (c > 0 && c * CELL > lo && c * CELL < hi) {
        const gx = c * CELL; R.line(back, 2, gx, -H, gx, H, 1.6, this.grade.accent, 0.3, 0.3, 0, 22);
        for (const s of [1, -1]) { R.sprite(R.under, 1, gx, s * H, 30, 30, 0, this.grade.accent, 0.9); R.sprite(R.under, 0, gx, s * H, 12, 12, 0, this.grade.accent, 1); }
      }
      if (st.noEdge) continue;
      for (const s of [1, -1]) {
        const here = Math.floor(sim.x / CELL) === c, e = here ? fx.edge[s] : null, pull = here && sim.edge === s ? Math.max(0, y * s - H) : 0, alive = !here || sim.edgeAlive(s, c);
        if (!e && !pull) { if (alive) R.line(back, 0, a, s * H, b, s * H, 5, col, 0.34); else R.line(back, 2, a, s * H, b, s * H, 1.2, col, 0.07, 0.07, 0, (b - a) / 16); continue; }
        const amp = e ? e.amp * Math.exp(-e.t * 3.4) * Math.cos(e.t * 46) : 0, gap = e && e.cut ? Math.min(900, e.t * 1500) : -1, k = e && e.cut ? Math.max(0, 1 - e.t / 1.2) : 1, ex = e ? e.x : x;
        for (const q of gap >= 0 ? [-1, 1] : [0]) {
          R.strip(back, 0);
          const from = q > 0 ? Math.max(a, ex + gap) : a, to = q < 0 ? Math.min(b, ex - gap) : b; if (to - from < 4) continue;
          const n = Math.min(70, Math.ceil((to - from) / 16));
          for (let i = 0; i <= n; i++) {
            const px = from + ((to - from) * i) / n, d = Math.abs(px - x), v = pull * Math.max(0, 1 - d / 300) ** 1.4 + amp * Math.sin((px - ex) * 0.021 + (q < 0 ? 0 : 1)) * Math.exp(-Math.abs(px - ex) / 420);
            R.pt(back, px, s * (H + v), 0, 1, 5, 0, col, (0.36 + 0.7 * Math.exp(-d / 180)) * k);
          }
        }
      }
    }
    if (st.bestX > sim.world.x0 + 400 && st.bestX > lo && st.bestX < hi) R.line(back, 2, st.bestX, -H, st.bestX, H, 1.5, GOLD, 0.5, 0.5, 0, 34);
  }

  // 星球、黑洞、火弦、小行星、星屑
  #field(st, T, x, y) {
    const { R, cam, sim, lib, grade } = this, w = sim.world, lo = cam.x - cam.halfL - 340, hi = cam.x + cam.halfL + 340, ac = grade.accent, under = R.under;
    let i = w.indexAt(lo - 500, this.i0 || 0); this.i0 = i; i = Math.max(0, i - 1);
    const hot = sim.dead ? null : sim.tp || sim.target;
    for (; i < w.segs.length && w.segs[i].a.x < hi + 420; i++) {
      const g = w.segs[i];
      for (const p of g.planets) {
        p.hl = (p.hl || 0) + ((p === hot ? 1 : 0) - (p.hl || 0)) * Math.min(1, st.dt * 12);
        if (sim.broken.has(p.id)) continue;
        bodyPos(p, T, P); if (P.x < lo || P.x > hi) continue;
        if (p.kind === HOLE) {
          R.body(P.x, P.y, p.r, 2, 0, 0, 0, 0, 0.3, p.tilt * 0.7, 0, p.hl, ac, 1);
          cam.view(P.x, P.y, W); R.addLens(W.x, W.y, p.r, 0.62); continue;
        }
        const look = lookOf(p, p.kind === CRACK), left = p.kind === CRACK ? sim.fuse.get(p.id) : undefined, crack = left === undefined ? 0 : 1 - left / (sim.diff.fuse / DT);
        R.body(P.x, P.y, p.r, 0, p.phase + p.spin * st.time, p.tilt, lib.layer(look), p.ring, p.ringTilt, p.ringRoll, Math.max(0.02, crack), p.hl * (sim.tp === p ? 0.5 : 0.85), airOf(look), 1);
        if (crack > 0) R.sprite(under, 0, P.x, P.y, p.r * (2.2 + crack), p.r * (2.2 + crack), 0, FIRE, crack * 0.5);
      }
      for (const b of g.beams) {
        if (sim.broken.has(b.id)) continue;
        beamState(b, T, BM); const f = R.front, l = Math.hypot(b.bx - b.ax, b.by - b.ay);
        if (BM.on) { const k = Math.min(1, BM.k * 14) * Math.min(1, (1 - BM.k) * 10); R.line(f, 3, b.ax, b.ay, b.bx, b.by, 26 * (0.4 + 0.6 * k), FIRE, 1.15 * k, 1.15 * k, 0, l / 90); }
        else { R.line(R.back, 2, b.ax, b.ay, b.bx, b.by, 1.6, FIRE, 0.22 + BM.warn * 0.9, 0.22 + BM.warn * 0.9, 0, l / 13); if (BM.warn > 0) R.line(f, 0, b.ax, b.ay, b.bx, b.by, 3 + 7 * BM.warn, FIRE, BM.warn * (0.35 + 0.3 * Math.sin(st.time * 60))); }
        const glow = BM.on ? 1 : BM.warn;
        R.body(b.ax, b.ay, 12, 3, 0, 0, 0, 0, 0, 0, glow, 0, FIRE, 1); R.body(b.bx, b.by, 12, 3, 0, 0, 0, 0, 0, 0, glow, 0, FIRE, 1);
      }
      for (const k of g.rocks) {
        if (sim.broken.has(k.id)) continue;
        rockPos(k, T, Q); if (Q.x < lo || Q.x > hi) continue;
        const h = k.look * 97; R.rock(Math.floor(k.look * 4), Q.x, Q.y, k.r * 1.12, Math.sin(h), Math.cos(h * 1.7), 0.6, k.phase + k.spin * st.time, lib.layer(rockLook(Math.floor(k.x / CELL))), 0);
      }
      for (const s of g.dust) {
        if (sim.taken.has(s.id) || s.x < lo || s.x > hi) continue;
        const tw = 0.75 + 0.25 * Math.sin(st.time * 5 + s.id * 1.7), bob = Math.sin(st.time * 2 + s.id) * 2;
        R.sprite(under, 1, s.x, s.y + bob, 15 * tw, 15 * tw, 0.785, this.skin.spark, 1.0); R.sprite(under, 0, s.x, s.y + bob, 10, 10, 0, ac, 0.55);
      }
      for (const s of g.guests) {
        if (sim.taken.has(s.id) || s.x < lo || s.x > hi) continue;
        const u = (st.time * 0.7 + s.id * 0.37) % 1; R.sprite(under, 1, s.x, s.y, 52 + 9 * Math.sin(st.time * 4), 52 + 9 * Math.sin(st.time * 4), st.time * 0.5, GOLD, 1.7); R.sprite(under, 0, s.x, s.y, 24, 24, 0, GOLD, 1.3); R.sprite(under, 2, s.x, s.y, 14 + 34 * u, 14 + 34 * u, 0, GOLD, 0.7 * (1 - u));
      }
    }
    // 準星：現在按下去會勾住哪一顆
    if (!sim.dead && !sim.tp && sim.target && !st.noAim) {
      const p = sim.target; bodyPos(p, T, P); const r = (p.kind === HOLE ? p.r * 2 : p.r) + 17 + 2 * Math.sin(st.time * 6), c = p.kind === HOLE ? DANGER : this.skin.string, k = 0.55 + 0.45 * (st.hint || 0);
      R.sprite(under, 4, P.x, P.y, r / 0.9, r / 0.9, st.time * 0.9, c, 0.95 * k);
      const dx = P.x - x, dy = P.y - y, l = Math.hypot(dx, dy) || 1, s0 = 20, s1 = l - r; if (s1 > s0 + 8) R.line(R.back, 2, x + (dx / l) * s0, y + (dy / l) * s0, x + (dx / l) * s1, y + (dy / l) * s1, 1.4, c, 0.18 + 0.5 * (st.hint || 0), 0.5 * k, 0, (s1 - s0) / 11);
    }
  }

  // 引力弦：剛勾住時像被撥動的琴弦一樣振動
  #tether(st, T, x, y) {
    const { R, sim, fx } = this, col = this.skin.string, f = R.front;
    const string = (x1, y1, x2, y2, A, ph, al) => {
      const l = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / l, ny = (x2 - x1) / l, n = 26;
      R.strip(f, 0);
      for (let i = 0; i <= n; i++) { const u = i / n, d = A * (Math.sin(u * 3.1416) * Math.cos(ph) + 0.45 * Math.sin(u * 6.2832) * Math.cos(ph * 2.02 + 1) + 0.25 * Math.sin(u * 9.4248) * Math.sin(ph * 3.01)); R.pt(f, x1 + (x2 - x1) * u + nx * d, y1 + (y2 - y1) * u + ny * d, nx, ny, 7, 0, col, al); }
    };
    if (sim.tp) {
      const p = sim.tp; bodyPos(p, T, P); const l = Math.hypot(x - P.x, y - P.y) || 1, r = p.kind === HOLE ? p.r * 1.5 : p.r * 0.985, ax = P.x + ((x - P.x) / l) * r, ay = P.y + ((y - P.y) / l) * r;
      const A = fx.pluckA * Math.exp(-fx.pluckT * 4.2) * Math.min(1, l / 170) + 0.7; string(ax, ay, x, y, A, fx.pluckT * 74, 1.15);
      R.sprite(R.over, 0, ax, ay, 15, 15, 0, col, 1.0); R.sprite(R.over, 2, ax, ay, 8, 8, 0, col, 0.7);
      if (st.aim !== false) { // 放手後的飛行方向
        const v = Math.hypot(sim.vx, sim.vy) || 1, ux = sim.vx / v, uy = sim.vy / v, L = 235; R.line(R.back, 2, x + ux * 26, y + uy * 26, x + ux * L, y + uy * L, 1.9, col, 0.8, 0, 0, L / 13);
      }
    }
    for (const q of fx.loose) { const u = q.t / 0.34, e = 1 - (1 - u) ** 3, l = Math.hypot(q.x - q.px, q.y - q.py) || 1, sx = q.px + ((q.x - q.px) / l) * q.r, sy = q.py + ((q.y - q.py) / l) * q.r; string(sx, sy, q.x + (sx - q.x) * e, q.y + (sy - q.y) * e, 15 * (1 - u), q.t * 95, 0.9 * (1 - u)); }
  }

  #comet(st, now, x, y) {
    const { R, sim } = this, O = R.over, blink = sim.safe > 0 && sim.nova === 0 ? 0.55 + 0.45 * Math.cos(st.time * 34) : 1;
    drawComet(R, this.trail, this.skin, { now, time: st.time, k: this.alive * blink, nova: this.nova, beat: st.beat, vx: sim.vx, vy: sim.vy });
    if (this.nova > 0.02) {
      R.sprite(O, 6, x, y, 118, 118, st.time * 1.3, GOLD, 0.8 * this.nova); R.sprite(O, 1, x, y, 170 + 24 * st.beat, 170 + 24 * st.beat, st.time * 0.8, GOLD, 0.8 * this.nova);
      R.sprite(O, 5 + 0.49 * Math.min(0.999, sim.nova / 600), x, y, 44, 44, 0, GOLD, 1);
    } else if (sim.meter >= 1) { const u = (st.time * 1.1) % 1; R.sprite(O, 2, x, y, 27, 27, 0, GOLD, 0.9); R.sprite(O, 2, x, y, 27 + 26 * u, 27 + 26 * u, 0, GOLD, 0.6 * (1 - u)); }
    else if (sim.meter > 0 && !st.noAim) R.sprite(O, 5 + 0.49 * Math.min(0.999, sim.meter), x, y, 25, 25, 0, this.grade.accent, 0.62);
  }
}
export { RC };
