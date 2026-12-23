// 遊戲模擬核心：固定 120 Hz、不碰 DOM、只由「按住 / 放開」驅動。
// 同一個種子 + 同一串按放時間點 = 完全相同的一局，因此可以重播、當幽靈彗星、驗證分數。

import { World, difficulty, bodyPos, rockPos, beamState, CELL, LAP, H, HOLE, CRACK, HOLE_REACH } from './world.js';
import { clamp, dcos, dsin, datan2, ease, len, segDist, smooth } from './dmath.js';

export const DT = 1 / 120;
export const RC = 9;              // 彗核半徑
export const RANGE = 250;         // 弦能搆到的距離（從星面算起）
export const GRAZE = 30;          // 擦邊判定距離
export const OUT = H + 72;        // 飛出航道的極限
export const NOVA_TICKS = 600;    // 超新星持續 5 秒
export const CHAIN_TICKS = 420;   // 連擊維持 3.5 秒
const HOLE_GM = 8.6e6;
const K_CRUISE = ease(DT, 1.35), K_SPIN = ease(DT, 0.5), K_TAUT = ease(DT, 0.075);

const P = { x: 0, y: 0, vx: 0, vy: 0 };
const Q = { x: 0, y: 0 };
const B = { on: false, warn: 0, k: 0 };

export class Sim {
  constructor({ seed = 'demo', startCell = 0, zen = false, gift = false, world = null } = {}) {
    this.world = world || new World(seed, startCell);
    this.zen = zen;
    this.tick = 0;
    this.x = this.px = this.world.x0;
    this.y = this.py = 0;
    this.diff = difficulty(this.x);
    this.sp = this.diff.cruise * 0.92;
    this.vx = this.sp; this.vy = 0;
    this.maxX = this.x;
    this.si = 0;

    this.hold = false; this.want = false;
    this.target = null;
    this.tp = null;               // 目前勾住的星
    this.tr = 0; this.ta = 0; this.td = 1; this.tvr = 0; this.tacc = 0; this.tt = 0;
    this.lastId = 0; this.lastAt = -9999; this.lastLink = 0;

    this.score = 0; this.chain = 0; this.mult = 1; this.chainT = 0; this.topMult = 1;
    this.meter = gift ? 1 : 0;    // 第一次玩：開場就送一次超新星護佑
    this.nova = 0; this.safe = 0;
    this.edge = 0; this.edgeK = 60; this.edgeT = -1; this.edgeB = -1; // 邊界弦：正在拉扯的一側、上／下側斷在哪一宿
    this.gId = 0; this.gMin = 0; this.gLast = 0; this.gLastAt = -9999; this.rockId = 0;
    this.voidX = this.x - 1050;
    this.cell = this.diff.cell;
    this.dead = null;
    this.broken = new Set(); this.taken = new Set(); this.fuse = new Map();
    this.stats = { links: 0, grazes: 0, dust: 0, novas: 0, guests: 0, holes: 0, close: 0 };
    this.ev = []; this.quiet = false;
    this.world.ensure(this.x + 3200);
  }

  clone() {
    const s = Object.assign(Object.create(Sim.prototype), this);
    s.broken = new Set(this.broken); s.taken = new Set(this.taken); s.fuse = new Map(this.fuse);
    s.stats = { ...this.stats }; s.ev = []; s.quiet = true;
    return s;
  }

  get time() { return this.tick * DT; }
  emit(type, data) { if (!this.quiet) this.ev.push({ type, tick: this.tick, x: this.x, y: this.y, ...data }); }

  gain(base) { const v = Math.round(base) * this.mult * (this.nova > 0 ? 2 : 1); this.score += v; return v; }
  bump() {
    this.chain++; this.chainT = CHAIN_TICKS;
    const m = Math.min(9, 1 + Math.floor(this.chain / 5));
    if (m > this.mult) { this.mult = m; if (m > this.topMult) this.topMult = m; this.emit('mult', { m }); }
  }
  charge(v) {
    if (this.nova > 0 || this.meter >= 1) return;
    this.meter = Math.min(1, this.meter + v);
    if (this.meter > 0.9999) { this.meter = 1; this.emit('ready', {}); }
  }

