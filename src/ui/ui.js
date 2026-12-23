// 介面控制：文字套用、標題星盤、紙頁對話框、飛行中的提示。

import { ANIMALS, CODEX, fullName } from '../data/codex.js';
import { MANSIONS } from '../data/mansions.js';
import { SKINS } from '../data/skins.js';
import { SECTORS } from '../render/palette.js';
import { drawDial, drawMini, figureSvg, hitSector } from './dial.js';
import { paintComet } from './ink.js';
import { SECTOR_NAMES, i18n, mansion, num, t } from './i18n.js';
import { pluck, stringify } from './strings.js';

export const $ = (id) => document.getElementById(id);

export class UI {
  constructor(save, sfx) {
    this.save = save; this.sfx = sfx; this.popN = 0; this.grow = 0; this.hover = -1; this.shown = {}; this.ink = new Map();
    document.querySelectorAll('.big, .mode').forEach((b) => { stringify(b); b.addEventListener('pointerdown', () => pluck(b, 6)); });
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { this.sfx.back(); b.closest('dialog').close(); }));
    document.querySelectorAll('dialog').forEach((d) => d.addEventListener('pointerdown', (e) => { if (e.target === d && d.id !== 'pause') { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }));
    for (let s = 0; s < 4; s++) { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.dataset.s = s; b.addEventListener('click', () => this.pickStart(s)); b.addEventListener('pointerenter', () => { this.hover = s; this.paintDial(); }); b.addEventListener('pointerleave', () => { this.hover = -1; this.paintDial(); }); $('starts').append(b); }
    addEventListener('resize', () => { this.paintDial(); if (!$('over').hidden) this.paintRun(1); });
  }

  open(s) { return s === 0 || this.save.d.reach >= s * 7; }
  text() {
    document.documentElement.lang = i18n.lang === 'zh' ? 'zh-Hant' : 'en'; document.title = i18n.lang === 'zh' ? '引力弦 Gravity String' : 'Gravity String 引力弦';
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); }); document.querySelectorAll('[data-close]').forEach((e) => { if (!e.dataset.t && !e.querySelector('[data-t]')) e.setAttribute('aria-label', t('close')); });
    $('pausebtn').setAttribute('aria-label', t('pauseBtn')); this.title();
  }

  // ---- 標題 ----
  title() {
    const d = this.save.d, today = d.daily; $('bestlabel').textContent = d.best ? t('best') : t('bestNone'); $('bestnum').textContent = d.best ? num(d.best) : ''; $('bestwhere').textContent = d.best ? t('reached', { n: mansion(d.reach) }) : '';
    $('dailynote').textContent = today && today.date === this.today && today.best ? t('dailyBest', { n: num(today.best) }) : t('dailyNote');
    [...$('starts').children].forEach((b, s) => { const name = SECTOR_NAMES[i18n.lang][s][0], open = this.open(s); b.disabled = !open; const l = open ? t('from', { n: name }) : `${name}：${t('locked', { n: mansion(s * 7) })}`; b.setAttribute('aria-label', l); b.title = l; b.setAttribute('aria-checked', String(d.start === s * 7)); });
    $('gohint').textContent = d.reach >= 7 ? t('fromHint', { n: SECTOR_NAMES[i18n.lang][d.start / 7][0] }) : t(matchMedia('(pointer: coarse)').matches ? 'startHintTouch' : 'startHint');
    this.paintDial();
  }
  canvas(id) { const c = $(id), r = c.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), S = Math.max(1, Math.round(r.width * k)); if (c.width !== S || c.height !== S) c.width = c.height = S; return [c.getContext('2d'), S]; }
  paintDial() { if ($('title').hidden) return; const [g, S] = this.canvas('dial'); drawDial(g, S, { reach: this.save.d.reach, sel: this.save.d.start / 7, hover: this.hover, open: (s) => this.open(s), grow: this.grow }); }
  unroll(ms = 1100) { const t0 = performance.now(), f = (n) => { const u = Math.min(1, (n - t0) / ms); this.grow = 1 - (1 - u) ** 3; this.paintDial(); if (u < 1 && !$('title').hidden) requestAnimationFrame(f); }; this.grow = 0.001; requestAnimationFrame(f); }
  pickStart(s) { if (!this.open(s) || this.save.d.start === s * 7) return; this.save.d.start = s * 7; this.save.write(); this.sfx.tap(); this.title(); this.onStart?.(s); }
  dialAt(x, y) { const r = $('dial').getBoundingClientRect(); return hitSector(x - r.left, y - r.top, r.width); }

  accent(sector) { if (this.sec === sector) return; this.sec = sector; document.documentElement.style.setProperty('--accent', SECTORS[sector].ui); }

  // ---- 飛行中 ----
  hud(sim, extra) {
    const s = this.shown, sc = Math.floor(sim.score); if (s.score !== sc) { s.score = sc; $('score').textContent = num(sc); }
    if (s.mult !== sim.mult) { const up = sim.mult > (s.mult || 1); s.mult = sim.mult; $('mult').textContent = sim.mult > 1 ? `×${sim.mult}` : ''; if (up) { const c = $('mult').parentElement; c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } }
    const bar = sim.chain ? Math.round((sim.chainT / 420) * 50) / 50 : 0; if (s.bar !== bar) { s.bar = bar; $('chainbar').style.visibility = bar ? '' : 'hidden'; $('chainbar').firstElementChild.style.transform = `scaleX(${bar})`; }
    const cur = Math.round((sim.maxX / 4200) * 200) / 200; if (s.cur !== cur || s.sec !== this.sec) { s.cur = cur; s.sec = this.sec; const [g, S] = this.canvas('mini'); drawMini(g, S, cur, SECTORS[this.sec || 0].ui); }
    if (s.rival !== extra) { s.rival = extra; $('rival').textContent = extra || ''; }
  }
  resetHud() { this.shown = {}; $('pops').textContent = ''; $('toast').classList.remove('on'); this.teach(''); }
  /** 得分文字：連續出現時往上錯開，不互相疊住 */
  pop(text, x, y, cls = '') {
    if (this.popN > 9) return; const now = performance.now(); this.lane = now - (this.popT || 0) < 520 ? (this.lane + 1) % 4 : 0; this.popT = now; y -= 0.055 + this.lane * 0.052; if (y < 0.13) y = 0.13 + this.lane * 0.052;
    const e = document.createElement('div'); e.className = `pop ${cls}`; e.textContent = text; e.style.left = `${Math.max(7, Math.min(93, x * 100))}%`; e.style.top = `${Math.min(94, y * 100)}%`; $('pops').append(e); this.popN++; setTimeout(() => { e.remove(); this.popN--; }, cls.includes('huge') ? 1400 : 950);
  }
  toast(text, ms = 3200) { const e = $('toast'); e.textContent = text; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), ms); }
  teach(text) { const e = $('teach'); if (text) e.textContent = text; e.classList.toggle('on', !!text); }

  // ---- 結算 ----
  results(r) {
    this.run = r; $('cause').textContent = t(r.cause); const lap = Math.floor((r.cell - r.run.start) / 29); $('arrived').textContent = lap ? t('lapped', { l: lap, n: mansion(r.cell) }) : t('arrived', { n: mansion(r.cell) });
    $('runstats').textContent = t('stats', { a: num(r.stats.links), b: num(r.stats.grazes), c: num(r.stats.dust) }) + (r.stats.novas ? t('statsNova', { d: r.stats.novas }) : '') + (i18n.lang === 'zh' ? '。' : '.');
    $('stamp').hidden = !r.stamp; $('stamp').textContent = r.stamp || ''; $('stamp').style.maxHeight = r.stamp.length === 4 ? '3em' : ''; $('unlock').hidden = !r.unlocked.length; $('unlock').textContent = r.unlocked.map((s) => t('unlocked', { n: s[i18n.lang] })).join(i18n.lang === 'zh' ? '、' : ', '); $('tip').textContent = r.rival || (r.cause === 'end' ? '' : t(`tip${r.cause}`)); $('share').hidden = r.cause === 'end';
    $('over').hidden = false; const t0 = performance.now(), D = Math.min(900, 300 + r.score / 20); let last = 0;
    const f = (n) => { if ($('over').hidden || this.run !== r) return; const u = Math.min(1, (n - t0) / D), e = 1 - (1 - u) ** 3; $('final').textContent = num(r.score * e); const k = Math.floor(e * 9); if (k > last && r.score > 200) { last = k; this.sfx.tally(k); } this.paintRun(e); if (u < 1) requestAnimationFrame(f); else if (r.stamp) this.sfx.record(); }; requestAnimationFrame(f);
  }
  paintRun(k) { const r = this.run; if (!r || $('over').hidden) return; const [g, S] = this.canvas('rundial'), m = r.cell % 29; drawDial(g, S, { reach: Math.min(28, r.cell >= 29 ? 28 : r.cell), path: r.path, cur: r.cell, sel: m === 28 ? undefined : Math.floor(m / 7), mid: MANSIONS[m][0], grow: Math.max(0.02, k) }); }

  // ---- 紙頁 ----
  show(id) { const d = $(id); if (!d.open) d.showModal(); return d; }
  codex(sky) {
    const reach = this.save.d.reach, L = i18n.lang; $('scroll').innerHTML = MANSIONS.map((m, i) => { const lit = i <= reach; return `<article class="lodge${lit ? '' : ' no'}">${figureSvg(sky, i, lit)}<h3>${L === 'zh' ? (i === 28 ? '紫微垣' : `${m[0]}宿`) : m[2]}</h3><h4>${L === 'zh' ? i === 28 ? '天心' : `${SECTOR_NAMES.zh[Math.floor(i / 7)][0]}，${fullName(i)}` : i === 28 ? '紫微垣' : `${m[0]} ${m[1]}, ${ANIMALS[i]}`}</h4><p>${lit ? CODEX[i][L === 'zh' ? 0 : 1] : t('notYet')}</p></article>`; }).join('');
    this.show('codex'); const n = $('scroll').children[Math.max(0, Math.min(28, reach))]; n?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  skins() {
    const box = $('atlas'); box.textContent = ''; this.look = this.save.d.skin; const todo = []; // 一格畫一顆，手機也不會卡住
    SKINS.forEach((s, i) => { const has = this.save.has(s), b = document.createElement('button'), id = `${s.id}${has}`, old = this.ink.get(id), c = old || document.createElement('canvas'); b.type = 'button'; b.setAttribute('role', 'radio'); b.className = has ? '' : 'no'; if (!old) { c.width = 224; c.height = 520; this.ink.set(id, c); todo.push(() => paintComet(c, s, has)); } b.append(c, document.createTextNode(s[i18n.lang])); b.addEventListener('click', () => { this.look = i; this.sfx.tap(); this.#skinInfo(); }); box.append(b); });
    const next = () => { todo.shift()?.(); if (todo.length) requestAnimationFrame(next); }; next();
    this.show('skins'); this.#skinInfo(); box.children[this.look].scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  #skinInfo() {
    const s = SKINS[this.look], has = this.save.has(s), n = s.need, b = $('useskin'), using = this.save.d.skin === this.look; [...$('atlas').children].forEach((e, i) => e.setAttribute('aria-checked', String(i === this.look)));
    $('skinname').textContent = s[i18n.lang]; $('skinneed').textContent = has || !n ? '' : t(`need${n.type}`, { n: n.type === 'cell' ? mansion(n.n - 1) : num(n.n), m: num(this.save.progress(s)) }); b.hidden = !has; b.disabled = using; b.firstElementChild.textContent = using ? t('useSkin') : t('pickSkin');
  }
}
