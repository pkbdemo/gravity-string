import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/core/sim.js';
import { Bot } from '../src/core/bot.js';
import { Recorder, encode, decode, verify } from '../src/core/replay.js';

test('重播與分享碼：重新模擬得到完全相同的結果', () => {
  for (const [seed, start] of [['replay', 0], ['2026-12-24', 0], ['late', 14]]) {
    const sim = new Sim({ seed, startCell: start }), bot = new Bot({ jitter: 0.05, lapse: 0.05, seed }), rec = new Recorder();
    while (!sim.dead && sim.tick < 120 * 14) { const h = bot.act(sim); rec.push(sim.tick, h); sim.step(h); }
    const run = { seed, start, skin: 3, gift: false, daily: seed.includes('-'), ticks: sim.tick, toggles: rec.toggles };
    const back = decode(encode(run));
    assert.deepEqual(back, run);
    const v = verify(back);
    assert.equal(v.score, Math.floor(sim.score)); assert.equal(v.x, sim.maxX); assert.deepEqual(v.stats, sim.stats);
  }
});

test('壞掉或被竄改的分享碼會被拒絕', () => {
  const code = encode({ seed: 'abc', start: 0, skin: 0, gift: false, daily: false, ticks: 500, toggles: [10, 20, 30] });
  assert.ok(decode(code));
  for (let i = 0; i < code.length; i++) { const c = code[i] === 'A' ? 'B' : 'A'; assert.equal(decode(code.slice(0, i) + c + code.slice(i + 1)), null); }
  for (const bad of ['', 'x', '<script>alert(1)</script>', 'A'.repeat(50), null, undefined, 'AQAAAA']) assert.equal(decode(bad), null);
});
