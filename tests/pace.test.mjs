import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace } from '../src/render/pace.js';

/** 模擬一台裝置跑 sec 秒：cost(scale, msaa, 秒) 回傳一幀的毫秒數 */
function drive(p, sec, cost, from = 0) { let t = from; const log = []; while (t < from + sec) { const ms = cost(p.scale, p.msaa, t); t += ms / 1000; if (p.push(ms)) log.push([+t.toFixed(1), p.scale]); } return log; }
const vsync = (ms, hz = 60) => Math.ceil(ms / (1000 / hz) - 1e-6) * (1000 / hz);
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('畫質調節：跑得動的裝置一直用最高畫質，載入時的停頓不影響', () => {
  for (const hz of [50, 60, 75, 120, 144]) { const p = new Pace(true); assert.deepEqual(drive(p, 60, (s, m, t) => (t < 4 && rnd() < 0.06 ? 120 : 1000 / hz) + rnd() * 0.4), [], `${hz} Hz`); assert.equal(p.scale, 1); assert.ok(p.msaa); }
});

test('畫質調節：顯示晶片不夠快時，幾秒內降到跑得順的解析度', () => {
  const p = new Pace(true), log = drive(p, 30, (s, m) => vsync(3 + 26 * s * s)); // 滿解析度只有 30 幀
  assert.ok(p.scale < 1 && p.scale >= 0.5, `scale ${p.scale}`); assert.ok(vsync(3 + 26 * p.scale ** 2) < 17); assert.ok(log[0][0] < 1.5);
});

test('畫質調節：非常慢的裝置也會反應，而且不會誤判成系統鎖幀', () => {
  for (const full of [70, 110, 260, 600]) {
    const cost = (s, m) => full * s * s * (m ? 1 : 0.7) + 8, p = new Pace(true); drive(p, 25, cost);
    assert.equal(p.scale, 0.5, `${full} ms`); assert.equal(p.msaa, false); assert.ok(cost(p.scale, p.msaa) < full * 0.4);
  }
});

test('畫質調節：省電模式鎖在 30 幀時維持最高畫質；之後真的變慢仍會再調降', () => {
  const p = new Pace(false); drive(p, 20, () => 33.3); assert.equal(p.scale, 1);
  drive(p, 12, (s) => vsync(8 + 70 * s * s, 30), 20); assert.ok(p.scale < 1, `scale ${p.scale}`);
});

test('畫質調節：暫時變慢後會慢慢升回來，但不會來回跳動', () => {
  const p = new Pace(true); drive(p, 2.4, () => 30); assert.ok(p.scale < 1); drive(p, 60, () => 16.7, 2.4); assert.equal(p.scale, 1);
  const q = new Pace(true), log = drive(q, 300, (s) => vsync(2 + 18 * s * s)); assert.ok(log.length <= 4, `${log.length} 次`); assert.equal(q.scale, 0.875);
});

test('畫質調節：切換分頁的長停頓不算', () => { const p = new Pace(true); for (let i = 0; i < 200; i++) assert.equal(p.push(i % 7 ? 16.7 : 5000), false); });
