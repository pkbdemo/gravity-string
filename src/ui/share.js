// 分享：戰帖連結與成績圖。

import { encode } from '../core/replay.js';
import { SECTORS } from '../render/palette.js';
import { Rng } from '../core/rng.js';
import { drawDial } from './dial.js';
import { mansion, num, t } from './i18n.js';

export const link = (run) => `${location.origin}${location.pathname}#r=${encode(run)}`;

const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/** 畫一張 1080×1350 的成績圖 */
export async function card({ score, cell, path, seed }) {
  const W = 1080, Hh = 1350, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'), F = '"Cactus Classical Serif"', T = '"Chocolate Classical Sans"', s = cell % 29 === 28 ? 4 : Math.floor((cell % 29) / 7), ui = SECTORS[s].ui;
  await Promise.all([document.fonts.load(`40px ${F}`, '引力弦0'), document.fonts.load(`30px ${T}`, '分0')]).catch(() => {});
  g.fillStyle = '#0a1122'; g.fillRect(0, 0, W, Hh);
  try { const n = await load(`assets/nebula/${SECTORS[s].nebula}.webp`); g.globalAlpha = 0.62; g.drawImage(n, 200, 0, 614, 768, 0, 0, W, Hh); g.globalAlpha = 1; } catch { /* 沒有星雲也能畫 */ }
  const v = g.createLinearGradient(0, 0, 0, Hh); v.addColorStop(0, 'rgba(10,17,34,.55)'); v.addColorStop(0.45, 'rgba(10,17,34,.35)'); v.addColorStop(1, 'rgba(10,17,34,.93)'); g.fillStyle = v; g.fillRect(0, 0, W, Hh);
  const r = new Rng(seed); for (let i = 0; i < 420; i++) { const m = r.next() ** 6; g.globalAlpha = 0.25 + 0.7 * m; g.fillStyle = r.next() < 0.3 ? '#ffe2b8' : '#dbe7ff'; g.beginPath(); g.arc(r.range(0, W), r.range(0, Hh), 0.7 + 2.1 * m, 0, 7); g.fill(); } g.globalAlpha = 1;
  const d = document.createElement('canvas'); d.width = d.height = 860; drawDial(d.getContext('2d'), 860, { reach: Math.min(28, cell), path, cur: cell, sel: s < 4 ? s : undefined }); g.drawImage(d, 172, 84);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff1cf'; g.shadowColor = 'rgba(8,12,26,.9)'; g.shadowBlur = 24; const txt = num(score); g.font = `${txt.length > 6 ? 78 : 96}px ${F}`; g.fillText(txt, 602, 500); g.font = `32px ${F}`; g.fillStyle = '#e7c987'; g.fillText(t('arrived', { n: mansion(cell) }).slice(0, 34), 602, 572, 300);
  g.textAlign = 'left'; g.fillStyle = '#f0d597'; g.font = `150px ${F}`; g.shadowBlur = 30; g.fillText('引力弦', 60, 1062);
  g.shadowBlur = 0; g.font = `42px ${F}`; g.fillStyle = ui; g.fillText('Gravity String', 66, 1172); g.font = `32px ${T}`; g.fillStyle = '#cdd6e6'; g.fillText(t('how'), 66, 1234); g.fillText('pkbdemo.github.io/gravity-string', 66, 1284);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 退回舊方法 */ }
  const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; (document.querySelector('dialog[open]') || document.body).append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); return ok;
}