  step(hold) {
    if (this.dead) return;
    this.tick++;
    const t = this.tick * DT, w = this.world;
    this.px = this.x; this.py = this.y;
    if ((this.tick & 15) === 0) { this.diff = difficulty(this.maxX); w.ensure(this.x + 3200); }
    const d = this.diff;
    this.si = w.indexAt(this.x, this.si);

    // --- 輸入 ---
    const pressed = hold && !this.hold;
    if (pressed) this.want = true;
    if (!hold) { this.want = false; if (this.tp) this.release(); }
    this.hold = hold;
    if (!this.tp) this.pick(t);
    if (this.want && !this.tp && this.target && this.tick - this.lastAt > 8) this.attach(t);
    else if (pressed && !this.tp && !this.target) this.emit('miss', {});

    // --- 移動 ---
    if (this.tp) this.swing(t, d); else this.fly(t, d);

    // --- 計時 ---
    if (this.nova > 0 && --this.nova === 0) { this.safe = 130; this.emit('novaEnd', {}); }
    if (this.safe > 0) this.safe--;
    if (this.chainT > 0 && --this.chainT === 0 && this.chain > 0) {
      if (this.mult > 1) { this.mult--; this.chain = (this.mult - 1) * 5; this.chainT = 190; this.emit('chainDrop', { m: this.mult }); } else this.chain = 0;
    }
    if (this.fuse.size) for (const [id, n] of this.fuse) {
      if (n === 1) { this.fuse.delete(id); this.burst(id, t); } else this.fuse.set(id, n - 1);
    }

    // --- 前進與追趕的「蝕」 ---
    if (this.x > this.maxX) { this.score += ((this.x - this.maxX) / 10) * this.mult * (this.nova > 0 ? 2 : 1); this.maxX = this.x; }
    const cell = Math.floor(this.maxX / CELL);
    if (cell > this.cell) {
      this.cell = cell; this.score += 100 * this.mult; this.emit('cell', { cell });
      const n = (cell - this.world.startCell) / LAP; if (Number.isInteger(n)) { const pts = 5000 * n; this.score += pts; this.emit('lap', { n, pts }); } // 29 站全飛過，回到起點
      this.prune();
    }
    if (!this.zen) {
      if (this.tick > 300) this.voidX += d.chase * d.cruise * (this.nova > 0 ? 0.4 : 1) * DT;
      if (this.voidX < this.maxX - 1500) this.voidX = this.maxX - 1500;
      if (this.x - 4 < this.voidX) this.hit('void', null, t);
    }
    if (!this.dead) this.touch(t);
    if (!this.dead && (this.y > OUT || this.y < -OUT)) this.hit('lost', null, t);
  }

  /** 決定此刻按下去會勾到哪顆星（畫面上永遠標示出來） */
  pick(t) {
    let best = null, bc = 1e9;
    const sp = this.sp || 1, ux = this.vx / sp, uy = this.vy / sp, segs = this.world.segs;
    const cool = Math.max(0, 1 - ((this.tick - this.lastAt) * DT) / 0.7);
    for (let i = Math.max(0, this.si - 2), e = Math.min(segs.length - 1, this.si + 3); i <= e; i++) {
      for (const p of segs[i].planets) {
        if (this.broken.has(p.id)) continue;
        bodyPos(p, t, P);
        const dx = P.x - this.x, dy = P.y - this.y, dist = len(dx, dy), gap = dist - p.r;
        if (gap > RANGE) continue;
        let c = gap - (62 * (dx * ux + dy * uy)) / dist;
        if (p.id === this.lastId) c += 150 * cool;
        if (this.target === p) c -= 16;
        if (p.kind === HOLE) c += 60;
        if (c < bc) { bc = c; best = p; }
      }
    }
    this.target = best;
  }

