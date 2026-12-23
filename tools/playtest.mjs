// 難度調校：讓不同程度的機器人平行玩很多局，統計能飛多久、怎麼死。
// 用法：node tools/playtest.mjs [每級局數=12] [單局上限秒數=90] [起始宿=0] [時間預算秒=45]
// 預算用完就不再開新局，但已開始的會打完，所以統計不會偏向短命的局。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Sim } from '../src/core/sim.js';
import { Bot, play } from '../src/core/bot.js';

const LEVELS = {
  新手: { jitter: 0.1, lapse: 0.2 }, 一般: { jitter: 0.06, lapse: 0.08 }, 熟練: { jitter: 0.032, lapse: 0.03 }, 高手: { jitter: 0.014, lapse: 0.005 }, 完美: { jitter: 0, lapse: 0 },
};

if (!isMainThread) {
  parentPort.on('message', (job) => {
    const r = play(new Sim({ seed: job.seed, startCell: workerData.start }), new Bot({ ...LEVELS[job.level], seed: job.seed }), 120 * workerData.limit);
    parentPort.postMessage({ ...job, ...r, toggles: r.toggles.length });
  });
} else {
  const n = +(process.argv[2] || 12), limit = +(process.argv[3] || 90), start = +(process.argv[4] || 0), budget = +(process.argv[5] || 45);
  const jobs = Array.from({ length: n }, (_, i) => Object.keys(LEVELS).map((level) => ({ level, seed: `t${i}` }))).flat().reverse();
  const out = [], t0 = performance.now(); let live = 0;
  const workers = Array.from({ length: Math.max(1, availableParallelism() - 3) }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { limit, start } }));
  await new Promise((done) => workers.forEach((w) => {
    const next = () => { const j = performance.now() - t0 < budget * 1000 ? jobs.pop() : null; if (j) { live++; w.postMessage(j); } else if (!live) done(); };
    w.on('message', (r) => { live--; out.push(r); next(); }); next();
  }));
  workers.forEach((w) => w.terminate());
  const q = (a, p) => a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
  for (const level of Object.keys(LEVELS)) {
    const r = out.filter((o) => o.level === level), s = r.map((o) => o.ticks / 120), causes = {};
    r.forEach((o) => { causes[o.cause || '未死'] = (causes[o.cause || '未死'] || 0) + 1; });
    const avg = (f) => (r.reduce((a, o) => a + f(o), 0) / r.length);
    console.log(`${level}  秒數 P25/50/75 ${q(s, 0.25).toFixed(0)}/${q(s, 0.5).toFixed(0)}/${q(s, 0.75).toFixed(0)}  到達第 ${q(r.map((o) => o.cell - start + 1), 0.5)} 宿(最遠 ${q(r.map((o) => o.cell - start + 1), 1)})  中位分 ${q(r.map((o) => o.score), 0.5)}  按/秒 ${avg((o) => o.toggles / 2 / (o.ticks / 120)).toFixed(2)}  擦邊 ${avg((o) => o.stats.grazes).toFixed(1)} 超新星 ${avg((o) => o.stats.novas).toFixed(1)}  死因 ${JSON.stringify(causes)}`);
  }
  console.log(`共 ${out.length} 局（未開 ${jobs.length}），耗時 ${((performance.now() - t0) / 1000).toFixed(0)} 秒`);
}
