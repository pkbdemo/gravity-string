import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MANSIONS } from '../src/data/mansions.js';
import { ANIMALS, CODEX, fullName } from '../src/data/codex.js';
import { DEMOS } from '../src/data/demos.js';
import { SKINS } from '../src/data/skins.js';
import { decode, verify } from '../src/core/replay.js';
import { Save } from '../src/save.js';
import { i18n, mansion, t } from '../src/ui/i18n.js';
import { angle, hitSector } from '../src/ui/dial.js';

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const bare = (f) => src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1'); // 去掉註解

test('中英文字串一一對應，程式用到的鍵都存在', () => {
  const text = src('src/ui/i18n.js'), block = (n) => new Set([...text.match(new RegExp(`const ${n} = \\{([\\s\\S]*?)\\n\\};`))[1].matchAll(/(?:^|[,{]|\s)(\w+): '/g)].map((m) => m[1]));
  const zh = block('zh'), en = block('en'); assert.deepEqual([...zh].filter((k) => !en.has(k)), []); assert.deepEqual([...en].filter((k) => !zh.has(k)), []);
  const used = [...src('index.html').matchAll(/data-t="(\w+)"/g), ...(src('src/main.js') + src('src/ui/ui.js') + src('src/ui/share.js')).matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]);
  for (const k of new Set(used)) assert.ok(zh.has(k), `缺少字串 ${k}`);
  for (const c of ['planet', 'hole', 'rock', 'beam', 'void', 'lost']) assert.ok(zh.has(c) && zh.has(`tip${c}`), c);
  for (const s of SKINS) if (s.need) assert.ok(zh.has(`need${s.need.type}`), s.id);
});

test('字型涵蓋介面用到的所有中文字', () => {
  const used = new Set(['src/ui/i18n.js', 'src/ui/sign.js', 'src/ui/ui.js', 'src/data/mansions.js', 'src/data/codex.js', 'src/data/skins.js', 'index.html'].flatMap((f) => [...bare(f)].filter((c) => c >= '\u4e00' && c <= '\u9fff')));
  const list = new Set(src('assets/fonts/chars.txt')); assert.deepEqual([...used].filter((c) => !list.has(c)), [], '請重新執行 tools/build_fonts.py');
});

test('星宿資料完整', () => {
  assert.equal(MANSIONS.length, 29); assert.equal(CODEX.length, 29); assert.equal(ANIMALS.length, 29); for (const c of CODEX) assert.ok(c[0].length > 8 && c[1].length > 20);
  assert.equal(fullName(0), '角木蛟'); assert.equal(fullName(3), '房日兔'); assert.equal(fullName(19), '觜火猴'); assert.equal(fullName(27), '軫水蚓');
  i18n.lang = 'zh'; assert.equal(mansion(28), '紫微垣'); assert.equal(mansion(29), '角宿'); i18n.lang = 'en'; assert.equal(mansion(20), 'Three Stars'); assert.equal(t('needmult', { n: 6 }), 'Build a ×6 chain in one flight'); i18n.lang = 'zh';
});

test('標題畫面的示範飛行：分享碼有效，而且全程沒有墜毀', () => {
  assert.equal(DEMOS.length, 5); for (const d of DEMOS) { const run = decode(d); assert.ok(run); const v = verify(run); assert.equal(v.cause, null); assert.ok(v.score > 5000); }
});

test('星盤點擊區：四象各佔一方', () => {
  const at = (cell, r = 0.75) => hitSector(500 + Math.cos(angle(cell)) * 500 * r, 500 + Math.sin(angle(cell)) * 500 * r, 1000);
  assert.deepEqual([3, 10, 17, 24].map((c) => at(c)), [0, 1, 2, 3]); assert.equal(at(3, 0.2), -1); assert.equal(at(3, 1.2), -1);
});

test('存檔：損壞或被亂改的資料不會讓遊戲壞掉', () => {
  const bag = {}; globalThis.localStorage = { getItem: (k) => bag[k] ?? null, setItem: (k, v) => { bag[k] = v; } };
  const a = new Save(); assert.equal(a.d.best, 0); a.d.best = 1234; a.d.total.dust = 300; a.d.set.speed = 0.8; a.write(); const b = new Save(); assert.equal(b.d.best, 1234); assert.equal(b.d.set.speed, 0.8); assert.ok(b.has(SKINS.find((s) => s.need?.type === 'dust')));
  for (const bad of ['', 'null', '[]', '{"v":1,"best":"x","total":7,"set":null,"skin":-3,"start":999,"reach":1e9}', '{"v":1,"best":-5,"start":3.7,"set":{"speed":99,"music":-2}}', '{bad']) { bag['gravity-string'] = bad; const s = new Save().d; assert.ok(Number.isFinite(s.best) && s.best >= 0); assert.ok(SKINS[s.skin]); assert.ok([0, 7, 14, 21].includes(s.start)); assert.ok(s.reach <= 28); assert.ok([0.8, 0.9, 1].includes(s.set.speed)); assert.ok(s.set.music >= 0 && s.set.music <= 1); }
});

test('index.html 預載的模組清單與實際相依一致', async () => {
  const { block } = await import('../tools/preload.mjs'); assert.ok(src('index.html').includes(block()), '請執行 node tools/preload.mjs');
});
