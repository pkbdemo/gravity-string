// 音效：每一種互動都用取樣樂器回應，音高取自當下的和弦與調式。

import { SCORES, degree } from './scores.js';

export class Sfx {
  constructor(engine, music) { this.e = engine; this.m = music; this.dustN = 0; this.dustT = -9; this.linkNote = 63; this.mute = false; }

  /** 持續音：拉緊的弦、風、逼近的蝕 */
  #beds() {
    if (this.bed || !this.e.live) return; const c = this.e.ctx, mk = (type, f, q) => { const n = c.createBufferSource(); n.buffer = this.e.noise; n.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; n.connect(b); b.connect(g); g.connect(this.e.sfx); n.start(); return { b, g }; };
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'triangle'; o2.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; const h = c.createGain(); h.gain.value = 0.22; o.connect(f); o2.connect(h); h.connect(f); f.connect(g); g.connect(this.e.sfx); const rv = c.createGain(); rv.gain.value = 0.5; g.connect(rv); rv.connect(this.e.revIn); o.start(); o2.start();
    this.bed = { wind: mk('bandpass', 700, 0.7), rumble: mk('lowpass', 95, 0.8), hum: { o, o2, f, g } };
  }

  /** 每幀更新：s = { tied, charge 0~1, speed 速度比, near 0~1 蝕的接近程度, on } */
  frame(s) {
    if (!this.e.live) return; this.#beds(); const t = this.e.now, b = this.bed, on = s.on && !this.mute ? 1 : 0, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k);
    set(b.wind.g.gain, on * Math.max(0, s.speed - 0.95) * 0.16); set(b.wind.b.frequency, 420 + 900 * Math.max(0, s.speed - 0.8)); set(b.rumble.g.gain, on * s.near * s.near * 1.5, 0.12);
    const f = 440 * 2 ** ((this.linkNote - 24 - 69) / 12); set(b.hum.g.gain, on * (s.tied ? 0.02 + 0.085 * s.charge : 0), s.tied ? 0.09 : 0.035); set(b.hum.o.frequency, f, 0.02); set(b.hum.o2.frequency, f * 1.503, 0.02); set(b.hum.f.frequency, 240 + 1500 * s.charge, 0.05);
  }

  handle(ev, sim, pan = 0) {
    const e = this.e; if (!e.live || this.mute) return; const m = this.m, S = SCORES[m.sector], up = (n) => degree(S.home, n);
    switch (ev.type) {
      case 'link': { // 弦越短，音越高
        const k = Math.max(0, Math.min(1, (330 - ev.r) / 240)), n = m.chordNear(54 + k * 22); this.linkNote = n;
        e.note('zheng', n, { gain: 0.62, pan: pan * 0.6, rev: 0.3, dly: 0.08 }); e.note('zheng', n - 12, { gain: 0.3, pan: pan * 0.6, rev: 0.2 }); e.hit('wood3', { gain: 0.12, pan }); break;
      }
      case 'release': {
        const k = ev.sling * (0.5 + 0.5 * ev.tight); if (k < 0.12) { e.note('zheng', this.linkNote, { gain: 0.16, d: 0.08, r: 0.08, lp: 1400, pan }); break; }
        e.note('zheng', degree(this.linkNote, 2), { gain: 0.26 + 0.2 * k, rev: 0.3, dly: 0.1, pan }); e.note('zheng', degree(this.linkNote, 4), { t: e.now + 0.045, gain: 0.18 + 0.2 * k, rev: 0.3, dly: 0.12, pan });
        e.whoosh({ from: 380, to: 1500 + 2200 * k, d: 0.24 + 0.24 * k, gain: 0.05 + 0.17 * k, a: 0.25, pan }); break;
      }
      case 'dust': { const t = e.now; this.dustN = t - this.dustT < 0.75 ? Math.min(14, this.dustN + 1) : 0; this.dustT = t; const n = degree(S.home + 12, this.dustN); e.note('kalimba', n, { gain: 0.62, pan: pan + 0.1, rev: 0.25, dly: 0.12 }); if (this.dustN > 3) e.note('glock', n + 12, { gain: 0.22, pan: pan - 0.1, rev: 0.4 }); break; }
      case 'graze': { const q = ev.q; e.whoosh({ from: 2600, to: 700, d: 0.22, gain: 0.08 + 0.13 * q, a: 0.12, pan }); e.hit('fing', { gain: 0.14 + 0.26 * q, rate: 1 + 0.25 * q, pan, rev: 0.35 }); e.note('chime', m.chordNear(74 + 6 * q), { gain: 0.16 + 0.22 * q, pan, rev: 0.4 }); if (q > 0.6) e.thump({ from: 150, to: 60, d: 0.22, gain: 0.3 * q }); break; }
      case 'whiff': e.whoosh({ from: 1800, to: 900, d: 0.18, gain: 0.26, a: 0.15, pan }); e.hit('wood3', { gain: 0.3, rate: 1.4, pan }); break;
      case 'bonus': e.note('bell', m.chordNear(71), { gain: 0.34, rev: 0.4 }); e.note('chime', m.chordNear(78), { gain: 0.32, rev: 0.4 }); break;
      case 'guest': e.hit('tree', { gain: 0.34, rev: 0.4 }); for (let i = 0; i < 5; i++) e.note('glock', up(5 + i * 1), { t: e.now + i * 0.06, gain: 0.24, rev: 0.5, dly: 0.2, pan: -0.4 + i * 0.2 }); break;
      case 'mult': [0, 2, 4].forEach((d, i) => e.note('chime', degree(m.chordNear(62 + Math.min(8, ev.m) * 1.2), d), { t: e.now + i * 0.05, gain: 0.17, rev: 0.4, dly: 0.12, pan: (i - 1) * 0.5 })); e.hit('drumL', { gain: 0.35, rev: 0.2 }); break;
      case 'chainDrop': e.note('zheng', up(-3), { gain: 0.26, lp: 900, d: 0.4, rev: 0.2 }); break;
      case 'ready': e.hit('glissUp', { gain: 0.5, rev: 0.4, dly: 0.1, d: 1.7, r: 0.8 }); e.note('bell', m.chordNear(67), { gain: 0.34, rev: 0.5 }); break;
      case 'nova': e.duck(0.35, 0.9); e.hit('gong', { gain: 0.85, rev: 0.25 }); e.hit('boom', { gain: 0.95 }); e.thump({ from: 170, to: 28, d: 1.1, gain: 0.95 }); e.hit('glissSwell', { gain: 0.4, rev: 0.4 }); e.whoosh({ from: 300, to: 5200, d: 0.9, gain: 0.3, a: 0.1 }); break;
      case 'novaEnd': e.whoosh({ from: 3200, to: 260, d: 0.9, gain: 0.16, a: 0.1 }); e.hit('glissDown', { gain: 0.3, rev: 0.4, d: 1.4, r: 0.6 }); break;
      case 'crack': e.hit('glassB', { gain: 0.24, rate: 0.62, pan, rev: 0.2 }); e.hit('wood', { gain: 0.3, rate: 0.7, pan }); break;
      case 'burst': case 'smash': { const big = ev.type === 'burst' || ev.cause !== 'rock'; e.hit(['glassA', 'glassB', 'glassC'][Math.floor(Math.random() * 3)], { gain: big ? 0.5 : 0.24, rate: big ? 0.55 + 0.2 * Math.random() : 0.9 + 0.3 * Math.random(), pan, rev: 0.3 }); e.hit(big ? 'boom' : 'drumL', { gain: big ? 0.66 : 0.4, rate: big ? 1 : 1.2 }); if (big) { e.thump({ from: 130, to: 34, d: 0.5, gain: 0.6 }); e.note('zheng', m.chordNear(59), { gain: 0.3, rev: 0.4 }); } break; }
      case 'edge': e.note('zheng', degree(S.home, -3), { gain: 0.5, rate: 1.03, rev: 0.3, pan: ev.side * 0.4 }); break;
      case 'edgeSnap': e.hit('snap', { gain: 0.6, pan: ev.side * 0.4 }); e.note('zheng', degree(S.home, 2), { gain: 0.42, rev: 0.4, dly: 0.15, pan: ev.side * 0.4 }); e.whoosh({ from: 900, to: 3600, d: 0.22, gain: 0.14, a: 0.1, pan: ev.side * 0.4 }); break;
      case 'miss': e.hit('wood', { gain: 0.10, rate: 0.8 }); break;
      case 'lap': e.duck(0.55, 1.2); e.hit('gong', { gain: 0.7, rev: 0.45 }); e.hit('glissSwell', { gain: 0.36, rev: 0.4 }); [0, 2, 4, 5, 7, 9, 12].forEach((d, i) => { e.note('bell', degree(m.chordNear(60), d), { t: e.now + 0.1 + i * 0.09, gain: 0.26, rev: 0.5, dly: 0.2, pan: -0.5 + i * 0.16 }); e.note('zheng', degree(m.chordNear(55), d), { t: e.now + 0.1 + i * 0.09, gain: 0.3, rev: 0.3 }); }); break;
      case 'cell': if (ev.cell % 29 % 7 === 0) { e.hit('gong', { gain: 0.42, rev: 0.3 }); e.hit('glissUp', { gain: 0.34, rev: 0.4 }); } e.note('bell', m.chordNear(67), { gain: 0.32, rev: 0.45 }); e.note('chime', degree(m.chordNear(67), 2), { t: e.now + 0.12, gain: 0.26, rev: 0.4 }); break;
      case 'bounce': e.note('kalimba', m.chordNear(62), { gain: 0.5, rev: 0.3 }); e.hit('dum', { gain: 0.4 }); break;
      case 'die': e.duck(0.2, 1.6); e.filter(260, 0.5); e.hit('snap', { gain: 0.85 }); e.hit('boom', { gain: 0.9, rate: 0.85 }); e.thump({ from: 140, to: 24, d: 1.4, gain: 0.9 }); e.note('zheng', degree(S.home, -5), { gain: 0.6, rate: 0.97, rev: 0.6, dly: 0.2 }); e.hit('glassA', { gain: 0.34, rate: 0.5, rev: 0.4 }); e.whoosh({ from: 2600, to: 120, d: 1.2, gain: 0.26, a: 0.04 }); break;
    }
  }

  // 介面音
  tap() { this.e.hit('wood3', { gain: 0.26 }); this.e.note('zheng', degree(SCORES[this.m.sector].home, 2), { gain: 0.2, rev: 0.3 }); }
  back() { this.e.hit('wood3', { gain: 0.2, rate: 0.8 }); this.e.note('zheng', degree(SCORES[this.m.sector].home, 0), { gain: 0.16, rev: 0.3 }); }
  open() { this.e.hit('glissUp', { gain: 0.3, rev: 0.4, d: 1.2, r: 0.5 }); this.e.note('bell', this.m.chordNear(67), { gain: 0.26, rev: 0.4 }); }
  tally(i) { this.e.note('kalimba', degree(SCORES[this.m.sector].home, i), { gain: 0.24, rev: 0.25 }); }
  record() { for (let i = 0; i < 6; i++) this.e.note('chime', degree(SCORES[this.m.sector].home, i), { t: this.e.now + i * 0.09, gain: 0.34, rev: 0.45, dly: 0.12, pan: -0.5 + i * 0.2 }); this.e.hit('tree', { t: this.e.now + 0.4, gain: 0.5, rev: 0.5 }); }
}
