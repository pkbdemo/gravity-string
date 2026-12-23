// 主程式：載入、主迴圈、狀態切換，以及把模擬事件分派給畫面、聲音與介面。

import { Sim, DT } from './core/sim.js';
import { CELL, H, LAP, sectorOf } from './core/world.js';
import { dailySeed, randomSeed } from './core/rng.js';
import { Player, Recorder, decode, encode, verify } from './core/replay.js';
import { Renderer } from './render/renderer.js';
import { Scene } from './render/scene.js';
import { Sky } from './render/sky.js';
import { grab } from './render/assets.js';
import { SKINS } from './data/skins.js';
import { DEMOS } from './data/demos.js';
import { Engine } from './audio/engine.js';
import { Music } from './audio/music.js';
import { Sfx } from './audio/sfx.js';
import { Save } from './save.js';
import { Input } from './input.js';
import { keep } from './offline.js';
import { UI, $ } from './ui/ui.js';
import { drawDial } from './ui/dial.js';
import { motion } from './ui/strings.js';
import { card, copy, link } from './ui/share.js';
import { sign } from './ui/sign.js';
import { detect, i18n, mansion, num, t } from './ui/i18n.js';

const save = new Save(), S = save.d.set, audio = new Engine(), music = new Music(audio), sfx = new Sfx(audio, music), P = { x: 0, y: 0 };
i18n.lang = S.lang === 'zh' || S.lang === 'en' ? S.lang : detect();
audio.vol.music = S.music; audio.vol.sfx = S.sfx; audio.vol.master = S.mute ? 0 : 0.8;
const reduced = () => S.reduce ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const ui = new UI(save, sfx);

const G = {
  state: 'boot', mode: 'free', sim: null, acc: 0, ts: 1, slowK: 1, slowT: 0, time: 0, last: 0, expo: 1, grey: 0, hint: 0, paused: false, held: 0, ghost: null, rec: null, path: [], duel: null, teach: null, deadAt: 0, near: 0, run: null, demo: 0, signK: 0,
};
let R, scene, sky, input;

// ================================================================ 載入
async function boot() {
  ui.today = dailySeed(); ui.text(); motion.off = reduced();
  const [g, W] = ui.canvas('bootdial'); let shown = 0, goal = 0.06;
  const spin = () => { if (G.state !== 'boot') return; shown += (goal - shown) * 0.09; drawDial(g, W, { grow: Math.max(0.01, shown), names: shown > 0.98, reach: -1 }); requestAnimationFrame(spin); }; spin();
  $('bootretry').addEventListener('click', () => location.reload());
  const fail = (a, b) => { $('bootmsg').textContent = `${t(a)}\n${t(b)}`; $('bootmsg').style.whiteSpace = 'pre-line'; $('bootretry').hidden = false; };
  try { R = new Renderer($('stage'), { small: S.gfx === 'low' || (S.gfx === 'auto' && phone) }); } catch { fail('noGL', 'noGLText'); return; }
  $('stage').addEventListener('webglcontextlost', (e) => { // 顯示卡重設：收起其他畫面，請玩家重新載入
    e.preventDefault(); G.state = 'lost'; audio.suspend(); for (const d of document.querySelectorAll('dialog[open]')) d.close(); for (const id of ['title', 'hud', 'over']) $(id).hidden = true; ui.teach(''); ui.pops?.replaceChildren?.();
    $('boot').hidden = false; $('fade').style.opacity = 1; drawDial(g, W, { grow: 1, names: true, reach: -1 }); $('bootmsg').textContent = t('lostGL'); $('bootretry').hidden = false;
  });
  const start = sectorOf(save.d.start), step = (p) => p.then((v) => { goal += 0.3; return v; });
  try {
    const first = step(R.lib.sector(start)); first.catch(() => {}); // 錯誤留到下面 await 時處理
    const [stars, rocks] = await Promise.all([step(grab('assets/sky.bin')), step(grab('assets/rocks.bin'))]);
    sky = new Sky(stars); R.finish(sky, rocks); scene = new Scene(R, sky); scene.signOf = sign; await first;
  } catch (e) { console.error(e); fail('failed', 'failedText'); return; }
  goal = 1; size(); addEventListener('resize', size);
  input = new Input($('stage'), { press, key, menu });
  await Promise.race([document.fonts.ready, new Promise((f) => setTimeout(f, 1200))]);
  bind(); toTitle(true); $('boot').hidden = true; requestAnimationFrame((n) => { G.last = n; frame(n); });
  audio.load('assets/', { small: phone, onFirst: () => { if (audio.live && !music.on && G.state !== 'boot') tune(); } }).catch(() => { /* 沒有聲音也能玩 */ });
  for (const s of [0, 1, 2, 3, 4].filter((s) => s !== start)) await R.lib.sector(s).catch(() => {});
  if (location.protocol === 'https:') keep().catch(() => { /* 不能離線也無妨 */ });
}