  attach(t) {
    const p = this.target;
    bodyPos(p, t, P);
    const dx = this.x - P.x, dy = this.y - P.y, r = len(dx, dy), nx = dx / r, ny = dy / r;
    const rx = this.vx - P.vx, ry = this.vy - P.vy;
    const vt = -rx * ny + ry * nx;
    let dir = vt >= 0 ? 1 : -1;
    if (Math.abs(vt) < 0.06 * this.sp) dir = ny <= 0 ? 1 : -1; // 幾乎正對星球時，往前進方向繞
    this.tp = p; this.tr = r; this.ta = datan2(dy, dx); this.td = dir;
    this.tvr = rx * nx + ry * ny; this.tacc = 0; this.tt = 0;
    if (this.edge) this.snapEdge();
    const fresh = p.id !== this.lastLink;
    if (fresh) {
      this.lastLink = p.id; this.stats.links++; this.bump();
      this.gain(p.kind === HOLE ? 80 : 20);
      if (p.kind === HOLE) this.stats.holes++;
    }
    if (p.kind === CRACK && !this.fuse.has(p.id)) { this.fuse.set(p.id, Math.ceil(this.diff.fuse / DT)); this.emit('crack', { p }); }
    this.emit('link', { p, r, fresh });
  }

  swing(t, d) {
    const p = this.tp;
    bodyPos(p, t, P);
    const clear = this.tr - p.r - RC, tight = clamp(1 - (clear - 12) / 90, 0, 1);
    const want = -(Math.max(0, this.tr - p.r - 84) * 1.15 + d.reel * (p.kind === HOLE ? 3 : 1) * this.tr);
    if (this.tvr > want) this.tvr += (want - this.tvr) * K_TAUT;
    else { // 朝星球衝得太快：弦會在撞上之前把你帶開，除非真的勾得太晚
      const tau = clamp((clear - 12) / Math.max(1, -this.tvr), 0.045, 0.16);
      this.tvr += (want - this.tvr) * (DT / (tau + DT));
    }
    const goal = d.cruise * (1.1 + 0.26 * tight) * (this.nova > 0 ? 1.25 : 1);
    this.sp += (goal - this.sp) * K_SPIN;
    const vt = Math.sqrt(Math.max(this.sp * this.sp - this.tvr * this.tvr, 0.16 * this.sp * this.sp));
    const da = (vt / this.tr) * DT;
    this.ta += this.td * da; this.tacc += da; this.tr += this.tvr * DT; this.tt++;
    const c = dcos(this.ta), s = dsin(this.ta);
    this.x = P.x + this.tr * c; this.y = P.y + this.tr * s;
    this.vx = -s * this.td * vt + c * this.tvr + P.vx;
    this.vy = c * this.td * vt + s * this.tvr + P.vy;
  }

  release() {
    const p = this.tp, clear = this.tr - p.r - RC, tight = clamp(1 - (clear - 12) / 90, 0, 1);
    const v = len(this.vx, this.vy) || 1;
    const sling = this.tacc > 0.5 ? smooth(0.5, 1.6, this.tacc) : 0;
    this.sp = Math.max(v, this.diff.cruise * (1 + sling * (0.16 + 0.2 * tight)) * (this.nova > 0 ? 1.25 : 1));
    this.vx *= this.sp / v; this.vy *= this.sp / v;
    this.tp = null; this.lastId = p.id; this.lastAt = this.tick;
    const left = this.fuse.get(p.id);
    if (left !== undefined && left * DT < 0.45) {
      this.stats.close++; this.bump();
      this.emit('bonus', { kind: 'close', pts: this.gain(80) });
    }
    this.emit('release', { p, sling, tight, turned: this.tacc });
  }

