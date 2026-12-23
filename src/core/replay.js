// 一局的紀錄 = 種子 + 按放時間點。拿去重新模擬就能完整重播，
// 所以分享連結裡不必放分數：收到的人自己算一遍，作假的分數不會成立。

import { Sim } from './sim.js';

const VERSION = 1;

export class Recorder {
  constructor() { this.toggles = []; this.last = 0; this.hold = false; }
  push(tick, hold) {
    if (hold === this.hold) return;
    this.toggles.push(tick - this.last); this.last = tick; this.hold = hold;
  }
}

/** 把紀錄逐步餵回模擬 */
export class Player {
  /** world 可傳入同一種子的現成星圖，省下重新生成 */
  constructor(run, world = null) {
    this.sim = new Sim({ seed: run.seed, startCell: run.start, gift: run.gift, world });
    this.sim.quiet = true;
    this.toggles = run.toggles; this.i = 0; this.hold = false;
    this.at = run.toggles.length ? run.toggles[0] : Infinity;
    this.end = run.ticks;
  }
  get done() { return !!this.sim.dead || this.sim.tick >= this.end; }
  step() {
    if (this.done) return;
    while (this.sim.tick === this.at) {
      this.hold = !this.hold; this.i++;
      this.at = this.i < this.toggles.length ? this.at + this.toggles[this.i] : Infinity;
    }
    this.sim.step(this.hold);
  }
}

/** 從頭跑到尾，得到這份紀錄真正的成績 */
export function verify(run) {
  const p = new Player(run);
  while (!p.done) p.step();
  return { score: Math.floor(p.sim.score), cell: p.sim.cell, x: p.sim.maxX, topMult: p.sim.topMult, stats: p.sim.stats, ticks: p.sim.tick, cause: p.sim.dead ? p.sim.dead.cause : null };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) s += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) s += B64[n & 63];
  }
  return s;
}

function fromB64(s) {
  const out = [];
  let n = 0, bits = 0;
  for (const c of s) {
    const v = B64.indexOf(c);
    if (v < 0) throw new Error('bad code');
    n = (n << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out.push((n >> bits) & 255); n &= (1 << bits) - 1; }
  }
  return out;
}

/** 格式：版本、旗標、起始宿、外觀、總長、種子、每段間隔（變長整數）、校驗碼 */
export function encode(run) {
  const b = [VERSION, (run.gift ? 1 : 0) | (run.daily ? 2 : 0), run.start || 0, run.skin || 0];
  const varint = (v) => { while (v > 127) { b.push((v & 127) | 128); v = Math.floor(v / 128); } b.push(v); };
  varint(run.ticks);
  b.push(run.seed.length); for (const c of run.seed) b.push(c.charCodeAt(0) & 127);
  varint(run.toggles.length); for (const t of run.toggles) varint(t);
  let sum = 7; for (const v of b) sum = (sum * 31 + v) & 0xffff;
  b.push(sum >> 8, sum & 255);
  return toB64(b);
}

export function decode(code) {
  try {
    if (typeof code !== 'string' || code.length < 12 || code.length > 20000) return null;
    const b = fromB64(code), lo = b.pop(), hi = b.pop();
    let sum = 7; for (const v of b) sum = (sum * 31 + v) & 0xffff;
    if (sum !== ((hi << 8) | lo) || b[0] !== VERSION) return null;
    let i = 4;
    const varint = () => { let v = 0, m = 1, c; do { c = b[i++]; if (c === undefined) throw new Error('short'); v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
    const ticks = varint(), n = b[i++];
    let seed = ''; for (let k = 0; k < n; k++) seed += String.fromCharCode(b[i++]);
    if (!/^[\w-]{1,24}$/.test(seed) || ticks > 120 * 60 * 40) return null;
    const count = varint(), toggles = [];
    if (count > 20000) return null;
    for (let k = 0; k < count; k++) toggles.push(varint());
    return { seed, start: Math.min(28, b[2]), skin: b[3], gift: !!(b[1] & 1), daily: !!(b[1] & 2), ticks, toggles };
  } catch { return null; }
}
