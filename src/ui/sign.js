// 立在每一宿入口的大字。畫成貼圖放進星空裡，彗星會從它前面飛過。

import { ANIMALS, fullName } from '../data/codex.js';
import { MANSIONS } from '../data/mansions.js';
import { SECTOR_NAMES, i18n } from './i18n.js';

const F = '"Cactus Classical Serif", "Songti TC", serif';

/** 回傳 { canvas, w, h }；w、h 是遊戲單位 */
export function sign(cell) {
  const m = cell % 29, sec = m === 28 ? 4 : Math.floor(m / 7), big = m % 7 === 0, zh = i18n.lang === 'zh', c = document.createElement('canvas'), g = c.getContext('2d');
  if (zh) {
    const text = big ? SECTOR_NAMES.zh[sec][0] : `${MANSIONS[m][0]}宿`, note = m === 28 ? '群星所向' : big ? `${SECTOR_NAMES.zh[sec][1]}　${fullName(m)}` : fullName(m), n = text.length, s = n > 2 ? 330 : 480;
    c.width = 640; c.height = 1024; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = `${s}px ${F}`; [...text].forEach((ch, i) => g.fillText(ch, 370, 512 + (i - (n - 1) / 2) * s * 1.02));
    g.font = `58px ${F}`; g.globalAlpha = 0.8; [...note].forEach((ch, i) => g.fillText(ch, 74, 512 - n * s * 0.5 + 52 + i * 68)); const h = big ? 640 : 500; return { canvas: c, w: (h * 640) / 1024, h };
  }
  const text = big ? SECTOR_NAMES.en[sec][0] : MANSIONS[m][2], note = m === 28 ? 'where every star turns' : big ? `${SECTOR_NAMES.en[sec][1]}, ${MANSIONS[m][2]} ${MANSIONS[m][0]}` : `${MANSIONS[m][0]} ${MANSIONS[m][1]}, the ${ANIMALS[m]}`, lines = text.split(' ').reduce((a, w) => { const l = a[a.length - 1]; if (l && (l + w).length < 9) a[a.length - 1] = `${l} ${w}`; else a.push(w); return a; }, []);
  c.width = 1024; c.height = 768; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; let s = lines.length > 2 ? 190 : 250; do { g.font = `${s}px ${F}`; s -= 8; } while (s > 60 && lines.some((l) => g.measureText(l).width > 960));
  const lh = s * 1.02, top = 350 - ((lines.length - 1) * lh) / 2; lines.forEach((l, i) => g.fillText(l, 512, top + i * lh)); g.font = `54px ${F}`; g.globalAlpha = 0.85; g.fillText(note, 512, top + (lines.length - 1) * lh + s * 0.72 + 30, 980); const w = big ? 740 : 620; return { canvas: c, w, h: (w * 768) / 1024 };
}