  fly(t, d) {
    const segs = this.world.segs;
    for (let i = Math.max(0, this.si - 2), e = Math.min(segs.length - 1, this.si + 2); i <= e; i++) {
      for (const p of segs[i].planets) {
        if (p.kind !== HOLE || this.broken.has(p.id)) continue;
        const dx = p.x - this.x, dy = p.y - this.y, r2 = dx * dx + dy * dy;
        if (r2 > HOLE_REACH * HOLE_REACH) continue;
        const f = 1 - r2 / (HOLE_REACH * HOLE_REACH), r = Math.sqrt(r2);
        const a = (HOLE_GM / Math.max(r2, 900)) * f * f * DT;
        this.vx += (dx / r) * a; this.vy += (dy / r) * a;
      }
    }
    this.glide(t, d);
    if (this.edge) {
      const over = this.y * this.edge - H;
      if (over <= 0 && this.vy * this.edge < 0) this.snapEdge(); else this.vy -= this.edge * this.edgeK * Math.max(0, over) * DT;
    }
    const v = len(this.vx, this.vy) || 1;
    this.sp = v + (d.cruise * (this.nova > 0 ? 1.32 : 1) - v) * K_CRUISE;
    this.vx *= this.sp / v; this.vy *= this.sp / v;
    this.x += this.vx * DT; this.y += this.vy * DT;
    // 航道兩側各有一條弦：每宿每側能把你彈回來一次，彈完就斷
    if (!this.edge) {
      const side = this.y > H ? 1 : this.y < -H ? -1 : 0;
      if (side && this.vy * side > 0 && this.edgeAlive(side)) {
        this.edge = side; this.edgeK = Math.max(60, (this.vy * this.vy) / (54 * 54));
        this.emit('edge', { side });
      }
    }
  }

  edgeAlive(side, cell = Math.floor(this.x / CELL)) { return this.zen || (side > 0 ? this.edgeT : this.edgeB) !== cell; }

  snapEdge() {
    const side = this.edge, cell = Math.floor(this.x / CELL);
    if (side > 0) this.edgeT = cell; else this.edgeB = cell;
    this.edge = 0;
    this.emit('edgeSnap', { side });
  }

  /** 快要擦撞時微幅偏轉，把「差一點點」變成驚險擦邊；越後面的星宿幫得越少 */
  glide(t, d) {
    const v = len(this.vx, this.vy) || 1, ux = this.vx / v, uy = this.vy / v, segs = this.world.segs, help = 0.5 - 0.3 * Math.min(1, d.t);
    for (let i = Math.max(0, this.si - 1), e = Math.min(segs.length - 1, this.si + 2); i <= e; i++) {
      for (const p of segs[i].planets) {
        if (p.kind === HOLE || this.broken.has(p.id)) continue;
        bodyPos(p, t, P);
        const dx = P.x - this.x, dy = P.y - this.y, s = dx * ux + dy * uy;
        if (s <= 14 || s > p.r + 170) continue;
        const cr = ux * dy - uy * dx, b = Math.abs(cr), rim = p.r + RC + 7;
        if (b >= rim || b < rim * (1 - help)) continue;
        const a = clamp(((rim - b) / s) * Math.min(1, (DT * v * 1.6) / s), 0, 0.05) * (cr > 0 ? -1 : 1);
        const nx = this.vx - this.vy * a, ny = this.vy + this.vx * a, k = v / len(nx, ny); // 只轉向，不改變速率
        this.vx = nx * k; this.vy = ny * k;
        return;
      }
    }
  }

