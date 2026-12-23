import test from 'node:test';
import assert from 'node:assert/strict';
import { LAP } from '../src/core/world.js';
import { Sim } from '../src/core/sim.js';
import { Rng } from '../src/core/rng.js';

test('亂按不會產生異常速度或 NaN', () => {
  for (let i = 0; i < 240; i++) {
    const g = new Rng('v' + i), s = new Sim({ seed: 'v' + i, startCell: i % LAP, gift: i % 2 === 0, zen: i % 5 === 0 });
    let h = false, n = 0;
    while (!s.dead && s.tick < 1800) {
      if (n-- <= 0) { h = !h; n = g.int(4, h ? 150 : 70); }
      s.step(h); s.ev.length = 0;
      const v = Math.hypot(s.vx, s.vy);
      assert.ok(v < s.diff.cruise * 2.6 && Number.isFinite(s.x + s.y + s.score), `run ${i} v=${v}`);
    }
  }
});
