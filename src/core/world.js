// 星圖生成。
// 座標：x = 前進方向，y = 橫向（|y| <= H 為航道）。直向、橫向螢幕共用同一張星圖，只差繪製時旋轉 90 度。
// 生成順序固定、只吃自己的亂數流，所以同一個種子永遠長出同一張圖。

import { Rng } from './rng.js';
import { TAU, clamp, dcos, dsin, datan2, len, segDist } from './dmath.js';

export const CELL = 4200;   // 一宿的長度
export const H = 340;       // 航道半寬
export const LAP = 29;      // 二十八宿 + 紫微垣 = 巡天一周
export const PLANET = 0, CRACK = 1, HOLE = 2;
export const HOLE_REACH = 290;
export const WARMUP = 1500; // 從後段星域起飛時，開頭這段沒有黑洞、火弦與小行星

// 每宿的節奏：[小行星, 雙星, 黑洞, 裂星, 火弦, 間距倍率, 額外星球]
const PACE = [
  // 東方青龍：學會擺盪，然後穿過龍鱗般的小行星
  [0, 0, 0, 0, 0, 0.94, 0.12], [0.1, 0, 0, 0, 0, 0.96, 0.22], [0.45, 0, 0, 0, 0, 1, 0.28], [0.6, 0.12, 0, 0, 0, 1, 0.28],
  [0.3, 0.5, 0, 0, 0, 1.02, 0.22], [0.95, 0.1, 0, 0, 0, 1, 0.18], [0.6, 0.32, 0, 0, 0, 1.04, 0.32],
  // 北方玄武：黑洞
  [0.1, 0, 0.5, 0, 0, 1.06, 0.18], [0.25, 0.1, 0.5, 0, 0, 1.04, 0.28], [0.3, 0.3, 0.45, 0, 0, 1.04, 0.28], [0, 0, 0.9, 0, 0, 1.18, 0],
  [0.6, 0.1, 0.68, 0, 0, 1.06, 0.18], [0.3, 0.4, 0.5, 0, 0, 1.06, 0.28], [1.1, 0, 0.3, 0, 0, 1.02, 0.1],
  // 西方白虎：會碎裂的星
  [0.15, 0, 0, 0.45, 0, 1.02, 0.25], [0.35, 0.1, 0, 0.5, 0, 1.02, 0.3], [0.45, 0.2, 0.1, 0.5, 0, 1.04, 0.3], [0.1, 0, 0, 0.6, 0, 0.9, 0.8],
  [0.8, 0.1, 0, 0.5, 0, 1.04, 0.25], [0.3, 0.3, 0.25, 0.65, 0, 1.06, 0.2], [0.5, 0.5, 0, 0.75, 0, 1.06, 0.3],
  // 南方朱雀：火弦
  [0.15, 0, 0, 0.1, 0.55, 1.06, 0.22], [0.3, 0.1, 0.25, 0.1, 0.6, 1.06, 0.22], [0.6, 0.1, 0, 0.2, 0.6, 1.06, 0.3], [0.2, 0.4, 0.1, 0.25, 0.7, 1.08, 0.2],
  [0.7, 0.15, 0.1, 0.25, 0.7, 1.08, 0.3], [0.4, 0.6, 0.15, 0.3, 0.75, 1.08, 0.25], [0.8, 0.3, 0.25, 0.4, 0.8, 1.08, 0.2],
  // 中央紫微垣：沒有障礙，只有滿天星屑
  [0, 0, 0, 0, 0, 0.92, 0.1],
];

export function difficulty(x) {
  const cell = Math.max(0, x / CELL);
  const lap = Math.floor(cell / LAP);
  const m = Math.floor(cell - lap * LAP);
  const n = clamp((cell - lap * LAP) / 28, 0, 1);
  const t = lap === 0 ? n : Math.min(1.3, 0.72 + 0.28 * n + 0.12 * lap);
  const more = 1 + 0.22 * lap;
  const p = PACE[m];
  return {
    cell: Math.floor(cell), lap, m, t,
    cruise: 375 + 330 * t,
    reel: 0.07 + 0.09 * t,
    chase: m === 28 ? 0.3 : 0.4 + 0.27 * t,
    size: 1 - 0.26 * t,
    fuse: 1.7 - 0.45 * t,
    rock: p[0] * more, twin: Math.min(0.7, p[1] * more), hole: Math.min(0.9, p[2] * more),
    crack: Math.min(0.8, p[3] * more), fire: Math.min(0.9, p[4] * more), gap: p[5] * (1 + 0.15 * t), extra: p[6],
  };
}

