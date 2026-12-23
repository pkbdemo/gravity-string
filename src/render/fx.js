// 粒子、碎片、震波、斷弦：把模擬事件變成看得見的反應。純視覺，不影響遊戲結果。

import { CRACK, HOLE } from '../core/world.js';
import { airOf, lookOf, rockLook } from './palette.js';

const MAX = 1500, V = { x: 0, y: 0 };
const GOLD = [1, 0.62, 0.2], WHITE = [1, 0.95, 0.86], HOT = [1, 0.32, 0.06], SMOKE = [0.32, 0.26, 0.24];
const rnd = (a, b) => a + Math.random() * (b - a);

export class Fx {
  constructor(small) {
    this.max = small ? 800 : MAX; this.few = small ? 0.6 : 1;
    this.ps = Array.from({ length: this.max }, () => ({ k: 0, x: 0, y: 0, vx: 0, vy: 0, dr: 0, t: 0, m: 1, s: 1, g: 0, ro: 0, sp: 0, c: WHITE, a: 1, st: 1, h: 0 }));
    this.reset();
  }
  reset() { this.n = 0; this.debris = []; this.waves = []; this.loose = []; this.edge = { 1: null, '-1': null }; this.pluckT = 9; this.pluckA = 0; this.flash = 0; this.flashC = WHITE; this.aberr = 0; this.emit = 0; this.ringT = 9; }

  add(k, x, y, vx, vy, life, size, c, a = 1, dr = 1.5, g = 0, st = 1, h = 0, sp = 0) {
    if (this.n >= this.max) return;
    const p = this.ps[this.n++];
    p.k = k; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.m = life; p.s = size; p.c = c; p.a = a; p.dr = dr; p.g = g; p.st = st; p.h = h; p.sp = sp; p.ro = sp ? Math.random() * 6.28 : 0;
  }
  burst(n, k, x, y, v0, v1, life, size, c, a, bx = 0, by = 0, dr = 2, st = 1) {
    for (let i = Math.ceil(n * this.few); i > 0; i--) { const q = Math.random() * 6.283, v = rnd(v0, v1); this.add(k, x, y, Math.cos(q) * v + bx, Math.sin(q) * v + by, life * rnd(0.5, 1.2), size * rnd(0.6, 1.3), c, a, dr, 0, st); }
  }
  cone(n, k, x, y, ang, spread, v0, v1, life, size, c, a, dr = 2, st = 1) {
    for (let i = Math.ceil(n * this.few); i > 0; i--) { const q = ang + rnd(-spread, spread), v = rnd(v0, v1); this.add(k, x, y, Math.cos(q) * v, Math.sin(q) * v, life * rnd(0.5, 1.2), size * rnd(0.6, 1.3), c, a, dr, 0, st); }
  }
  wave(x, y, v, k, life, c = null, a = 0) { if (this.waves.length > 7) this.waves.shift(); this.waves.push({ x, y, r: 6, v, k, t: 0, m: life, c, a }); }
  shards(x, y, r, n, layer, heat, vx, vy, v) {
    for (let i = Math.ceil(n * this.few); i > 0 && this.debris.length < 110; i--) {
      const q = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r * 0.85, sp = v * rnd(0.35, 1.25), ax = rnd(-1, 1), ay = rnd(-1, 1), az = rnd(-1, 1) || 0.1;
      this.debris.push({ m: i % 3 ? 4 + (i & 1) : i % 4, x: x + Math.cos(q) * d, y: y + Math.sin(q) * d, vx: Math.cos(q) * sp + vx, vy: Math.sin(q) * sp + vy, ax, ay, az, an: rnd(0, 6), w: rnd(-7, 7), s: r * rnd(0.09, 0.34), layer, heat, t: 0, life: rnd(0.9, 2.1) });
    }
  }