function size() {
  const w = innerWidth, h = innerHeight, low = R.small, cap = low ? 1.5e6 : 3.9e6, d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(cap / (w * h)));
  R.resize(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d))); scene.cam.size(w, h);
  document.documentElement.style.setProperty('--edge', `${Math.round(((1 - H / scene.cam.baseS) / 2) * Math.min(w, h))}px`); // 抬頭顯示讓開兩側的弦
}

// ================================================================ 狀態
function tune() { // 音樂就緒後才開始
  if (!audio.live || !audio.names.wood) return; const s = sectorOf(G.sim.cell), lv = G.state === 'play' ? 1 : 0;
  if (!music.on) { music.start(s, lv); audio.play(audio.names.gong || audio.names.boomMid, { gain: 0.3, rev: 0.4 }); } else { music.to(s); music.want = lv; }
}

function toTitle(first = false) {
  G.state = 'title'; G.ghost = null; G.teach = null; G.paused = false; G.grey = 0; G.near = 0; ui.resetHud(); $('hud').hidden = true; $('over').hidden = true; $('title').hidden = false; ui.today = dailySeed();
  demo(sectorOf(save.d.start)); ui.text(); ui.unroll(first ? 1500 : 700); $('fade').style.opacity = 0; music.want = 0; if (audio.live) audio.filter(9000, 0.8); tune();
}

function demo(s) {
  const run = decode(DEMOS[s]); G.demo = s; G.player = new Player(run); G.sim = G.player.sim; G.sim.quiet = false; G.acc = 0; G.expo = 0.0; scene.reset(G.sim);
  for (let i = 0; i < 150; i++) { G.player.step(); scene.track(G.sim); } G.sim.ev.length = 0; scene.x = G.sim.x; scene.y = G.sim.y; scene.cam.jump(G.sim.x, G.sim.y); R.lib.sector(s).catch(() => {}); R.lib.sector(Math.min(4, s + 1)).catch(() => {}); ui.accent(sectorOf(G.sim.cell));
}

function start(mode, run = null) {
  const seed = mode === 'daily' ? dailySeed() : run ? run.seed : randomSeed(), cell = mode === 'daily' ? 0 : run ? run.start : mode === 'free' || mode === 'zen' ? save.d.start : 0;
  const gift = run ? run.gift : mode === 'free' && (cell > 0 || !save.d.taught); // 新手第一局、或從後段星域起飛，先送一次護佑
  G.mode = mode; G.state = 'play'; G.duel = run; G.paused = false; G.acc = 0; G.ts = 0.3; G.slowT = 0; G.grey = 0; G.expo = 0.55; G.path = [[cell, 0]]; G.over = false;
  G.sim = new Sim({ seed, startCell: cell, zen: mode === 'zen', gift }); G.rec = new Recorder(); G.meta = { seed, start: cell, skin: save.d.skin, gift, daily: mode === 'daily' };
  G.ghost = null; const old = run || (mode === 'daily' && save.d.daily?.date === seed && save.d.daily.code ? decode(save.d.daily.code) : null); if (old) G.ghost = new Player(old, G.sim.world);
  scene.reset(G.sim); if (G.ghost) scene.ghostTrail.reset(G.sim.x, 0, G.sim.sp);
  G.teach = !save.d.taught && mode !== 'zen' ? { n: 0, good: false, wait: 0, tips: new Set() } : null; G.best = 0;
  $('title').hidden = true; $('over').hidden = true; ui.resetHud(); $('hud').hidden = false; document.activeElement?.blur?.(); input.swallow();
  if (mode === 'daily' && save.d.daily?.date !== seed) { save.d.daily = { date: seed, best: 0, code: '' }; save.d.total.days++; save.write(); }
  ui.accent(sectorOf(cell)); if (audio.live) { audio.filter(19000, 0.35); sfx.open(); } music.nova = false; tune(); if (save.d.reach < cell) save.d.reach = cell;
  const s = sectorOf(cell); R.lib.sector(s).catch(() => {}); R.lib.sector(s === 4 ? 0 : s + 1).catch(() => {});
}

