import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Music } from '../src/audio/music.js';
import { Sfx } from '../src/audio/sfx.js';
import { SCORES, PENTA, VOICING, degree } from '../src/audio/scores.js';

const index = JSON.parse(readFileSync(new URL('../assets/audio.json', import.meta.url)));
const groups = new Set(index.map((i) => i.g)), names = new Set(index.map((i) => i.n));
const pc = (m) => ((m % 12) + 12) % 12;

function fake() {
  const log = [], bad = [];
  return { log, bad, live: true, now: 0, music: {}, sfx: {}, revIn: {}, setDelay() {}, duck() {}, filter() {}, whoosh() {}, thump() {},
    note(g, m, o = {}) { if (!groups.has(g)) bad.push(`沒有樂器 ${g}`); if (!Number.isInteger(m) || !PENTA.includes(pc(m))) bad.push(`${g} 走音 ${m}`); if (!(o.gain > 0) || (o.t !== undefined && !Number.isFinite(o.t))) bad.push(`${g} 參數錯誤`); log.push([g, m]); },
    hit(n, o = {}) { if (!names.has(n)) bad.push(`沒有音色 ${n}`); if (!(o.gain > 0)) bad.push(`${n} 音量錯誤`); log.push([n, 0]); } };
}

test('五個星域、所有強度：每個音都在五聲音階內，層次隨強度增加', () => {
  SCORES.forEach((s, k) => {
    let last = 0;
    assert.equal(s.melody.length, 8); assert.equal(s.roots.length, 8); for (const [, , p] of s.drums) assert.equal(p.length, 16);
    for (const r of s.roots) assert.ok(VOICING[r % 12], '缺少和聲');
    for (const lv of [0, 2, 4, 6, 8]) {
      const e = fake(), m = new Music(e); m.ahead = 45; m.start(k, lv); m.nova = lv === 8; m.tick();
      assert.deepEqual(e.bad, []); assert.ok(e.log.length > last, `${s.name} 強度 ${lv}`); last = e.log.length;
    }
  });
});

test('旋律每小節不重疊', () => {
  for (const s of SCORES) for (const bar of s.melody) { let end = 0; for (const [at, , len] of bar) { assert.ok(at >= end && at + len <= 16, s.name); end = at + len; } }
});

test('所有音效事件都有聲音，音高也合調', () => {
  const p = { r: 60 }, evs = [{ type: 'link', r: 90, p }, { type: 'link', r: 320, p }, { type: 'release', sling: 1, tight: 1, p }, { type: 'release', sling: 0, tight: 0, p }, { type: 'dust' }, { type: 'dust' }, { type: 'graze', q: 0.9 }, { type: 'whiff' }, { type: 'bonus' }, { type: 'guest' }, { type: 'mult', m: 4 }, { type: 'chainDrop' }, { type: 'ready' }, { type: 'nova' }, { type: 'novaEnd' }, { type: 'crack', p }, { type: 'burst', p }, { type: 'smash', cause: 'rock' }, { type: 'edge', side: 1 }, { type: 'edgeSnap', side: -1 }, { type: 'miss' }, { type: 'cell', cell: 7 }, { type: 'cell', cell: 8 }, { type: 'lap', n: 1, pts: 5000 }, { type: 'bounce' }, { type: 'die' }];
  for (let k = 0; k < 5; k++) {
    const e = fake(), m = new Music(e); m.sector = k; const s = new Sfx(e, m);
    for (const ev of evs) { const n = e.log.length; s.handle(ev, null); assert.ok(e.log.length > n, `${ev.type} 沒有聲音`); }
    s.tap(); s.back(); s.open(); s.record(); s.tally(3); assert.deepEqual(e.bad, []);
  }
  assert.equal(pc(degree(63, 5)), 3);
});
