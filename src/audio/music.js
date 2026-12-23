// 會跟著玩家變化的配樂。連擊倍率越高，樂器一層一層加進來。

import { SCORES, VOICING, degree } from './scores.js';

const AHEAD = 0.16;
// 依離線量測結果調整的鼓組比例
const KIT = { shakeD: 2.3, shakeU: 2.3, shakeD2: 2.3, shakeU2: 2.3, wood: 1.7, tek: 1.5, ka: 1.5, metal: 1.3, fing: 1.8, dum: 0.8, boom: 0.72, boomMid: 0.68, drumL: 0.78 };

export class Music {
  constructor(engine) { this.e = engine; this.on = false; this.sector = 0; this.next = 0; this.step = 0; this.bar = 0; this.level = 0; this.want = 0; this.nova = false; this.swap = null; this.rnd = 1; this.beatAt = 0; this.beatLen = 0.6; this.ahead = AHEAD; }

  get score() { return SCORES[this.sector]; }
  r() { this.rnd = (this.rnd * 16807) % 2147483647; return this.rnd / 2147483647; }

  start(sector, level = 1) { const e = this.e; if (!e.live) return; this.sector = sector; this.swap = null; this.on = true; this.step = 0; this.bar = 0; this.level = this.want = level; this.next = e.now + 0.08; this.#tempo(); }
  stop() { this.on = false; }
  #tempo() { this.six = 60 / this.score.bpm / 4; this.beatLen = this.six * 4; this.e.setDelay(this.six * 3); }
  /** 換星域：等到小節線才換 */
  to(sector) { if (sector !== this.sector || this.swap !== null) this.swap = sector; }

  /** 0~1：目前拍點的餘韻，給畫面跳動用 */
  pulse() { if (!this.on || !this.e.live) return 0; const t = this.e.now - this.beatAt; return t < 0 ? 0 : Math.exp(-t * 7); }

  /** 目前和弦裡最接近某音高的音 */
  chordNear(m) { const v = VOICING[this.score.roots[this.bar % 8] % 12]; let best = v[0], d = 99; for (const n of v) for (let o = -24; o <= 36; o += 12) if (Math.abs(n + o - m) < d) { d = Math.abs(n + o - m); best = n + o; } return best; }

  /** 每幀呼叫即可，會提前排好接下來 0.16 秒的音 */
  tick() {
    const e = this.e; if (!this.on || !e.live) return;
    if (this.next < e.now - 0.3) this.next = e.now + 0.05; // 分頁休眠回來時跳過錯過的拍子
    while (this.next < e.now + this.ahead) {
      this.#play(this.next); this.next += this.six; this.step++;
      if (this.step === 16) { this.step = 0; this.bar++; if (this.swap !== null) { this.sector = this.swap; this.swap = null; this.bar = 0; this.#tempo(); } }
    }
  }

  #play(t0) {
    const e = this.e, s = this.score, st = this.step, bar = this.bar % 8, odd = st & 1, t = t0 + (odd ? s.swing * this.six : 0), bus = e.music;
    if (st % 4 === 0) { this.level += Math.sign(this.want - this.level) * Math.min(2, Math.abs(this.want - this.level)); this.beatAt = t; }
    const I = Math.min(9, this.level + (this.nova ? 2 : 0)), root = s.roots[bar], voice = VOICING[root % 12], hum = () => 0.88 + 0.24 * this.r();

    if (st === 0) { // 長音鋪底
      const L = this.six * 16, soft = 0.78 + 0.03 * I;
      e.note('cello', root < 40 ? root + 12 : root, { t, gain: 0.21 * soft, a: 0.5, d: L * 0.98, r: 0.9, rev: 0.3, bus, lp: 900 + 260 * I });
      e.note('viola', voice[1] < 52 ? voice[1] + 12 : voice[1], { t, gain: 0.21 * soft, a: 0.6, d: L, r: 1.0, pan: -0.7, rev: 0.5, bus, lp: 2200 + 700 * I }); e.note('viola', voice[2], { t, gain: 0.20 * soft, a: 0.6, d: L, r: 1.0, pan: 0.7, rev: 0.5, bus, lp: 2200 + 700 * I });
      if (I >= 4) e.note('violin', voice[3], { t, gain: 0.11 * soft * Math.min(1, (I - 3) / 3), a: 0.7, d: L, r: 1, pan: 0.15, rev: 0.5, bus });
      if (this.sector === 1 || this.sector === 4) { if (bar % 2 === 0) e.note('glass', degree(s.home + 12, bar % 4 ? 3 : 1), { t, gain: 0.10, a: 1.2, d: L * 1.6, r: 1.6, pan: bar % 4 ? 0.5 : -0.5, rev: 0.6, bus }); }
      if (bar === 0 && I >= 5) e.hit('crash', { t, gain: 0.16 + 0.02 * I, rev: 0.3, bus, d: 3, r: 1 });
      if (bar === 0 && this.sector === 4) e.hit('gongSoft', { t, gain: 0.22, bus, rev: 0.3 });
      if (bar === 7 && I >= 3) e.hit('swell', { t: t + this.six * 16 - 2.05, gain: 0.10 + 0.014 * I, bus, d: 2.05, r: 0.2 });
      if (bar === 3 && this.r() < 0.6) e.hit(this.r() < 0.5 ? 'windUp' : 'windDown', { t: t + this.six * 4, gain: 0.10, pan: this.r() - 0.5, rev: 0.4, bus });
    }

    const tones = [voice[0], ...voice.slice(1), ...voice.slice(1).map((n) => n + 12)], [ins, pat, ag] = s.arp;
    if (pat[st] !== null && (I >= 1 || st % 4 === 0)) e.note(ins, tones[pat[st]] + (ins === 'zheng' && tones[pat[st]] < 50 ? 12 : 0), { t, gain: ag * 1.55 * hum() * (st % 4 ? 0.8 : 1.05), pan: ((pat[st] % 5) - 2) * 0.3, rev: 0.26, dly: st % 4 ? 0.14 : 0.07, bus, lp: 5200 + 2200 * I });
    if (s.fill[st] !== null && I >= 5) e.note(this.sector === 1 ? 'zheng' : 'kalimba', tones[Math.min(tones.length - 1, s.fill[st])] + (this.sector === 1 ? 0 : 12), { t, gain: 0.24 * hum(), pan: 0.55, rev: 0.25, dly: 0.16, bus });

    if (I >= 1) { // 低音
      const b = root < 33 ? root + 12 : root, g = 0.27 + 0.02 * I;
      if (st === 0) e.note('pizz', b, { t, gain: g, bus, rev: 0.06 }); else if ((st === 10 && I >= 2) || (st === 6 && I >= 4 && this.sector !== 4) || (st === 14 && I >= 6)) e.note('pizz', st === 10 ? degree(b, 2) - (degree(b, 2) - b > 8 ? 12 : 0) : b, { t, gain: g * 0.72, bus });
    }

    for (const [name, lv, p, g] of s.drums) if (I >= lv && p[st] !== '.') e.hit(name, { t, gain: (Number(p[st]) / 9) * g * (KIT[name] || 1) * hum() * Math.min(1, 0.7 + (I - lv) * 0.15), pan: name[0] === 's' ? 0.5 : name === 'tek' || name === 'ka' ? -0.4 : name === 'wood' ? 0.25 : 0, rev: 0.10, bus, rate: 0.985 + 0.03 * this.r() });
    if (this.nova && st % 4 === 2) e.hit('drumS', { t, gain: 0.35, bus, rev: 0.1 }); if (this.nova && st % 4 === 0) e.hit('boomMid', { t, gain: 0.42, bus });

    // 旋律：低強度時隔段休息，高強度時每段都唱
    const phrase = Math.floor(this.bar / 8), sing = I >= 4 || (I >= 1 && phrase % 2 === 0) || (I >= 2 && bar < 4);
    if (sing) for (const [at, deg, len] of s.melody[bar]) if (at === st) {
      const m = degree(s.tonic, deg), d = len * this.six * 0.94, g = s.leadG * (0.72 + 0.045 * I) * hum();
      if (len >= 6 && this.r() < 0.35) { e.note(s.lead, degree(m, 1), { t, gain: g * 0.6, a: 0.02, d: 0.075, r: 0.05, rev: 0.4, bus }); e.note(s.lead, m, { t: t + 0.085, gain: g, a: 0.03, d: d - 0.085, r: 0.22, rev: 0.42, dly: 0.10, bus, pan: -0.08 }); }
      else e.note(s.lead, m, { t, gain: g, a: 0.045, d, r: 0.2, rev: 0.42, dly: 0.10, bus, pan: -0.08 });
      if (I >= 6) e.note('violin', m, { t, gain: 0.10, a: 0.08, d, r: 0.25, rev: 0.4, bus, pan: 0.25 });
      if (I >= 7 && len >= 6) e.note('trem', m - 12, { t, gain: 0.10, a: 0.05, d, r: 0.2, rev: 0.25, bus, pan: 0.4 });
    }
    if (!sing && I <= 2 && st % 4 === 2 && this.r() < 0.22) e.note('glock', degree(s.home + 24, Math.floor(this.r() * 5)), { t, gain: 0.10, pan: this.r() * 1.4 - 0.7, rev: 0.5, dly: 0.2, bus });
  }
}