  /** 碰撞、擦邊、撿取 */
  touch(t) {
    const segs = this.world.segs, x = this.x, y = this.y;
    let inside = false;
    for (let i = Math.max(0, this.si - 2), e = Math.min(segs.length - 1, this.si + 3); i <= e; i++) {
      const g = segs[i];
      for (const p of g.planets) {
        if (this.broken.has(p.id)) continue;
        bodyPos(p, t, P);
        const gap = len(P.x - x, P.y - y) - p.r - RC;
        if (gap < -1.4) {
          if (this.safe > 0) inside = true;
          this.hit(p.kind === HOLE ? 'hole' : 'planet', p, t);
          if (this.dead) return;
        } else if (gap < GRAZE && this.safe === 0) {
          if (this.gId !== p.id) { this.gId = p.id; this.gMin = gap; } else if (gap < this.gMin) this.gMin = gap;
        } else if (this.gId === p.id && gap > GRAZE + 10) this.graze(p);
      }
      for (const k of g.rocks) {
        const lim = k.r + RC + 50 + (k.w ? len(k.ax, k.ay) : 0);
        if (Math.abs(k.x - x) > lim || Math.abs(k.y - y) > lim || this.broken.has(k.id)) continue;
        rockPos(k, t, Q);
        const gap = len(Q.x - x, Q.y - y) - k.r * 0.94 - RC;
        if (gap < -1.6) { this.hit('rock', k, t); if (this.dead) return; }
        else if (gap < 18 && this.rockId !== k.id && this.safe === 0 && this.nova === 0) {
          this.rockId = k.id; this.bump(); this.charge(0.012);
          this.emit('whiff', { pts: this.gain(10), ox: Q.x, oy: Q.y });
        }
      }
      for (const b of g.beams) {
        if (Math.abs((b.ax + b.bx) / 2 - x) > 90 || this.broken.has(b.id)) continue;
        if (len(b.bx - x, b.by - y) < 13 + RC || len(b.ax - x, b.ay - y) < 13 + RC) { this.hit('beam', b, t); if (this.dead) return; }
        beamState(b, t, B);
        if (B.on && segDist(x, y, b.ax, b.ay, b.bx, b.by) < 6 + RC * 0.8) { this.hit('beam', b, t); if (this.dead) return; }
      }
      const reach = this.nova > 0 ? 130 : 42;
      for (const s of g.dust) {
        const dx = s.x - x, dy = s.y - y;
        if (dx * dx + dy * dy < reach * reach && !this.taken.has(s.id)) {
          this.taken.add(s.id); this.stats.dust++; this.charge(1 / 42);
          this.emit('dust', { s, pts: this.gain(5) });
        }
      }
      for (const s of g.guests) {
        const dx = s.x - x, dy = s.y - y;
        if (dx * dx + dy * dy < 38 * 38 && !this.taken.has(s.id)) {
          this.taken.add(s.id); this.stats.guests++; this.bump(); this.charge(0.25);
          this.emit('guest', { s, pts: this.gain(300) });
        }
      }
    }
    if (inside && this.safe < 8) this.safe = 8; // 無敵結束時若還在星球裡，等離開才解除
  }

  graze(p) {
    const q = clamp(1 - Math.max(0, this.gMin) / GRAZE, 0, 1);
    this.gId = 0;
    if (p.id === this.gLast && this.tick - this.gLastAt < 480) return;
    this.gLast = p.id; this.gLastAt = this.tick; this.stats.grazes++;
    this.bump(); this.charge(0.025 + 0.035 * q);
    this.emit('graze', { q, p, pts: this.gain(30 + 90 * q) });
  }

  hit(cause, o, t) {
    if (this.nova > 0) return this.smash(cause, o, t);
    if (this.safe > 0 && (cause === 'planet' || cause === 'rock' || cause === 'beam' || cause === 'hole')) return;
    if (this.zen) return this.bounce(cause, o, t);
    if (this.meter >= 1) {
      this.meter = 0; this.nova = NOVA_TICKS; this.stats.novas++;
      if (this.tp) { this.lastId = this.tp.id; this.lastAt = this.tick; this.tp = null; }
      this.want = false;
      this.voidX = Math.min(this.voidX, this.x - 1100);
      this.emit('nova', { cause });
      return this.smash(cause, o, t);
    }
    this.dead = { cause, tick: this.tick, id: o ? o.id : 0 };
    this.emit('die', { cause, o, tethered: !!this.tp });
  }

