// 把 src/main.js 會用到的所有模組寫進 index.html 的 modulepreload，瀏覽器就能一次抓齊。
// node tools/preload.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, posix } from 'node:path';

const root = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, root), 'utf8');
export function graph(entry = 'src/main.js') {
  const seen = new Set(), walk = (f) => { if (seen.has(f)) return; seen.add(f); for (const m of read(f).matchAll(/^import\s[^'"]*['"](\.[^'"]+)['"]/gm)) walk(posix.normalize(posix.join(dirname(f), m[1]))); };
  walk(entry); seen.delete(entry); return [...seen].sort();
}
export const block = () => graph().map((f) => `<link rel="modulepreload" href="${f}">`).join('\n');
const MARK = /<!-- modules -->[\s\S]*?<!-- \/modules -->/;
if (process.argv[1]?.endsWith('preload.mjs')) { const html = read('index.html'); writeFileSync(new URL('index.html', root), html.replace(MARK, `<!-- modules -->\n${block()}\n<!-- /modules -->`)); console.log(graph().length, '個模組'); }