function pause(on = true) {
  if (G.state !== 'play' || G.over || on === G.paused) return; G.paused = on; input.clear(); input.swallow();
  if (on) { $('quit').firstElementChild.textContent = t(G.mode === 'zen' ? 'leave' : 'quit'); $('restart').hidden = G.mode === 'zen'; ui.show('pause'); if (audio.live) audio.filter(420, 0.25); sfx.frame({ on: false, tied: false, charge: 0, speed: 0, near: 0 }); }
  else { $('pause').close(); G.ts = 0.02; if (audio.live) audio.filter(19000, 0.5); }
}

function slow(k, sec) { if (G.slowT <= 0 || k <= G.slowK) { G.slowK = k; G.slowT = Math.max(G.slowT, sec); } }

function finish(cause) { // 一局結束：結算、存檔、解鎖
  const s = G.sim, d = save.d, score = Math.floor(s.score), before = SKINS.map((k) => save.has(k)), zen = G.mode === 'zen', cell = s.cell; G.over = true; G.state = 'over'; G.deadAt = performance.now(); G.teach = null; ui.teach('');
  const run = { ...G.meta, ticks: s.tick, toggles: G.rec.toggles }; let stamp = '', rival = '';
  if (!zen) {
    d.runs++; d.total.dust += s.stats.dust; d.total.graze += s.stats.grazes; d.total.nova += s.stats.novas; d.total.mult = Math.max(d.total.mult, s.topMult);
    if (G.mode === 'daily' && score > d.daily.best) { d.daily.best = score; d.daily.code = encode(run); if (G.ghost) stamp = t('newBest'); }
    if (score > d.best) { if (d.best > 0) stamp = t('newBest'); d.best = score; d.bestCell = cell; }
    if (G.duel && G.duel.score !== undefined) { const gap = G.duel.score - score; if (gap < 0) stamp = t('beat'); else rival = t('beaten', { n: num(gap) }); }
  }
  save.write(); const unlocked = SKINS.filter((k, i) => !before[i] && save.has(k));
  G.run = { run, cause, score, cell, stats: { ...s.stats }, path: G.path.concat([[s.maxX / CELL, clampY(s.y)]]), stamp, rival, unlocked, seed: G.meta.seed }; music.nova = false; music.want = 0;
  setTimeout(() => { if (G.state === 'over' && G.sim === s) { $('hud').hidden = true; $('toast').classList.remove('on'); ui.results(G.run); if (audio.live) audio.filter(5200, 1.6); } }, zen ? 60 : 700);
}
const clampY = (y) => Math.max(-1.1, Math.min(1.1, y / H));

// ================================================================ 輸入
function wake() { const cold = !audio.live; if (audio.unlock() && cold) tune(); }
function press(src) {
  wake(); G.src = src === 'pointer' ? ui.pointer : src; if (document.querySelector('dialog[open]')) { if (src === 'pad' && G.paused) pause(false); return; }
  if (G.state === 'title') { const s = src === 'pointer' && ui.lastXY ? ui.dialAt(...ui.lastXY) : -1; if (s >= 0 && ui.open(s) && save.d.start !== s * 7) { input.swallow(); ui.pickStart(s); return; } start('free'); }
  else if (G.state === 'over' && !$('over').hidden && performance.now() - G.deadAt > 950) again();
  else if (G.state === 'over') input.swallow();
}
function again() { sfx.tap(); if (G.mode === 'duel') start('duel', G.duel); else start(G.mode); }
function menu() { if (G.state === 'play' && !G.over) pause(!G.paused); else if (G.state === 'over' && !$('over').hidden) toTitle(); }
function key(code, busy, e) {
  if (code === 'Escape' || code === 'KeyP') { if (G.state === 'play' && !G.over) { if (!G.paused) { e.preventDefault(); pause(true); } else if (code === 'KeyP') pause(false); } else if (code === 'Escape' && G.state === 'over' && !busy) toTitle(); return; }
  if (code === 'KeyM') { S.mute = !S.mute; save.write(); audio.setVolume('master', S.mute ? 0 : 0.8); ui.toast(t(S.mute ? 'muted' : 'unmuted'), 1200); return; }
  if (code === 'KeyR' && !document.querySelector('dialog[open]') && ((G.state === 'play' && G.sim.tick > 60) || (G.state === 'over' && !$('over').hidden))) again();
}

