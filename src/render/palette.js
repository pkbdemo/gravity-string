// 每個星域的色調，以及星球外觀在貼圖陣列中的層號。

import { CELL, LAP, sectorOf } from '../core/world.js';

const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

export const LOOKS = [
  'jade', 'qinglong', 'ocean', 'moss',
  'ice', 'xuan', 'frost', 'abyss',
  'dune', 'crater', 'baihu', 'kintsugi',
  'crust', 'magma', 'zhuque', 'ember',
  'amethyst', 'ziwei', 'pearl', 'globe',
];
export const KINTSUGI = 11;

// 出現比例：同一星域內挑哪一種
const MIX = [
  [[0, 0.3], [1, 0.62], [2, 0.86], [3, 1]],
  [[4, 0.3], [5, 0.52], [6, 0.74], [7, 1]],
  [[8, 0.36], [9, 0.62], [10, 1]],
  [[12, 0.2], [13, 0.44], [14, 0.78], [15, 1]],
  [[16, 0.26], [17, 0.52], [18, 0.76], [19, 1]],
];
const ROCK_LOOK = [3, 4, 9, 12, 16];

// 大氣色：[外觀] → 邊緣散射的顏色
const AIR = [
  '#4fe0a8', '#49cfc4', '#6fd8ff', '#9be08a',
  '#8fd0ff', '#7f9cff', '#cfe8ff', '#5f9bff',
  '#ffd79a', '#cfc6ba', '#ffe0a4', '#ffcf66',
  '#ff5a24', '#ff8a2e', '#ff6a3c', '#ff5418',
  '#c08cff', '#a78bff', '#ffd2e6', '#8fb0ff',
].map(hex);

export const SECTORS = [
  { nebula: 'qinglong', base: [0.0035, 0.0165, 0.0190], key: [1.0, 0.97, 0.87], amb: [0.040, 0.085, 0.092], accent: hex('#6fe8bd'), lift: [0.000, 0.006, 0.007], hi: [1.0, 1.0, 0.95], gain: 1.0, ui: '#8fe6c4' },
  { nebula: 'xuanwu', base: [0.0030, 0.0065, 0.0260], key: [0.88, 0.94, 1.0], amb: [0.045, 0.062, 0.135], accent: hex('#8db4ff'), lift: [0.001, 0.002, 0.011], hi: [0.95, 0.98, 1.0], gain: 0.55, ui: '#a9c4ff' },
  { nebula: 'baihu', base: [0.0135, 0.0110, 0.0095], key: [1.0, 0.94, 0.82], amb: [0.085, 0.076, 0.068], accent: hex('#ffd68a'), lift: [0.005, 0.003, 0.001], hi: [1.0, 0.98, 0.92], gain: 0.42, ui: '#f0d49a' },
  { nebula: 'zhuque', base: [0.0180, 0.0042, 0.0050], key: [1.0, 0.87, 0.74], amb: [0.115, 0.046, 0.044], accent: hex('#ff8a4c'), lift: [0.009, 0.001, 0.002], hi: [1.0, 0.95, 0.88], gain: 0.85, ui: '#ffab7c' },
  { nebula: 'ziwei', base: [0.0100, 0.0050, 0.0215], key: [1.0, 0.94, 0.88], amb: [0.080, 0.056, 0.125], accent: hex('#ffd98a'), lift: [0.004, 0.001, 0.010], hi: [1.0, 0.98, 0.94], gain: 0.6, ui: '#f3d79c' },
];

export function lookOf(p, crack) {
  if (crack) return KINTSUGI;
  const mix = MIX[sectorOf(p.cell)];
  for (const [id, k] of mix) if (p.look < k) return id;
  return mix[0][0];
}
export const rockLook = (cell) => ROCK_LOOK[sectorOf(cell)];
export const airOf = (look) => AIR[look];

const lerp3 = (a, b, k, o) => { for (let i = 0; i < 3; i++) o[i] = a[i] + (b[i] - a[i]) * k; return o; };

/** 依照前進位置混合兩個星域的色調，交界前後 700 單位內過渡 */
export class Grade {
  constructor() { this.a = 0; this.b = 0; this.mix = 0; this.base = [0, 0, 0]; this.key = [1, 1, 1]; this.amb = [0, 0, 0]; this.accent = [1, 1, 1]; this.lift = [0, 0, 0]; this.hi = [1, 1, 1]; }
  at(x) {
    const cell = Math.max(0, x / CELL), here = sectorOf(Math.floor(cell));
    const m = cell % LAP, starts = [0, 7, 14, 21, 28, 29];
    let k = starts.findIndex((s, i) => m >= s && m < starts[i + 1]);
    const toNext = (starts[k + 1] - m) * CELL, fromPrev = (m - starts[k]) * CELL;
    if (toNext < 700) { this.a = here; this.b = sectorOf(Math.floor(cell) + 1); this.mix = 0.5 - toNext / 1400; }
    else if (fromPrev < 700 && cell >= 1) { this.a = sectorOf(Math.floor(cell) - 1); this.b = here; this.mix = 0.5 + fromPrev / 1400; }
    else { this.a = this.b = here; this.mix = 0; }
    const s = this.mix * this.mix * (3 - 2 * this.mix), A = SECTORS[this.a], B = SECTORS[this.b];
    this.mix = s;
    for (const f of ['key', 'amb', 'accent', 'lift', 'hi']) lerp3(A[f], B[f], s, this[f]);
    return this;
  }
}
