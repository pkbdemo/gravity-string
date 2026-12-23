// 離線支援：註冊 service worker，並把這次用過的檔案補進快取，第一次造訪之後就能離線玩。
// 快取名稱要和 sw.js 一致。

const CACHE = 'gravity-string-v1';

export async function keep() {
  if (!('serviceWorker' in navigator) || !('caches' in globalThis)) return 0;
  await navigator.serviceWorker.register('sw.js'); const cache = await caches.open(CACHE), here = new URL('./', location.href);
  const used = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === here.origin && u.pathname.startsWith(here.pathname) && !/\/sw\.js$/.test(u.pathname));
  let n = 0; for (const u of new Set([here.href, ...used.map((u) => u.href)])) { if (!(await cache.match(u))) { await cache.add(new Request(u, { cache: 'force-cache' })).catch(() => {}); n++; } } // 直接取瀏覽器剛下載的那份，不會重複用流量
  return n;
}
