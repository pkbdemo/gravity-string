// 存檔：只放在玩家自己的瀏覽器裡（localStorage），不會傳到任何地方。

import { SKINS } from './data/skins.js';

const KEY = 'gravity-string';
const FRESH = {
  v: 1, best: 0, bestCell: 0, reach: -1, start: 0, skin: 0, runs: 0, taught: false,
  total: { dust: 0, graze: 0, nova: 0, mult: 1, days: 0 }, daily: null, seen: [],
  set: { lang: null, music: 0.75, sfx: 0.9, speed: 1, reduce: null, gfx: 'auto', mute: false },
};
const clamp = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

export class Save {
  constructor() {
    this.d = structuredClone(FRESH);
    try { const raw = JSON.parse(localStorage.getItem(KEY)); if (isObj(raw) && raw.v === 1) this.#merge(this.d, raw); } catch { /* 無痕模式或損壞的存檔：用全新的 */ }
    this.#tidy(this.d);
  }
  #tidy(d) { // 把超出範圍的值拉回來
    d.best = Math.floor(clamp(d.best, 0, 1e12, 0)); d.reach = Math.floor(clamp(d.reach, -1, 28, -1)); d.skin = Math.floor(clamp(d.skin, 0, SKINS.length - 1, 0)); if (!this.has(SKINS[d.skin])) d.skin = 0;
    if (![0, 7, 14, 21].includes(d.start) || d.start > Math.max(0, d.reach)) d.start = 0; for (const k in d.total) d.total[k] = Math.floor(clamp(d.total[k], 0, 1e9, 0));
    const s = d.set; if (![0.8, 0.9, 1].includes(s.speed)) s.speed = 1; s.music = clamp(s.music, 0, 1, 0.75); s.sfx = clamp(s.sfx, 0, 1, 0.9); if (!['auto', 'high', 'low'].includes(s.gfx)) s.gfx = 'auto'; if (d.daily && !isObj(d.daily)) d.daily = null;
  }
  #merge(to, from) { for (const k in to) { const a = to[k], b = from[k]; if (b === undefined || b === null) continue; if (isObj(a)) { if (isObj(b)) this.#merge(a, b); } else if (a === null || typeof a === typeof b) to[k] = b; } }
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* 存不了就算了，遊戲照常 */ } }

  has(skin) {
    const n = skin.need, t = this.d.total; if (!n) return true;
    return n.type === 'cell' ? this.d.reach >= n.n - 1 : n.type === 'mult' ? t.mult >= n.n : n.type === 'daily' ? t.days >= n.n : (t[n.type] || 0) >= n.n;
  }
  progress(skin) { const n = skin.need; return n ? (n.type === 'daily' ? this.d.total.days : this.d.total[n.type] || 0) : 0; }
}