function bind() {
  addEventListener('pointerdown', (e) => { ui.lastXY = [e.clientX, e.clientY]; ui.pointer = e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'mouse'; wake(); }, true); for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, wake, true); // 觸控裝置要等手指放開，瀏覽器才准許出聲
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); audio.suspend(); } else audio.resume(); }); addEventListener('blur', () => { if (G.state === 'play') pause(true); });
  const on = (id, f) => $(id).addEventListener('click', f), tap = (f) => () => { sfx.tap(); f(); };
  on('go', () => start('free')); on('daily', () => start('daily')); on('zen', () => start('zen')); on('again', again); on('home', () => { sfx.back(); toTitle(); });
  on('opencodex', tap(() => ui.codex(sky))); on('openskins', tap(() => ui.skins())); on('opensettings', tap(settings)); on('pausesettings', tap(settings));
  on('langbtn', () => { i18n.lang = S.lang = i18n.lang === 'zh' ? 'en' : 'zh'; save.write(); sfx.tap(); scene.forgetSigns(); ui.text(); });
  on('pausebtn', () => pause(true)); on('resume', () => { sfx.tap(); pause(false); }); $('pause').addEventListener('cancel', (e) => { e.preventDefault(); pause(false); });
  on('restart', () => { $('pause').close(); G.paused = false; again(); }); on('quit', () => { $('pause').close(); G.paused = false; if (G.mode === 'zen') finish('end'); else { sfx.back(); toTitle(); } });
  on('useskin', () => { save.d.skin = ui.look; save.write(); sfx.open(); $('skins').close(); });
  ui.onStart = (s) => { demo(s); tune(); };
  // 設定
  $('setmusic').addEventListener('input', (e) => { S.music = +e.target.value; audio.setVolume('music', S.music); save.write(); }); $('setsfx').addEventListener('input', (e) => { S.sfx = +e.target.value; audio.setVolume('sfx', S.sfx); save.write(); }); $('setsfx').addEventListener('change', () => sfx.tap());
  $('setreduce').addEventListener('change', (e) => { S.reduce = e.target.checked; motion.off = reduced(); save.write(); });
  document.querySelectorAll('[name=speed]').forEach((r) => r.addEventListener('change', () => { S.speed = +r.value; save.write(); sfx.tap(); })); document.querySelectorAll('[name=gfx]').forEach((r) => r.addEventListener('change', () => { S.gfx = r.value; save.write(); location.reload(); }));
  // 分享
  on('share', share); on('copylink', async () => { const ok = await copy(G.link); const b = $('copylink').firstElementChild; b.textContent = t(ok ? 'copied' : 'copy'); sfx.tap(); setTimeout(() => { b.textContent = t('copy'); }, 1600); });
  on('saveimg', async () => { if (!G.card) return; const f = new File([G.card], 'gravity-string.jpg', { type: 'image/jpeg' }); if (phone && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text: `${shareText()} ${G.link}` }); } catch { /* 使用者取消 */ } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(G.card); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  on('accept', () => { $('duel').close(); start('duel', G.duel); }); addEventListener('hashchange', readDuel); readDuel();
}
function settings() { $('setmusic').value = S.music; $('setsfx').value = S.sfx; $('setreduce').checked = reduced(); for (const r of document.querySelectorAll('[name=speed]')) r.checked = +r.value === S.speed; for (const r of document.querySelectorAll('[name=gfx]')) r.checked = r.value === S.gfx; ui.show('settings'); }
const shareText = () => t('shareText', { n: mansion(G.run.cell), s: num(G.run.score) });
async function share() {
  sfx.tap(); G.link = link(G.run.run); G.card = null; $('card').hidden = true; $('saveimg').firstElementChild.textContent = t(phone && navigator.canShare ? 'sendImg' : 'saveImg'); ui.show('sharebox');
  const b = await card(G.run).catch(() => null); if (!b) return; G.card = b; const u = URL.createObjectURL(b), img = $('card'); img.onload = () => URL.revokeObjectURL(u); img.src = u; img.alt = shareText(); img.hidden = false;
}
function readDuel() { // 戰帖：成績由收到的人自己重新模擬算出來
  const m = /^#r=([\w-]+)$/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search); const run = decode(m[1]); if (!run) { ui.toast(t('challengeBad'), 5200); return; }
  const v = verify(run); run.score = v.score; run.cell = v.cell; G.duel = run; if (G.state !== 'title') toTitle(); $('dueltext').textContent = t('challengeText', { n: mansion(v.cell), s: num(v.score) }); ui.show('duel');
}