/** 0 青龍 1 玄武 2 白虎 3 朱雀 4 紫微垣 */
export const sectorOf = (cell) => { const m = cell % LAP; return m === 28 ? 4 : Math.floor(m / 7); };

export function bodyPos(b, t, out) {
  const o = b.orb;
  if (o) {
    const a = o.ph + o.w * t;
    const c = dcos(a), s = dsin(a);
    out.x = b.x + o.R * c; out.y = b.y + o.R * s;
    out.vx = -o.R * o.w * s; out.vy = o.R * o.w * c;
  } else { out.x = b.x; out.y = b.y; out.vx = 0; out.vy = 0; }
  return out;
}

export function rockPos(k, t, out) {
  if (k.w) { const s = dsin(k.w * t + k.ph); out.x = k.x + k.ax * s; out.y = k.y + k.ay * s; }
  else { out.x = k.x; out.y = k.y; }
  return out;
}

/** 火弦狀態：回傳 on（致命）與 warn（0~1 點燃前的預兆） */
export function beamState(b, t, out) {
  const c = t / b.period + b.ph;
  const f = (c - Math.floor(c)) * b.period;
  out.on = f < b.on;
  out.k = out.on ? f / b.on : 0;
  const left = b.period - f;
  out.warn = !out.on && left < 0.6 ? 1 - left / 0.6 : 0;
  return out;
}

/** 兩個有向圓之間的切線（s = +1 逆時針、-1 順時針） */
function tangent(c1, r1, s1, c2, r2, s2) {
  const dx = c2.x - c1.x, dy = c2.y - c1.y, d2 = dx * dx + dy * dy;
  const q = r1 * s1 - r2 * s2, l2 = d2 - q * q;
  if (l2 <= 1) return null;
  const l = Math.sqrt(l2);
  const ux = (l * dx - q * dy) / d2, uy = (l * dy + q * dx) / d2;
  return {
    x1: c1.x + r1 * s1 * uy, y1: c1.y - r1 * s1 * ux,
    x2: c2.x + r2 * s2 * uy, y2: c2.y - r2 * s2 * ux, ux, uy, l,
  };
}

const wrap = (a) => a - TAU * Math.floor(a / TAU);

export class World {
  constructor(seed, startCell = 0) {
    this.seed = seed;
    this.startCell = startCell;
    this.x0 = startCell * CELL;
    this.rng = new Rng(`gs1|${seed}|${startCell}`);
    this.vis = new Rng(`gs1v|${seed}|${startCell}`); // 外觀用獨立亂數，改美術不會動到關卡
    this.ids = 1;
    this.segs = [];
    // 開場：第一顆星在航線旁邊，按住就能繞
    const r = this.rng.range(66, 76), rho = r + 74, side = this.rng.sign();
    const d = difficulty(this.x0);
    const a = this.#planet(this.x0 + 560, side * rho * 0.96, r * (startCell ? d.size : 1), PLANET, 0);
    a.rho = rho; a.s = side > 0 ? 1 : -1;
    a.inA = datan2(-side, 0);
    this.tail = a;
    this.flip = -side;
    const seg = this.#segment(a);
    for (let i = 0; i < 6; i++) this.#dust(seg, this.x0 + 190 + i * 46, 0);
  }

  ensure(x) { while (this.tail.x < x) this.#grow(); }

  /** 含有 x 的區段索引 */
  indexAt(x, from = 0) {
    let i = clamp(from, 0, this.segs.length - 1);
    while (i > 0 && this.segs[i].a.x > x) i--;
    while (i < this.segs.length - 1 && this.segs[i + 1].a.x <= x) i++;
    return i;
  }

  #segment(a) {
    const seg = { i: this.segs.length, a, planets: [], rocks: [], dust: [], beams: [], guests: [] };
    if (a.twin) seg.planets.push(...a.twin); else seg.planets.push(a);
    for (const p of seg.planets) p.seg = seg.i;
    this.segs.push(seg);
    return seg;
  }

