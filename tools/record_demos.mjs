// 錄製標題畫面用的示範飛行：每個星域各挑一段機器人飛得又遠又漂亮的紀錄。
// node tools/record_demos.mjs  → src/data/demos.js
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Sim } from '../src/core/sim.js';
import { Bot, play } from '../src/core/bot.js';
import { encode, decode, verify } from '../src/core/replay.js';

const SEC = 42;
if (isMainThread) {
  const jobs = [], best = {}; for (let k = 0; k < 6; k++) for (const start of [0, 7, 14, 21, 26]) jobs.push({ seed: `demo${k}`, start });
  let live = 0, i = 0; const n = Math.min(8, cpus().length - 2);
  const done = () => { const out = [0, 7, 14, 21, 26].map((s) => { if (!best[s]) throw new Error('沒有合格的示範：' + s); return best[s].code; }); writeFileSync(new URL('../src/data/demos.js', import.meta.url), `// 由 tools/record_demos.mjs 產生：標題畫面背景的示範飛行（種子 + 按放時間點）\nexport const DEMOS = ${JSON.stringify(out, null, 2)};\n`); for (const s in best) console.log(s, best[s].seed, Math.round(best[s].fun), 'score', best[s].score, 'chars', best[s].code.length); };
  for (let k = 0; k < n; k++) { live++; const w = new Worker(new URL(import.meta.url)); const next = () => { if (i < jobs.length) w.postMessage(jobs[i++]); else { w.terminate(); if (--live === 0) done(); } }; w.on('message', (r) => { if (r.code && (!best[r.start] || r.fun > best[r.start].fun)) best[r.start] = r; next(); }); next(); }
} else {
  parentPort.on('message', ({ seed, start }) => {
    const r = play(new Sim({ seed, startCell: start }), new Bot(), 120 * SEC); if (r.cause) { parentPort.postMessage({ start }); return; }
    const code = encode({ seed, start, skin: 0, gift: false, daily: false, ticks: 120 * SEC, toggles: r.toggles }), v = verify(decode(code));
    if (v.cause || v.score !== Math.floor(r.score)) throw new Error('重播結果不符');
    parentPort.postMessage({ start, seed, code, score: v.score, fun: v.stats.grazes * 6 + v.stats.links + v.stats.dust * 0.2 + v.stats.guests * 5 + v.x / 2000 });
  });
}
