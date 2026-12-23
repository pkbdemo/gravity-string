import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), BASE = 'https://example.test/game/';

/** 用假的網路與快取執行真正的 sw.js */
function boot() {
  const stores = new Map(), on = {}, net = { up: true, body: (u) => `net:${u}`, hits: [] };
  const url = (r) => (typeof r === 'string' ? r : r.url);
  const caches = { keys: async () => [...stores.keys()], delete: async (k) => stores.delete(k), open: async (k) => { if (!stores.has(k)) stores.set(k, new Map()); const m = stores.get(k); return { match: async (r) => m.get(url(r))?.clone(), put: async (r, res) => { m.set(url(r), res); }, keys: async () => [...m.keys()] }; } };
  const fetch = async (r) => { net.hits.push(url(r)); if (!net.up) throw new TypeError('offline'); const res = new Response(net.body(url(r))); Object.defineProperty(res, 'type', { value: 'basic' }); return res; };
  const self = { addEventListener: (n, f) => { on[n] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  vm.runInNewContext(code, { self, caches, fetch, URL, Request, Response, location: new URL(`${BASE}sw.js`), console });
  const get = async (path, mode = 'cors') => { let out = null; const jobs = [], r = { url: new URL(path, BASE).href, method: 'GET', mode, headers: new Headers() }; on.fetch({ request: r, respondWith: (p) => { out = p; }, waitUntil: (p) => jobs.push(p) }); if (!out) return null; const text = await (await out).text(); await Promise.all(jobs); return text; };
  return { on, net, stores, get };
}

test('離線快取：來過一次之後，斷線仍能開啟遊戲', async () => {
  const s = boot(); await s.get('./?from=home', 'navigate'); await s.get('src/main.js'); await s.get('assets/sky.bin'); s.net.up = false;
  assert.equal(await s.get('./', 'navigate'), `net:${BASE}?from=home`); assert.equal(await s.get('./#r=abc', 'navigate'), `net:${BASE}?from=home`); assert.equal(await s.get('src/main.js'), `net:${BASE}src/main.js`); assert.equal(await s.get('assets/sky.bin'), `net:${BASE}assets/sky.bin`); await assert.rejects(s.get('src/none.js'));
});

test('離線快取：連線時程式碼一定是最新版，素材先用快取再於背景更新', async () => {
  const s = boot(); await s.get('src/main.js'); await s.get('assets/a.webp'); s.net.body = () => 'v2';
  assert.equal(await s.get('src/main.js'), 'v2'); assert.equal(await s.get('assets/a.webp'), `net:${BASE}assets/a.webp`); assert.equal(await s.get('assets/a.webp'), 'v2');
});

test('離線快取：不碰其他網站的請求，並清掉舊版快取', async () => {
  const s = boot(); assert.equal(await s.get('https://other.test/x.js'), null); s.stores.set('gravity-string-v0', new Map()); let job; s.on.activate({ waitUntil: (p) => { job = p; } }); await job; assert.ok(!s.stores.has('gravity-string-v0'));
  assert.equal(/CACHE = '([^']+)'/.exec(code)[1], /CACHE = '([^']+)'/.exec(readFileSync(new URL('../src/offline.js', import.meta.url), 'utf8'))[1]);
});