  smash(cause, o, t) {
    if (cause === 'lost') {
      this.y = clamp(this.y, -OUT + 4, OUT - 4);
      const s = this.y > 0 ? -1 : 1;
      this.vy = s * Math.max(Math.abs(this.vy), 0.45 * this.sp);
      this.vx = Math.sqrt(Math.max(0.2 * this.sp * this.sp, this.sp * this.sp - this.vy * this.vy));
      if (this.tp) { this.lastId = this.tp.id; this.lastAt = this.tick; this.tp = null; this.want = false; }
      return;
    }
    if (cause === 'void') { this.voidX = this.x - 900; this.vx = this.sp; this.vy = 0; return; }
    if (this.broken.has(o.id)) return;
    this.broken.add(o.id); this.fuse.delete(o.id);
    if (this.tp === o) { this.tp = null; this.want = false; }
    let ox = 0, oy = 0;
    if (cause === 'rock') { rockPos(o, t, Q); ox = Q.x; oy = Q.y; }
    else if (cause === 'beam') { ox = o.bx; oy = o.by; } else { bodyPos(o, t, P); ox = P.x; oy = P.y; }
    this.bump();
    this.emit('smash', { cause, o, ox, oy, pts: this.gain(cause === 'rock' ? 40 : 150) });
  }

  /** 漫遊模式：碰到東西只會彈開 */
  bounce(cause, o, t) {
    let nx = 0, ny = this.y > 0 ? -1 : 1;
    if (o) {
      if (cause === 'rock') { rockPos(o, t, Q); nx = this.x - Q.x; ny = this.y - Q.y; }
      else if (cause === 'beam') { nx = this.x - (o.ax + o.bx) / 2; ny = 0; } else { bodyPos(o, t, P); nx = this.x - P.x; ny = this.y - P.y; }
      const l = len(nx, ny) || 1; nx /= l; ny /= l;
    } else this.y = clamp(this.y, -OUT + 2, OUT - 2);
    if (this.tp) { this.lastId = this.tp.id; this.lastAt = this.tick; this.tp = null; this.want = false; }
    const dot = this.vx * nx + this.vy * ny;
    if (dot < 0) { this.vx -= 2 * dot * nx; this.vy -= 2 * dot * ny; }
    if (this.vx < 0.25 * this.sp) this.vx = 0.25 * this.sp + Math.abs(this.vx) * 0.5;
    this.safe = 45; this.chain = 0; this.mult = 1; this.chainT = 0;
    this.emit('bounce', { cause, nx, ny });
  }

  /** 裂星爆開：弦斷掉，把彗星往外推 */
  burst(id, t) {
    if (this.broken.has(id)) return;
    this.broken.add(id);
    let p = null;
    for (let i = Math.max(0, this.si - 4); i < this.world.segs.length && !p && i < this.si + 5; i++) p = this.world.segs[i].planets.find((v) => v.id === id) || null;
    if (!p) return;
    bodyPos(p, t, P);
    if (this.tp === p) {
      const dx = this.x - P.x, dy = this.y - P.y, r = len(dx, dy) || 1, kick = 0.5 * this.sp;
      this.vx += (dx / r) * kick; this.vy += (dy / r) * kick;
      this.sp = len(this.vx, this.vy);
      this.tp = null; this.want = false; this.lastId = id; this.lastAt = this.tick;
    }
    this.emit('burst', { p, ox: P.x, oy: P.y });
  }

  prune() {
    const min = this.world.segs[Math.max(0, this.si - 6)];
    const floor = min.a.id - 3;
    for (const id of this.taken) if (id < floor) this.taken.delete(id);
    for (const id of this.broken) if (id < floor) this.broken.delete(id);
  }
}