  #planet(x, y, r, kind, cell) {
    const v = this.vis;
    return {
      id: this.ids++, seg: 0, kind, x, y, r, orb: null, twin: null, cell,
      look: v.next(), tint: v.next(), tilt: v.range(-0.7, 0.7), spin: v.range(0.05, 0.16) * v.sign(), phase: v.range(0, TAU),
      ring: v.chance(0.2) && r > 48 && kind === PLANET ? v.range(1.55, 1.95) : 0, ringTilt: v.range(0.18, 0.5), ringRoll: v.range(-0.9, 0.9),
    };
  }

  #dust(seg, x, y) { seg.dust.push({ id: this.ids++, seg: seg.i, x, y }); }

  #grow() {
    const g = this.rng, a = this.tail, seg = this.segs[this.segs.length - 1];
    const d = difficulty(a.x), dn = difficulty(a.x + 380);
    const cell = dn.cell;

    // 1. 下一顆主星
    const twin = g.chance(dn.twin) && !a.twin;
    let r = g.range(52, 84) * dn.size;
    const reach = twin ? 40 * dn.size + 56 : 0; // 雙星互繞的半徑
    if (twin) r = 40 * dn.size;
    const body = twin ? reach + r : r;
    const side = g.chance(0.8) ? -this.flip : this.flip;
    // 2. 位置與理想航線一起挑：讓「在 a 星轉的角度」漂亮、星距剛好
    const rho = body + g.range(50, 78), c = { x: 0, y: 0 };
    let best = null, bestCost = 1e9;
    for (let k = 0; k < 10; k++) {
      c.x = a.x + g.range(310, 400) * dn.gap + (twin ? 40 : 0);
      const sd = k % 4 === 3 ? -side : side;
      c.y = sd * g.range(twin ? 10 : 45, Math.max(60, H - body - 48));
      const gap = len(c.x - a.x, c.y - a.y) - body - (a.body || a.r);
      const far = gap < 170 ? (170 - gap) / 30 : gap > 420 ? (gap - 420) / 40 : 0;
      for (const s of [1, -1]) {
        const t = tangent(a, a.rho, a.s, c, rho, s);
        if (!t) continue;
        const turn = wrap(a.s * (datan2(t.y1 - a.y, t.x1 - a.x) - a.inA));
        let cost = Math.abs(turn - 1.9) * 0.8 + g.range(0, 1.3) + far + (sd === side ? 0 : 0.5);
        if (turn > 4 || turn < 0.15) cost += 6;
        if (cost < bestCost && this.#blocked(seg, a, t)) cost += 9;
        if (cost < bestCost) { bestCost = cost; best = { t, s, turn, x: c.x, y: c.y }; }
      }
    }
    const { x, y } = best;
    this.flip = y < 0 ? -1 : 1;
    const kind = !twin && g.chance(dn.crack) && a.kind !== CRACK ? CRACK : PLANET;
    const b = this.#planet(x, y, r, kind, cell);
    b.body = body;
    b.rho = rho;
    if (twin) {
      const w = g.sign() * g.range(0.75, 1.05), ph = g.range(0, TAU);
      b.twin = [0, 1].map((k) => {
        const p = this.#planet(x, y, r * (k ? 0.86 : 1), PLANET, cell);
        p.ring = 0; p.orb = { R: reach, w, ph: ph + k * (TAU / 2) };
        return p;
      });
    }

    b.s = best.s;
    b.inA = datan2(best.t.y2 - b.y, best.t.x2 - b.x);
    const path = best.t;
    seg.path = path; seg.turn = best.turn; seg.b = b;
    this.#clear(seg, path);
    this.#fill(seg, a, b, path, d);
    this.tail = b;
    this.#segment(b);
  }

  /** 前一顆主星是否擋住這條航線 */
  #blocked(seg, a, t) {
    for (let k = Math.max(0, seg.i - 2); k < seg.i; k++) {
      const p = this.segs[k].a;
      if (segDist(p.x, p.y, t.x1, t.y1, t.x2, t.y2) < (p.body || p.r) + 34) return true;
    }
    return false;
  }

  /** 把先前區段裡擋到新航線的額外星球與小行星移走（都還在畫面外很遠） */
  #clear(seg, t) {
    const near = (x, y) => segDist(x, y, t.x1, t.y1, t.x2, t.y2);
    for (let k = Math.max(0, seg.i - 2); k < seg.i; k++) {
      const s = this.segs[k];
      s.planets = s.planets.filter((p) => p === s.a || p.orb || near(p.x, p.y) > p.r + (p.kind === HOLE ? 120 : 42));
      s.rocks = s.rocks.filter((p) => near(p.x, p.y) > p.r + len(p.ax, p.ay) + 30);
    }
  }

  #fill(seg, a, b, path, d) {
    const g = this.rng, calm = d.m === 28, warm = this.startCell > 0 && a.x < this.x0 + WARMUP;
    const solids = [];
    for (let k = Math.max(0, seg.i - 1); k <= seg.i; k++) for (const p of this.segs[k].planets) if (!p.orb) solids.push(p);
    if (a.twin) solids.push({ x: a.x, y: a.y, r: a.body });
    solids.push({ x: b.x, y: b.y, r: b.body });
    const holes = [];
    for (let k = Math.max(0, seg.i - 1); k <= seg.i; k++) for (const p of this.segs[k].planets) if (p.kind === HOLE) holes.push(p);
    const offPath = (x, y) => segDist(x, y, path.x1, path.y1, path.x2, path.y2);
    const free = (x, y, need) => solids.every((p) => len(p.x - x, p.y - y) > p.r + need);
    const nx = -path.uy, ny = path.ux;

    // 星屑：排在理想航線上，等於是看得見的提示
    if (g.chance(calm ? 1 : 0.86)) {
      const step = 46, n = Math.min(calm ? 8 : 6, Math.floor((path.l - 50) / step));
      const off = (path.l - (n - 1) * step) / 2;
      for (let i = 0; i < n; i++) this.#dust(seg, path.x1 + path.ux * (off + i * step), path.y1 + path.uy * (off + i * step));
    }
    if (seg.turn > 1.3 && !a.twin && g.chance(calm ? 0.9 : 0.4)) {
      const n = Math.min(5, Math.floor((seg.turn - 0.6) * a.rho / 46)), st = 46 / a.rho;
      for (let i = 0; i < n; i++) {
        const q = a.inA + a.s * (seg.turn / 2 + (i - (n - 1) / 2) * st);
        this.#dust(seg, a.x + dcos(q) * a.rho, a.y + dsin(q) * a.rho);
      }
    }

    // 黑洞：放在航線側面，把直線拉彎
    if (!warm && g.chance(d.hole)) {
      for (let k = 0; k < 8; k++) {
        const f = g.range(0.3, 0.7), side = g.sign(), o = g.range(165, 225) - 22 * d.t;
        const x = path.x1 + path.ux * path.l * f + nx * side * o, y = path.y1 + path.uy * path.l * f + ny * side * o;
        if (Math.abs(y) > H + 10 || !free(x, y, 128)) continue;
        const p = this.#planet(x, y, g.range(23, 29), HOLE, d.cell);
        p.ring = 0; p.seg = seg.i; seg.planets.push(p); solids.push({ x, y, r: 90 }); holes.push(p);
        break;
      }
    }

    // 額外星球：備用的錨點，也是多出來的障礙
    if (g.chance(d.extra)) {
      for (let k = 0; k < 8; k++) {
        const r = g.range(34, 50) * d.size, x = g.range(a.x - 20, b.x - 40), y = g.range(-1, 1) * (H - r - 8);
        if (offPath(x, y) < r + 66 || !free(x, y, r + 96)) continue;
        const p = this.#planet(x, y, r, g.chance(d.crack) ? CRACK : PLANET, d.cell);
        p.seg = seg.i; seg.planets.push(p); solids.push(p);
        break;
      }
    }

    // 火弦：兩座火塔之間週期點燃的弦
    if (!warm && g.chance(d.fire)) {
      const f = g.range(0.4, 0.6), mx = path.x1 + path.ux * path.l * f, my = path.y1 + path.uy * path.l * f;
      const cross = g.chance(0.25 + 0.45 * d.t), up = g.sign();
      const y1 = up * (H + 6), y2 = cross ? clamp(my - up * g.range(70, 150), -H, H) : my + up * g.range(48, 62);
      const sx = g.range(-46, 46);
      const ok = Math.abs(y1 - y2) > 110 && solids.every((p) => segDist(p.x, p.y, mx - sx, y1, mx + sx, y2) > p.r + 24);
      if (ok) {
        const on = g.range(1.05, 1.4), off = g.range(1.35, 1.8) - 0.25 * d.t;
        seg.beams.push({ id: this.ids++, seg: seg.i, ax: mx - sx, ay: y1, bx: mx + sx, by: y2, on, period: on + off, ph: g.next() });
      }
    }

    // 小行星
    const clear = 46 - 14 * d.t;
    const addRock = (x, y, r, ax, ay, w, ph) => {
      const amp = len(ax, ay);
      if (offPath(x, y) < r + amp + clear || !free(x, y, r + amp + 30)) return false;
      if (seg.beams.some((q) => segDist(x, y, q.ax, q.ay, q.bx, q.by) < r + amp + 16)) return false;
      if (holes.some((p) => len(p.x - x, p.y - y) < 110 + r)) return false;
      seg.rocks.push({ id: this.ids++, seg: seg.i, x, y, r, ax, ay, w, ph, look: this.vis.next(), spin: this.vis.range(-1.6, 1.6), phase: this.vis.range(0, TAU) });
      return true;
    };
    if (warm) { /* 暖身段不放小行星 */ } else if (d.m === 13 && g.chance(0.55)) { // 壁宿：一整排石牆，只留航線附近的缺口
      const mx = path.x1 + path.ux * path.l * 0.5;
      for (let y = -H + 14; y < H; y += 52) addRock(mx + g.range(-12, 12), y, g.range(16, 23), 0, 0, 0, 0);
    } else if (d.m === 5 && g.chance(0.5)) { // 尾宿：擺動的龍尾
      const side = g.sign(), x = g.range(a.x + 90, b.x - 60), ph = g.range(0, TAU);
      for (let i = 0; i < 6; i++) addRock(x + i * 34, side * (H - 6 - i * 27), 24 - i * 2.4, 6, 26, 1.1, ph - i * 0.55);
    } else {
      const n = Math.floor(d.rock * g.range(1.8, 4.4) + g.next() * 0.8 * (d.rock > 0 ? 1 : 0));
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 6; k++) {
          const amp = g.chance(0.35 + 0.3 * d.t) ? g.range(12, 46) : 0, q = g.range(0, TAU);
          if (addRock(g.range(a.x - 60, b.x + 40), g.range(-H + 8, H - 8), g.range(11, 23), amp * dcos(q), amp * dsin(q), amp ? g.range(0.6, 1.3) : 0, g.range(0, TAU))) break;
        }
      }
    }

    // 客星：少見的高分目標，貼著星面或靠近航道邊緣
    if (d.cell % LAP > 0 && g.chance(calm ? 0.35 : 0.13)) {
      for (let k = 0; k < 8; k++) {
        const near = g.chance(0.6) && !a.twin, q = g.range(0, TAU);
        const x = near ? a.x + dcos(q) * (a.r + 25) : g.range(a.x + 40, b.x - 40);
        const y = near ? a.y + dsin(q) * (a.r + 25) : g.sign() * (H - g.range(18, 60));
        if (Math.abs(y) > H - 12 || solids.some((p) => len(p.x - x, p.y - y) < p.r + 20)) continue;
        if (seg.rocks.some((p) => len(p.x - x, p.y - y) < p.r + 60) || holes.some((p) => len(p.x - x, p.y - y) < 120)) continue;
        seg.guests.push({ id: this.ids++, seg: seg.i, x, y });
        break;
      }
    }
  }
}
