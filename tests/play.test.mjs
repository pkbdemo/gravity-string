import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/core/sim.js';
import { CELL } from '../src/core/world.js';
import { Bot, play } from '../src/core/bot.js';

test('超新星護佑：充滿時撞擊不會死，而是引爆', () => {
  let ok = 0;
  for (let i = 0; i < 40 && ok < 5; i++) {
    const s = new Sim({ seed: 'gift' + i, gift: true });
    while (!s.dead && s.tick < 3000) { s.step(false); if (s.ev.some((e) => e.type === 'nova')) { ok++; assert.ok(s.nova > 0 && !s.dead && s.meter === 0); break; } s.ev.length = 0; }
  }
  assert.ok(ok >= 5);
});

test('完美駕駛能連續飛過開頭的星圖', () => {
  let alive = 0;
  for (const seed of ['p1', 'p2', 'p3', 'p4']) if (!play(new Sim({ seed }), new Bot(), 120 * 16).cause) alive++;
  assert.ok(alive >= 4, `只有 ${alive}/4`);
});

test('從起點飛滿 29 站才算巡天一周', () => {
  const laps = (start) => { const s = new Sim({ seed: 'lap', startCell: start, zen: true }), got = []; for (let c = start + 1; c <= start + 60; c++) { s.maxX = c * CELL - 1; s.x = c * CELL + 1; s.y = 0; s.vx = 400; s.vy = 0; s.tp = null; s.step(false); for (const e of s.ev) if (e.type === 'lap') got.push([c - start, e.n, e.pts]); s.ev = []; } return got; };
  for (const start of [0, 21]) assert.deepEqual(laps(start), [[29, 1, 5000], [58, 2, 10000]]);
});