  handle(e, S) {
    const { sim, cam, grade, skin } = S, x = e.x, y = e.y, ac = grade.accent, sp = Math.hypot(sim.vx, sim.vy) || 1, ux = sim.vx / sp, uy = sim.vy / sp, dir = Math.atan2(uy, ux);
    switch (e.type) {
      case 'link': {
        S.pos(e.p, V); const l = Math.hypot(x - V.x, y - V.y) || 1, nx = (x - V.x) / l, ny = (y - V.y) / l;
        this.pluckT = 0; this.pluckA = 15; const ax = V.x + nx * e.p.r, ay = V.y + ny * e.p.r;
        this.cone(9, 3, ax, ay, Math.atan2(ny, nx), 0.9, 40, 170, 0.34, 3, skin.string, 0.9, 3, 2.4); this.add(0, ax, ay, 0, 0, 0.3, 30, skin.string, 0.9); this.add(2, x, y, 0, 0, 0.35, 15, skin.string, 0.7, 0, 1.6);
        break;
      }
      case 'release': {
        S.pos(e.p, V); this.loose.push({ px: V.x, py: V.y, r: e.p.r, x, y, t: 0 });
        const k = e.sling * (0.5 + 0.5 * e.tight);
        if (e.sling > 0.25) {
          this.cone(6 + 20 * k, 3, x, y, dir + Math.PI, 0.32, 60, 380, 0.5, 3.4, skin.spark, 0.9, 2.4, 3.2); this.add(2, x, y, ux * 60, uy * 60, 0.42, 18, skin.string, 0.5 + 0.5 * k, 1, 2.6);
          cam.punch = Math.max(cam.punch, 0.35 + 0.6 * k); cam.kick(-ux * 7 * k, -uy * 7 * k);
          if (k > 0.55) this.wave(x, y, 520, 7 * k, 0.42);
        }
        break;
      }
      case 'dust': this.add(1, e.s.x, e.s.y, 0, 0, 0.36, 11, skin.spark, 1, 0, 0.4, 1, 14); this.add(2, e.s.x, e.s.y, 0, 0, 0.3, 6, ac, 0.55, 0, 2.4); break;
      case 'guest': this.burst(34, 3, e.s.x, e.s.y, 80, 460, 0.7, 4, GOLD, 1, 0, 0, 2.6, 3); this.burst(14, 1, e.s.x, e.s.y, 20, 150, 1, 15, WHITE, 0.9); this.add(1, e.s.x, e.s.y, 0, 0, 0.6, 130, GOLD, 1.3, 0, 0.6); this.wave(e.s.x, e.s.y, 640, 9, 0.55, GOLD, 0.8); this.aberr = 0.004; break;
      case 'graze': {
        S.pos(e.p, V); const l = Math.hypot(x - V.x, y - V.y) || 1, tx = V.x + ((x - V.x) / l) * e.p.r, ty = V.y + ((y - V.y) / l) * e.p.r;
        this.cone(10 + 26 * e.q, 3, tx, ty, dir, 0.42, 150, 620, 0.42, 3.1, e.q > 0.6 ? WHITE : ac, 1, 2.6, 3.4); this.add(2, x, y, 0, 0, 0.4, 20, ac, 0.5 + 0.5 * e.q, 0, 1.9);
        cam.punch = Math.max(cam.punch, e.q * 0.9); cam.shake(0.12 + 0.24 * e.q); this.aberr = Math.max(this.aberr, 0.0045 * e.q);
        break;
      }
      case 'whiff': this.cone(6, 3, (x + e.ox) / 2, (y + e.oy) / 2, dir, 0.4, 90, 300, 0.3, 2.6, WHITE, 0.8, 2, 3); break;
      case 'mult': this.add(2, x, y, 0, 0, 0.55, 24, ac, 1, 0, 3.4); this.burst(12, 1, x, y, 60, 220, 0.6, 10, ac, 0.9, sim.vx * 0.5, sim.vy * 0.5); break;
      case 'ready': this.add(2, x, y, 0, 0, 0.8, 30, GOLD, 1, 0, 4.5); this.burst(26, 1, x, y, 90, 300, 0.9, 12, GOLD, 1, sim.vx * 0.6, sim.vy * 0.6); this.flash = 0.10; this.flashC = GOLD; break;
      case 'nova': this.wave(x, y, 1250, 26, 0.95, WHITE, 1); this.wave(x, y, 760, 14, 0.9, GOLD, 0.8); this.burst(90, 3, x, y, 140, 1050, 0.95, 5, WHITE, 1, 0, 0, 2.4, 4); this.burst(28, 0, x, y, 120, 520, 1.1, 12, HOT, 0.6); this.add(0, x, y, 0, 0, 0.16, 300, WHITE, 0.75, 0, 0.6); cam.shake(1); cam.punch = 1; this.flash = 0.6; this.flashC = [1, 0.95, 0.84]; this.aberr = 0.016; break;
      case 'novaEnd': this.wave(x, y, 420, 6, 0.6, GOLD, 0.6); break;
      case 'smash': case 'burst': {
        const big = e.type === 'burst' || e.cause !== 'rock', o = e.o || e.p, bx = sim.vx * (e.type === 'smash' ? 0.55 : 0), by = sim.vy * (e.type === 'smash' ? 0.55 : 0);
        const hole = o.kind === HOLE, beam = e.cause === 'beam', r = beam ? 16 : o.r, look = beam ? 15 : big ? lookOf(o, o.kind === CRACK) : rockLook(sim.cell);
        if (!hole) this.shards(e.ox, e.oy, r, big ? 30 : 9, S.lib.layer(look), big ? 0.75 : 0.25, bx, by, big ? 260 : 170);
        const col = beam || look > 11 && look < 16 ? HOT : look === 11 ? GOLD : airOf(look);
        this.burst(big ? 46 : 12, 3, e.ox, e.oy, 80, big ? 560 : 300, 0.65, 3.6, col, 1, bx, by, 2.4, 3); this.burst(big ? 16 : 4, 0, e.ox, e.oy, 10, 130, 0.8, r * 0.5, col, 0.5, bx * 0.6, by * 0.6);
        for (let i = 0; i < (big ? 6 : 2); i++) this.add(6, e.ox + rnd(-r, r) * 0.5, e.oy + rnd(-r, r) * 0.5, bx * 0.4 + rnd(-40, 40), by * 0.4 + rnd(-40, 40), rnd(0.8, 1.5), r * rnd(0.9, 1.5), SMOKE, 0.5, 1.2, 1.1, 1, 0, rnd(-0.6, 0.6));
        if (big) { this.wave(e.ox, e.oy, 620, 13, 0.6, col, 0.7); this.add(0, e.ox, e.oy, 0, 0, 0.32, r * 3.4, WHITE, 1.2, 0, 0.4); }
        cam.shake(big ? 0.62 : 0.26); this.aberr = Math.max(this.aberr, big ? 0.008 : 0.002);
        break;
      }
      case 'crack': S.pos(e.p, V); this.burst(16, 3, V.x, V.y, e.p.r * 1.1, e.p.r * 4, 0.4, 3, GOLD, 0.9, 0, 0, 1.5, 2.6); break;
      case 'edge': this.edge[e.side] = { x, t: 0, amp: 0, cut: false }; this.burst(8, 3, x, y, 40, 190, 0.35, 2.6, skin.string, 0.8, 0, 0, 2, 2.5); break;
      case 'edgeSnap': this.edge[e.side] = { x, t: 0, amp: 26, cut: true }; this.burst(24, 3, x, y, 80, 420, 0.5, 3, WHITE, 1, sim.vx * 0.3, 0, 2.6, 3); cam.shake(0.22); break;
      case 'cell': this.burst(20, 1, x, y, 40, 260, 1.1, 10, ac, 0.8, sim.vx * 0.7, sim.vy * 0.4, 1.4); break;
      case 'lap': for (let i = 0; i < 3; i++) this.wave(x, y, 520 + i * 260, 12 - i * 3, 0.9 + i * 0.35, GOLD, 0.8); this.burst(120, 1, x, y, 80, 720, 2.2, 12, GOLD, 1, sim.vx * 0.7, sim.vy * 0.5, 1.2, 1.4); this.burst(60, 3, x, y, 160, 900, 1.1, 4, WHITE, 1, sim.vx * 0.4, 0, 2, 3); this.flash = 0.22; this.flashC = GOLD; cam.shake(0.3); cam.punch = 0.8; break;
      case 'bounce': this.burst(14, 3, x, y, 60, 300, 0.4, 3, WHITE, 0.8, 0, 0, 2.4, 2.6); this.wave(x, y, 380, 6, 0.4); cam.shake(0.2); break;
      case 'die': {
        const voided = e.cause === 'void' || e.cause === 'hole';
        this.wave(x, y, 820, 20, 0.9, WHITE, 0.9); this.burst(voided ? 40 : 100, 3, x, y, 60, 720, 1.1, 4.6, skin.spark, 1, voided ? 0 : -sim.vx * 0.12, 0, 2.2, 4); this.burst(30, 1, x, y, 20, 240, 1.6, 13, skin.inner, 1); this.burst(20, 0, x, y, 10, 160, 1.3, 26, skin.outer, 0.6);
        this.add(0, x, y, 0, 0, 0.55, 300, WHITE, 1.5, 0, 0.7); this.shards(x, y, 14, 12, S.lib.layer(9), 1, ux * 40, uy * 40, 220);
        cam.shake(0.95); cam.punch = 0.8; this.flash = 0.4; this.flashC = WHITE; this.aberr = 0.013;
        break;
      }
    }
  }