// ================================================================ 事件
function on(e) {
  const s = G.sim; scene.T = s.tick * DT; scene.handle(e); if (G.state === 'title') return;
  scene.cam.screen(e.ox ?? e.x, e.oy ?? e.y, P); const x = P.x, y = P.y, pan = (x - 0.5) * 1.2, plus = (k, p) => `${k} +${num(p)}`; if (audio.running) sfx.handle(e, s, pan); // 尚未准許出聲時不排隊，免得之後一次全部響起
  switch (e.type) {
    case 'graze': ui.pop(plus(t(e.q > 0.72 ? 'perfect' : 'graze'), e.pts), x, y, e.q > 0.72 ? 'hot' : ''); if (e.q > 0.55) slow(0.42, 0.10 * e.q); break;
    case 'bonus': ui.pop(plus(t('close'), e.pts), x, y, 'hot'); slow(0.4, 0.1); break;
    case 'guest': ui.pop(plus(t('guest'), e.pts), x, y, 'hot'); slow(0.5, 0.08); break;
    case 'smash': if (e.cause !== 'rock') { ui.pop(`+${num(e.pts)}`, x, y, 'hot'); slow(0.3, 0.07); } break;
    case 'whiff': ui.pop(`+${num(e.pts)}`, x, y); break;
    case 'mult': music.want = Math.min(8, e.m); break;
    case 'chainDrop': music.want = Math.min(8, e.m); break;
    case 'ready': ui.pop(t('ready'), x, y, 'cool'); break;
    case 'nova': music.nova = true; ui.pop(t('nova'), 0.5, 0.36, 'huge'); slow(0.16, 0.36); if (G.teach) ui.toast(t('tMeter'), 5200); break;
    case 'novaEnd': music.nova = false; break;
    case 'release': if (G.teach) G.teach.wait = 96; break;
    case 'dust': if (G.teach && G.teach.n >= 3 && !G.teach.tips.has('m') && s.meter < 1) { G.teach.tips.add('m'); ui.toast(t('tMeter'), 4200); } break;
    case 'cell': {
      const sec = sectorOf(e.cell); ui.accent(sec); music.to(sec); if (e.cell % 7 === 0 || e.cell % LAP === 28) slow(0.45, 0.35);
      const far = Math.min(28, e.cell); if (G.mode !== 'zen' && far > save.d.reach) { save.d.reach = far; save.write(); } const nx = sectorOf(e.cell + 2); R.lib.sector(nx).catch(() => {}); break;
    }
    case 'lap': ui.pop(plus(t('lap', { n: i18n.lang === 'zh' ? '一二三四五六七八九'[e.n - 1] || e.n : e.n }), e.pts), innerWidth > innerHeight ? 0.25 : 0.5, innerWidth > innerHeight ? 1.02 : 0.88, 'huge'); slow(0.3, 0.5); setTimeout(() => { if (G.sim === s && G.state === 'play') ui.toast(t('lapNote'), 3600); }, 1700); break;
    case 'die': slow(0.1, 0.62); finish(e.cause); break;
  }
}

