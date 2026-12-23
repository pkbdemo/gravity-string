// 周天圖：二十八宿環成一圈的星盤。選單、抬頭顯示、結算、分享圖共用同一支畫法。
// 0 度在正上方，依實際天空逆時針前進（面向北天時，赤經往左增加）。

import { MANSIONS } from '../data/mansions.js';
import { SECTORS } from '../render/palette.js';
import { SECTOR_NAMES, i18n } from './i18n.js';

const TAU = Math.PI * 2, GOLD = '#e7c987', SILVER = '#c9d3e4';
export const angle = (cell) => -Math.PI / 2 - (cell / 28) * TAU;
const rgba = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;

/** o：{ reach 最遠宿, cur 目前進度（宿）, path [[宿, 橫向 -1~1]…], sel 選中的星域, mid 中央大字, hover, open(s) 是否開放, grow 0~1 展開動畫, font } */
export function drawDial(g, S, o = {}) {
  const R = S / 2 - S * 0.012, k = o.grow ?? 1, F = o.font || '"Cactus Classical Serif", "Songti TC", serif', reach = o.reach ?? -1;
  g.clearRect(0, 0, S, S); g.save(); g.translate(S / 2, S / 2); g.lineCap = 'butt'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const ring = (r, w, c, a = 1, from = 0, to = 1) => { g.beginPath(); g.arc(0, 0, r * R, -Math.PI / 2 - from * TAU, -Math.PI / 2 - to * TAU, true); g.lineWidth = Math.max(0.6, w * S); g.strokeStyle = rgba(c, a); g.stroke(); };
  for (const [r, a] of [[1, 0.42], [0.78, 0.12], [0.4, 0.5]]) { g.beginPath(); g.arc(0, 0, r * R, 0, TAU); g.fillStyle = `rgba(11,19,39,${a * Math.min(1, k * 1.6)})`; g.fill(); } // 墊底，讓字浮在星空上
  ring(1, 0.0028, GOLD, 0.8, 0, k); ring(0.915, 0.0014, GOLD, 0.45, 0, k); ring(0.78, 0.0014, GOLD, 0.45, 0, k); ring(0.40, 0.0014, GOLD, 0.35, 0, k);
  g.beginPath(); // 每宿十二小格
  for (let i = 0; i < 336 * k; i++) { const a = angle(i / 12), r0 = i % 12 === 0 ? 0.915 : i % 6 === 0 ? 0.955 : 0.975, c = Math.cos(a) * R, s = Math.sin(a) * R; g.moveTo(c * r0, s * r0); g.lineTo(c * 0.995, s * 0.995); }
  g.lineWidth = Math.max(0.5, S * 0.0011); g.strokeStyle = rgba(GOLD, 0.42); g.stroke();
  for (let i = 0; i < 28 * k; i++) { // 宿名與分界
    const a = angle(i), m = angle(i + 0.5), lit = i <= reach, now = o.cur !== undefined && Math.floor(o.cur) % 29 === i;
    g.beginPath(); g.moveTo(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78); g.lineTo(Math.cos(a) * R * 0.915, Math.sin(a) * R * 0.915); g.lineWidth = Math.max(0.5, S * 0.0011); g.strokeStyle = rgba(GOLD, i % 7 === 0 ? 0.7 : 0.28); g.stroke();
    g.save(); g.translate(Math.cos(m) * R * 0.847, Math.sin(m) * R * 0.847); g.rotate(m + Math.PI / 2); g.font = `${S * (now ? 0.054 : 0.045)}px ${F}`; g.fillStyle = now ? '#fff4d8' : lit ? rgba(GOLD, 0.95) : rgba(SILVER, 0.34); g.fillText(MANSIONS[i][0], 0, S * 0.002); g.restore();
  }
  for (let s = 0; s < 4; s++) { // 四象
    const a = s / 4 + 0.006, b = (s + 1) / 4 - 0.006; if (b > k + 0.01) continue;
    const c = SECTORS[s].ui, open = o.open ? o.open(s) : true, on = o.sel === s, hov = o.hover === s && open;
    ring(0.745, on ? 0.016 : hov ? 0.012 : 0.006, c, on ? 0.95 : hov ? 0.75 : open ? 0.45 : 0.14, a, b);
    if (o.names !== false && !o.path) { const m = angle(s * 7 + 3.5), name = SECTOR_NAMES.zh[s][0]; g.save(); g.translate(Math.cos(m) * R * 0.605, Math.sin(m) * R * 0.605); g.font = `${S * (on ? 0.062 : 0.054)}px ${F}`; g.fillStyle = rgba(on ? '#fff4d8' : c, on ? 1 : hov ? 0.95 : open ? 0.72 : 0.26); [...name].forEach((ch, i) => g.fillText(ch, 0, (i - 0.5) * S * 0.064)); g.restore(); }
  }
  if (o.mid) { g.font = `${S * (o.mid.length > 1 ? 0.13 : 0.23)}px ${F}`; g.fillStyle = rgba(GOLD, 0.92 * k); g.fillText(o.mid, 0, S * 0.008); }
  if (reach >= 0) ring(0.957, 0.007, GOLD, 0.95, 0, (Math.min(28, reach + 1) / 28) * k);
  if (o.path && o.path.length > 1) { // 這一局飛過的軌跡，繞著星盤走
    const n = Math.max(2, Math.floor(o.path.length * k)), at = ([c, y]) => { const a = angle(c), r = (0.60 - y * 0.085) * R; return [Math.cos(a) * r, Math.sin(a) * r]; };
    for (const [w, a] of [[0.014, 0.16], [0.0042, 1]]) { g.beginPath(); for (let i = 0; i < n; i++) { const [x, y] = at(o.path[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineWidth = Math.max(1, S * w); g.lineJoin = 'round'; g.strokeStyle = rgba('#ffe9b8', a); g.stroke(); }
    const [x, y] = at(o.path[n - 1]); g.beginPath(); g.arc(x, y, S * 0.012, 0, TAU); g.fillStyle = '#fff7e4'; g.shadowColor = '#ffdf9a'; g.shadowBlur = S * 0.04; g.fill(); g.shadowBlur = 0;
  }
  g.restore();
}

/** 抬頭顯示用的小星盤：一圈進度加上目前的宿名 */
export function drawMini(g, S, cur, accent) {
  const cell = Math.floor(cur) % 29, R = S / 2 - 2, lap = cell === 28 ? 1 : (cur % 29) / 28; g.clearRect(0, 0, S, S); g.save(); g.translate(S / 2, S / 2);
  g.beginPath(); g.arc(0, 0, R * 0.93, 0, TAU); g.lineWidth = S * 0.022; g.strokeStyle = rgba(SILVER, 0.25); g.stroke();
  g.beginPath(); for (let i = 0; i < 28; i++) { const a = angle(i), l = i % 7 === 0 ? 0.76 : 0.84; g.moveTo(Math.cos(a) * R * l, Math.sin(a) * R * l); g.lineTo(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93); } g.lineWidth = S * 0.014; g.strokeStyle = rgba(SILVER, 0.4); g.stroke();
  g.beginPath(); g.arc(0, 0, R * 0.93, -Math.PI / 2, angle(lap * 28), true); g.lineWidth = S * 0.05; g.strokeStyle = accent; g.stroke();
  const a = angle(lap * 28); g.beginPath(); g.arc(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93, S * 0.05, 0, TAU); g.fillStyle = '#fff7e4'; g.fill();
  g.font = `${S * (cell === 28 ? 0.27 : 0.42)}px "Cactus Classical Serif", "Songti TC", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4e3bb'; g.fillText(MANSIONS[cell][0], 0, S * 0.015); g.restore();
}

/** 點在星盤的哪一象；不在環上回傳 -1 */
export function hitSector(x, y, S) {
  const dx = x - S / 2, dy = y - S / 2, r = Math.hypot(dx, dy) / (S / 2); if (r > 1.02 || r < 0.42) return -1;
  let a = (-Math.PI / 2 - Math.atan2(dy, dx)) / TAU; a -= Math.floor(a); return Math.min(3, Math.floor(a * 4));
}

/** 單一星宿的 SVG 圖（星錄用）：依真實座標投影 */
export function figureSvg(sky, i, lit) {
  const f = sky.figures[i], c = f.c, up = Math.abs(c[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1], e = [up[1] * c[2] - up[2] * c[1], up[2] * c[0] - up[0] * c[2], up[0] * c[1] - up[1] * c[0]], el = Math.hypot(...e), E = e.map((v) => v / el), N = [c[1] * E[2] - c[2] * E[1], c[2] * E[0] - c[0] * E[2], c[0] * E[1] - c[1] * E[0]];
  const pts = f.pts.map((p) => { const z = p[0] * c[0] + p[1] * c[1] + p[2] * c[2]; return [-(p[0] * E[0] + p[1] * E[1] + p[2] * E[2]) / z, -(p[0] * N[0] + p[1] * N[1] + p[2] * N[2]) / z]; }); // 北在上、東在左，和抬頭看到的一樣
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), s = 100 / Math.max(x1 - x0, y1 - y0, 0.001), P = pts.map(([x, y]) => [((x - (x0 + x1) / 2) * s + 70).toFixed(1), ((y - (y0 + y1) / 2) * s + 70).toFixed(1)]);
  return `<svg viewBox="0 0 140 140" aria-hidden="true" class="${lit ? 'lit' : ''}">${f.links.map(([a, b]) => `<line x1="${P[a][0]}" y1="${P[a][1]}" x2="${P[b][0]}" y2="${P[b][1]}"/>`).join('')}${P.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.4"/>`).join('')}</svg>`;
}