  /** 彗星飛行時灑落的細塵 */
  shed(dt, S, k) {
    const { sim, skin } = S; this.emit += dt * (34 + 60 * k) * this.few;
    while (this.emit > 1) { this.emit--; const q = Math.random(); this.add(q < 0.7 ? 0 : 1, S.x + rnd(-5, 5), S.y + rnd(-5, 5), sim.vx * rnd(0.02, 0.22) + rnd(-22, 22), sim.vy * rnd(0.02, 0.22) + rnd(-22, 22), rnd(0.5, 1.5), q < 0.7 ? rnd(2, 4.2) : rnd(5, 9), Math.random() < 0.5 ? skin.spark : skin.outer, 0.85, 1.2); }
  }

  /** real：真實時間差。閃光照真實時間消退，慢動作時才不會白成一片 */
  update(dt, cx, cy, real = dt) {
    const ps = this.ps;
    for (let i = 0; i < this.n; i++) {
      const p = ps[i]; p.t += dt;
      if (p.t >= p.m) { this.n--; ps[i] = ps[this.n]; ps[this.n] = p; i--; continue; }
      const d = Math.exp(-p.dr * dt); p.vx *= d; p.vy *= d;
      if (p.h) { const k = 1 - Math.exp(-p.h * dt); p.x += (cx - p.x) * k; p.y += (cy - p.y) * k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.ro += p.sp * dt;
    }
    this.debris = this.debris.filter((q) => { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; const d = Math.exp(-0.7 * dt); q.vx *= d; q.vy *= d; q.an += q.w * dt; q.heat *= Math.exp(-1.6 * dt); return q.t < q.life; });
    this.waves = this.waves.filter((w) => { w.t += dt; w.r += w.v * dt; w.v *= Math.exp(-1.1 * dt); return w.t < w.m; });
    this.loose = this.loose.filter((q) => (q.t += dt) < 0.34);
    for (const s of [1, -1]) { const e = this.edge[s]; if (e && (e.t += dt) > 1.6) this.edge[s] = null; }
    this.pluckT += dt; this.flash *= Math.exp(-real / 0.1); this.aberr *= Math.exp(-real / 0.2);
  }

  draw(R, S) {
    const O = R.over, cam = S.cam;
    for (let i = 0; i < this.n; i++) {
      const p = this.ps[i], u = p.t / p.m, f = p.k === 2 ? 1 - u : 1 - u * u, s = p.s * (1 + p.g * u);
      if (p.k === 3) { const v = Math.hypot(p.vx, p.vy); R.sprite(O, 3, p.x, p.y, p.s * p.st * 0.6 + v * 0.028, p.s * 0.5 * (1 - u * 0.6), Math.atan2(p.vy, p.vx), p.c, p.a * f * 1.7); }
      else R.sprite(O, p.k, p.x, p.y, s, s, p.ro, p.c, p.a * f * (p.k === 6 ? 1 - u : 1));
    }
    for (const q of this.debris) { const k = Math.min(1, (q.life - q.t) * 2.5); R.rock(q.m, q.x, q.y, q.s * k, q.ax, q.ay, q.az, q.an, q.layer, q.heat); }
    for (const w of this.waves) {
      const u = w.t / w.m, f = (1 - u) * (1 - u); cam.view(w.x, w.y, V); if (cam.motion > 0.5) R.addWave(V.x, V.y, w.r, w.k * f);
      if (w.c) R.sprite(O, 2, w.x, w.y, w.r / 0.86, w.r / 0.86, 0, w.c, w.a * f);
    }
  }
}