/** 第一次飛行：只靠放慢時間教「按住」與「放開」，不改變物理 */
function lesson() {
  const T = G.teach, s = G.sim; if (!T || s.dead || G.state !== 'play') return;
  if (T.wait > 0 && --T.wait === 0 && !s.tp) { T.n++; if (T.n === 3) { save.d.taught = true; save.write(); ui.teach(''); ui.toast(t('tNice'), 1500); setTimeout(() => { if (G.teach === T && !T.tips.has('g')) { T.tips.add('g'); ui.toast(t('tGraze'), 4200); } }, 2600); } }
  if (T.n >= 3) { G.hint = 0; ui.teach(''); return; }
  if (!s.tp) { T.good = false; const near = s.target && s.nova === 0 && s.target.x > s.x - 60; G.hint = near ? 1 : 0.3; if (near && !s.hold) { ui.teach(t(G.src === 'key' ? 'tHoldKey' : G.src === 'touch' ? 'tHoldTouch' : G.src === 'pad' ? 'tHold' : 'tHoldMouse')); slow(0.2, 0.05); } else ui.teach(''); return; }
  G.hint = 0; if (s.tick % 4 === 0) { const c = s.clone(), x0 = c.x; for (let i = 0; i < 100 && !c.dead; i++) c.step(false); T.good = !c.dead && s.tacc > 0.35 && c.x - x0 > 190 && Math.abs(c.y) < H - 20 && c.nova === s.nova; }
  if (T.good) { ui.teach(t('tRelease')); slow(0.2, 0.05); } else ui.teach('');
}

// ================================================================ 主迴圈
function step() {
  const s = G.sim;
  if (G.state === 'title') { if (G.player.done) { demo(G.demo); return false; } G.player.step(); }
  else {
    const h = input.hold || input.tap; input.tap = false; G.rec.push(s.tick, h); s.step(h);
    if (G.ghost) { G.ghost.step(); scene.ghostTrail.push(G.ghost.sim.tick, G.ghost.sim.x, G.ghost.sim.y); }
    if (s.tick % 18 === 0) G.path.push([s.x / CELL, clampY(s.y)]); lesson();
  }
  scene.track(s); if (s.ev.length) { const ev = s.ev; s.ev = []; for (const e of ev) on(e); }
  return !s.dead;
}

function frame(now) {
  if (G.state === 'lost') return; requestAnimationFrame(frame);
  const ms = now - G.last, rdt = Math.min(0.05, Math.max(0, ms / 1000)); G.last = now; if (document.hidden) return; R.adapt(ms); input.poll();
  if (!G.paused && !document.querySelector('dialog[open]')) { if (G.slowT > 0) G.slowT -= rdt; }
  const goal = G.slowT > 0 ? G.slowK : 1; G.ts += (goal - G.ts) * (1 - Math.exp(-rdt / (goal < G.ts ? 0.014 : 0.11)));
  const dt = G.paused ? 0 : rdt * G.ts * (G.state === 'play' ? S.speed : 1); G.time += dt; G.acc += dt; let n = 0; while (G.acc >= DT && n++ < 16) { G.acc -= DT; if (!step()) { G.acc = 0; break; } } if (n > 16) G.acc = 0;
  const s = G.sim, play = G.state === 'play', title = G.state === 'title';
  const dim = title ? 0.74 : G.state === 'over' && !$('over').hidden ? 0.6 : 1; G.expo += (dim - G.expo) * (1 - Math.exp(-rdt / 0.35)); G.grey += ((G.state === 'over' && s.dead ? 0.72 : 0) - G.grey) * (1 - Math.exp(-rdt / 0.4));
  G.signK += ((play && !(G.teach && G.teach.n < 3) ? 1 : 0) - G.signK) * (1 - Math.exp(-rdt / 0.22));
  G.near = scene.frame({ a: s.dead ? 1 : G.acc / DT, dt: dt || 0.0001, real: G.paused ? 0 : rdt, time: G.time, skin: SKINS[save.d.skin] || SKINS[0], beat: music.pulse(), hint: play ? G.hint : 0, noAim: title, aim: !title, ghost: G.ghost && play ? G.ghost.sim : null, bestX: 0, grey: G.grey, expo: G.expo, reduce: reduced(), noVoid: title, signK: G.signK });
  music.tick(); if (audio.live) sfx.frame({ on: play && !G.paused && !s.dead, tied: !!s.tp, charge: s.tp ? Math.min(1, Math.max(0, (s.tacc - 0.4) / 1.6)) : 0, speed: s.sp / s.diff.cruise, near: s.zen ? 0 : G.near });
  if (play) ui.hud(s, rival());
}
function rival() { if (!G.ghost || G.ghost.done) return ''; const d = Math.round((G.sim.x - G.ghost.sim.x) / 10); return Math.abs(d) < 4 ? '' : t(d > 0 ? 'ahead' : 'behind', { n: Math.abs(d) }); }

globalThis.__gs = { G, save, audio, music, start, get scene() { return scene; }, get R() { return R; }, get input() { return input; } }; // 給自動化測試用
boot();
