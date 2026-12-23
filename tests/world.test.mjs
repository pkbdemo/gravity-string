import test from 'node:test';
import assert from 'node:assert/strict';
import { dsin, dcos, datan2, dexp } from '../src/core/dmath.js';
import { World, CELL, H, LAP, HOLE, WARMUP, bodyPos } from '../src/core/world.js';
import { RC } from '../src/core/sim.js';

test('決定性數學與標準函式一致', () => {
  for (let i = -4000; i <= 4000; i++) {
    const a = i * 0.0173;
    assert.ok(Math.abs(dsin(a) - Math.sin(a)) < 1e-8);
    assert.ok(Math.abs(dcos(a) - Math.cos(a)) < 1e-8);
    assert.ok(Math.abs(dexp(a / 10) / Math.exp(a / 10) - 1) < 1e-10);
    const y = Math.sin(i), x = Math.cos(i * 1.7);
    assert.ok(Math.abs(datan2(y, x) - Math.atan2(y, x)) < 1e-9);
  }
});

test('同一個種子永遠是同一張星圖，且與生成時機無關', () => {
  const a = new World('same'), b = new World('same');
  a.ensure(60000); for (let x = 0; x <= 60000; x += 700) b.ensure(x);
  assert.equal(JSON.stringify(a.segs.slice(0, 120).map((s) => [s.planets, s.rocks, s.dust, s.beams, s.guests])), JSON.stringify(b.segs.slice(0, 120).map((s) => [s.planets, s.rocks, s.dust, s.beams, s.guests])));
  assert.notEqual(JSON.stringify(new World('x').segs[0].a), JSON.stringify(new World('y').segs[0].a));
});

test('星圖公平：星球不重疊、不出界，理想航線不穿過任何星球', () => {
  for (let k = 0; k < 24; k++) {
    const w = new World('fair' + k); w.ensure(CELL * LAP);
    for (let i = 1; i < w.segs.length - 1; i++) {
      const here = w.segs[i].planets, near = [...w.segs[i - 1].planets, ...here];
      for (const p of here) {
        assert.ok(Math.abs(p.y) + p.r < H + 45, `出界 ${p.y} ${p.r}`);
        for (const q of near) if (q !== p && !(p.orb && q.orb)) {
          const pr = p.r + (p.orb ? p.orb.R : 0), qr = q.r + (q.orb ? q.orb.R : 0);
          assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > pr + qr + RC * 2 + 8, `星球太近 seed ${k} seg ${i}`);
        }
      }
      const s = w.segs[i].path;
      if (s) for (const p of near) if (!p.orb) for (let t = 0; t <= 1; t += 0.05) {
        assert.ok(Math.hypot(s.x1 + (s.x2 - s.x1) * t - p.x, s.y1 + (s.y2 - s.y1) * t - p.y) > p.r + RC, '航線被擋住');
      }
    }
  }
});

test('雙星互繞時不會撞在一起', () => {
  const w = new World('twins'); w.ensure(CELL * 8); let n = 0;
  for (const s of w.segs) if (s.planets[1] && s.planets[0].orb) {
    n++; const a = bodyPos(s.planets[0], 3.3, {}), b = bodyPos(s.planets[1], 3.3, {});
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > s.planets[0].r + s.planets[1].r + 20);
  }
  assert.ok(n > 0);
});

test('黑洞出現在玄武，火弦出現在朱雀', () => {
  const w = new World('sectors'); w.ensure(CELL * 28);
  const at = (f) => new Set(w.segs.filter(f).map((s) => Math.floor(s.a.x / CELL / 7)));
  assert.ok(at((s) => s.planets.some((p) => p.kind === HOLE)).has(1));
  assert.ok(at((s) => s.beams.length).has(3)); assert.ok(!at((s) => s.beams.length).has(0));
});

test('從後段星域起飛：暖身段沒有黑洞、火弦與小行星', () => {
  for (const start of [7, 14, 21, 28]) for (let i = 0; i < 40; i++) {
    const w = new World(`warm${i}`, start); w.ensure(start * CELL + 6000);
    for (const s of w.segs) {
      if (s.a.x >= start * CELL + WARMUP) break;
      assert.equal(s.beams.length + s.rocks.length + s.planets.filter((p) => p.kind === HOLE).length, 0);
    }
  }
});
