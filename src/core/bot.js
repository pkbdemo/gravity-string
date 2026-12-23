// 自動駕駛。用途：(1) 檢查每張星圖都過得去 (2) 模擬不同程度的玩家來調難度 (3) 錄製標題畫面的示範飛行。
// 做法是短期前瞻：枚舉「多久後按下、按住多久」，用複製出來的模擬跑到底，挑結果最好的一組。

import { len } from './dmath.js';
import { H } from './world.js';
import { Rng } from './rng.js';

const COAST = 66;

function value(s, x0, score0, cost = 0, best = -1e9) {
  if (s.dead) return -1e6 + s.tick;
  let v = (s.x - x0) - cost + Math.min(90, 0.05 * (s.score - score0)) + Math.min(0, s.x - s.voidX - 500);
  const a = Math.abs(s.y), out = a + Math.max(0, (s.y > 0 ? s.vy : -s.vy)) * 0.35;
  if (out > H - 20) v -= (out - H + 20) * 3;
  if (!s.target) v -= 340;
  if (s.vx < 0) v += s.vx * 0.5;
  if (v <= best) return v; // 後面只會扣分，已經輸了就不必再算
  // 落點之後還要勾得到東西、而且活得下去
  const c = s.clone();
  for (let i = 0; i < 44 && !c.dead; i++) c.step(!!s.target);
  if (c.dead) v -= 900;
  return v;
}

export class Bot {
  /** skill: 反應誤差的標準差（秒）；0 = 完美 */
  constructor({ jitter = 0, lapse = 0, seed = 'bot', fine = false } = {}) {
    this.jitter = jitter; this.lapse = lapse; this.rng = new Rng(`bot|${seed}`);
    this.pressStep = fine ? 5 : 9; this.holdStep = fine ? 5 : 9;
    this.until = 0; this.hold = false; this.next = 0;
  }

  noise() { // Box–Muller 的近似：12 個均勻亂數相加
    let s = -6; for (let i = 0; i < 12; i++) s += this.rng.next();
    return s * this.jitter * 120;
  }

  act(sim) {
    if (sim.tick >= this.until) this.#plan(sim);
    if (sim.tick >= this.next) { this.hold = this.nextHold; }
    return this.hold;
  }

  #plan(sim) {
    const x0 = sim.x, s0 = sim.score;
    let best = -1e9, at = 0, forced = false;
    if (this.hold && sim.tp) { // 勾住中：決定何時放
      const c = sim.clone();
      for (let h = 1; h <= 250 && !c.dead; h++) {
        if (h % this.holdStep === 1) {
          const e = c.clone(); for (let i = 0; i < COAST && !e.dead; i++) e.step(false);
          const v = value(e, x0, s0, h * 1.5, best);
          if (v > best) { best = v; at = h - 1; }
        }
        c.step(true);
        if (!c.tp && !c.dead) { if (h > 4) { const v = value(c, x0, s0, h * 1.5 + 60, best); if (v > best) { best = v; at = h; } } break; }
      }
      this.nextHold = false;
    } else { // 自由飛行：決定何時勾
      const c = sim.clone();
      for (let d = 0; d <= 78 && !c.dead; d++) {
        if (d % this.pressStep === 0) {
          const e = c.clone();
          for (let h = 1; h <= 200 && !e.dead; h++) {
            e.step(true);
            if (!e.tp && h > 2) { if (!e.target) break; if (h > 30) break; }
            if (h % 18 === 0) {
              const f = e.clone(); for (let i = 0; i < COAST && !f.dead; i++) f.step(false);
              const v = value(f, x0, s0, (d + h) * 1.5, best);
              if (v > best) { best = v; at = d; }
            }
          }
        }
        c.step(false);
      }
      this.nextHold = true;
      if (best < -5e5) forced = true;
    }
    if (forced) at = 0;
    if (this.lapse && this.rng.chance(this.lapse)) at += this.rng.int(12, 34);
    this.next = sim.tick + Math.max(0, Math.round(at + this.noise()));
    this.until = this.next + 1;
    if (this.hold === this.nextHold) this.until = sim.tick + 1;
  }
}

/** 讓機器人玩一局，回傳摘要與按放紀錄 */
export function play(sim, bot, maxTicks = 120 * 60) {
  const toggles = []; let h = false, d = 0;
  while (!sim.dead && sim.tick < maxTicks) {
    const n = bot.act(sim);
    if (n !== h) { toggles.push(sim.tick - d); d = sim.tick; h = n; }
    sim.step(n);
  }
  return { ticks: sim.tick, x: sim.maxX, cell: sim.cell, score: Math.floor(sim.score), cause: sim.dead ? sim.dead.cause : null, toggles, stats: sim.stats, topMult: sim.topMult, speed: len(sim.vx, sim.vy) };
}
