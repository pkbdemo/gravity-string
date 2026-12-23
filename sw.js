// 離線支援：程式碼先向網路要最新版，斷線才用快取；大型素材先用快取，加快下次開啟。

const CACHE = 'gravity-string-v1';
const HEAVY = /\/assets\//;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));

self.addEventListener('fetch', (e) => {
  const r = e.request, url = new URL(r.url); if (r.method !== 'GET' || url.origin !== location.origin || r.headers.has('range')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), key = r.mode === 'navigate' ? new Request(new URL('./', location.href)) : r;
    const fresh = async () => { const res = await fetch(r); if (res.ok && res.type === 'basic') e.waitUntil(cache.put(key, res.clone()).catch(() => {})); return res; }; // 邊存邊給，音樂才能邊下載邊播
    if (HEAVY.test(url.pathname)) { const hit = await cache.match(key); if (hit) { e.waitUntil(fresh().catch(() => {})); return hit; } return fresh(); }
    try { return await fresh(); } catch (err) { const hit = await cache.match(key); if (hit) return hit; throw err; }
  })());
});
