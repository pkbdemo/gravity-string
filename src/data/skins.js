// 彗星外觀：名稱取自馬王堆帛書《天文氣象雜占》的彗星圖，尾巴形狀由名稱與圖像特徵聯想而來。
// strand：[尾端橫向偏移, 起始寬, 結尾寬, 長度比例, 亮度, 波幅, 波數, 相位]

const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const c = (core, inner, outer, spark, string) => ({ core: hex(core), inner: hex(inner), outer: hex(outer), spark: hex(spark), string: hex(string) });

const fan = (n, spread, w0, w1, len, a, wave = 0, freq = 1) => Array.from({ length: n }, (_, i) => {
  const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
  return [k * spread, w0, w1, len * (1 - Math.abs(k) * 0.18), a * (1 - Math.abs(k) * 0.3), wave, freq, i * 1.7];
});

export const SKINS = [
  { id: 'hui', zh: '彗星', en: 'Comet', need: null, ...c('#fff6e6', '#ffe0a3', '#5fb8c9', '#ffe9b8', '#ffe2a6'), strands: [[0, 15, 30, 1, 0.75, 0, 1, 0], [-9, 6, 15, 0.8, 0.5, 3, 1.4, 0], [10, 6, 13, 0.72, 0.42, 3, 1.2, 2]] },
  { id: 'baiguan', zh: '白灌', en: 'White Stream', need: { type: 'cell', n: 3 }, ...c('#ffffff', '#eaf4ff', '#7fa4d6', '#ffffff', '#eaf4ff'), strands: [[0, 9, 7, 1.35, 1.0, 1.5, 1.2, 0], [0, 20, 12, 0.7, 0.3, 0, 1, 0]] },
  { id: 'chiguan', zh: '赤灌', en: 'Red Stream', need: { type: 'dust', n: 300 }, ...c('#fff0e2', '#ff8a5c', '#b3123a', '#ffb18a', '#ffab86'), strands: [[0, 10, 8, 1.35, 1.05, 2, 1.4, 0], [0, 22, 12, 0.7, 0.34, 0, 1, 0]] },
  { id: 'pu', zh: '蒲彗', en: 'Rush Comet', need: { type: 'graze', n: 40 }, ...c('#fbffe8', '#cdeb8f', '#2f8f6b', '#e2f7a8', '#dcf2a4'), strands: fan(7, 25, 3.4, 4.2, 1.05, 0.85, 1.6, 1.3) },
  { id: 'zhou', zh: '帚彗', en: 'Broom Comet', need: { type: 'cell', n: 7 }, ...c('#fff8ec', '#ffd38a', '#a5672e', '#ffe2ae', '#ffd79a'), strands: fan(9, 62, 3.6, 9, 0.8, 0.62) },
  { id: 'zhu', zh: '竹彗', en: 'Bamboo Comet', need: { type: 'mult', n: 6 }, ...c('#f2fff4', '#8ff0b8', '#1c7f6a', '#c9ffd9', '#a8f2c4'), strands: [[-4, 5, 5, 1.2, 0.95, 0, 1, 0], [4, 5, 5, 1.2, 0.95, 0, 1, 0]], nodes: 6 },
  { id: 'hao', zh: '蒿彗', en: 'Mugwort Comet', need: { type: 'daily', n: 3 }, ...c('#f7f4ff', '#bfb2ff', '#4b57b8', '#d9d0ff', '#cdc3ff'), strands: [[0, 6, 6, 1.15, 1, 1.5, 1, 0]], leaves: 7 },
  { id: 'tianshuo', zh: '天箾', en: 'Sky Staff', need: { type: 'cell', n: 14 }, ...c('#ffffff', '#9fe8ff', '#5a6bff', '#c6f2ff', '#aeeaff'), strands: [[0, 6, 4, 1.15, 0.8, 15, 2.6, 0], [0, 6, 4, 1.15, 0.8, 15, 2.6, Math.PI], [0, 11, 5, 1.15, 0.3, 0, 1, 0]] },
  { id: 'chiyou', zh: '蚩尤旗', en: 'Banner of Chi You', need: { type: 'nova', n: 20 }, ...c('#fff3d6', '#ff7a3a', '#7c1030', '#ffc27a', '#ff9d62'), strands: [[34, 14, 34, 0.95, 0.72, 9, 1.5, 0], [54, 6, 16, 0.85, 0.6, 12, 1.5, 0.5], [12, 8, 20, 1.05, 0.6, 7, 1.5, -0.4]] },
  { id: 'di', zh: '翟星', en: 'Pheasant Star', need: { type: 'cell', n: 28 }, ...c('#fffdf0', '#ffe28a', '#c43fa8', '#fff0b8', '#ffe59a'), strands: fan(4, 40, 4.5, 9, 1.25, 0.9, 5, 1.1), eyes: true },
];
