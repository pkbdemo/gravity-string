// 介面文字。

import { MANSIONS } from '../data/mansions.js';

export const SECTOR_NAMES = {
  zh: [['青龍', '東方'], ['玄武', '北方'], ['白虎', '西方'], ['朱雀', '南方'], ['紫微垣', '中央']],
  en: [['Azure Dragon', 'East'], ['Black Tortoise', 'North'], ['White Tiger', 'West'], ['Vermilion Bird', 'South'], ['Purple Forbidden Enclosure', 'Centre']],
};

const zh = {
  title: '引力弦', sub: '巡天二十八宿', how: '按住，勾住星球。放開，飛出去。',
  start: '啟程', startHint: '點畫面任何地方，或按空白鍵', startHintTouch: '點畫面任何地方就出發',
  daily: '今日星圖', dailyNote: '每天一張，人人相同', dailyBest: '今天最佳 {n}', zen: '漫遊', zenNote: '不會墜毀，慢慢飛',
  codex: '星宿錄', skins: '彗星譜', settings: '設定', close: '關閉', langBtn: 'English',
  best: '最佳', bestNone: '還沒有紀錄', from: '從{n}出發', fromHint: '從{n}出發，點星盤可以換起點', locked: '飛到{n}後開放', reached: '最遠到{n}',
  paused: '暫停', resume: '繼續', quit: '回星圖', restart: '重新開始', pauseBtn: '暫停', leave: '結束漫遊',
  planet: '撞上了星球', hole: '被黑洞吞沒', rock: '撞上小行星', beam: '被火弦燒斷', void: '被蝕追上了', lost: '飛出了航道', end: '漫遊結束',
  tipplanet: '早一點勾住，弦會先把你帶開。', tiphole: '黑洞也能勾，按住就能繞出去。', tiprock: '亮著準星的那顆，就是按下去會勾住的星。', tipbeam: '火弦有節奏，等它熄了再過。', tipvoid: '多繞半圈再放開，會甩得更快。', tiplost: '兩側的弦，每一宿只會彈你一次。',
  again: '再飛一次', share: '分享', home: '回星圖', newBest: '新紀錄', arrived: '飛到{n}', lapped: '巡天 {l} 周，又飛到{n}',
  stats: '勾住 {a} 顆星，擦邊 {b} 次，收下 {c} 粒星屑', statsNova: '，引爆 {d} 次超新星',
  graze: '擦邊', perfect: '貼星而過', close: '千鈞一髮', guest: '客星', ready: '護佑已滿', nova: '超新星', lap: '巡天{n}周', lapNote: '星圖重新展開，蝕也追得更快了',
  tHold: '按住', tHoldKey: '按住空白鍵', tHoldMouse: '按住滑鼠', tHoldTouch: '按住畫面', tRelease: '放開', tNice: '就是這樣', tGraze: '貼著星球飛，分數更高', tMeter: '星屑集滿一圈，能擋下一次撞擊', tGift: '這一局先送你一次護佑',
  unlocked: '新彗星：{n}', music: '音樂', sfx: '音效', speed: '遊戲速度', s80: '從容', s90: '稍慢', s100: '標準', reduce: '減少閃光與晃動', gfx: '畫質', gauto: '自動', ghigh: '精細', glow: '省電', lang: '語言', on: '開', off: '關', keys: '空白鍵或點擊勾星，P 暫停，R 重來，M 靜音。也能用手把。',
  challenge: '有人下了戰帖', challengeText: '同一張星圖，對方飛到{n}，{s} 分。藍色的影子就是他們的飛行。', accept: '應戰', challengeBad: '這個戰帖連結不完整，請對方再分享一次。', beat: '贏了戰帖', beaten: '還差 {n} 分追上戰帖',
  shareText: '我在《引力弦》飛到{n}，拿下 {s} 分。同一張星圖，換你飛飛看：', copy: '複製連結', copied: '已複製', saveImg: '儲存圖片', sendImg: '傳送圖片', shareTitle: '分享這次飛行', shareNote: '連結裡就是你的完整飛行，對方能和你的影子比賽。',
  ahead: '領先影子 {n}', behind: '落後影子 {n}', notYet: '還沒飛到這裡', useSkin: '使用中', pickSkin: '用這顆彗星', needcell: '飛到{n}就能解鎖', needdust: '累積收下 {n} 粒星屑，目前 {m}', needgraze: '累積擦邊 {n} 次，目前 {m}', needmult: '一局內連到 ×{n}', needdaily: '玩過 {n} 天的今日星圖，目前 {m}', neednova: '累積引爆 {n} 次超新星，目前 {m}',
  skinsNote: '名字來自兩千多年前馬王堆帛書上的彗星圖。', codexNote: '飛過的星宿會留在這裡。連線取自真實星表。', loading: '展開星圖', failed: '星圖載不進來', failedText: '請確認網路後重新整理。', noGL: '這個瀏覽器沒有 WebGL2', noGLText: '請更新瀏覽器，或換 Chrome、Edge、Firefox、Safari 的新版本。', lostGL: '繪圖裝置重設了', reload: '重新載入', credits: '授權與素材', muted: '已靜音', unmuted: '聲音已開',
};

const en = {
  title: 'Gravity String', sub: 'A flight through the 28 lunar mansions', how: 'Hold to hook a star. Let go to fly.',
  start: 'Fly', startHint: 'Tap anywhere or press Space', startHintTouch: 'Tap anywhere to fly',
  daily: 'Today’s chart', dailyNote: 'One a day, same for everyone', dailyBest: 'Best today {n}', zen: 'Drift', zenNote: 'No crashing, no rush',
  codex: 'Mansions', skins: 'Comets', settings: 'Settings', close: 'Close', langBtn: '中文',
  best: 'Best', bestNone: 'No flights yet', from: 'Start from the {n}', fromHint: 'Starting from the {n}. Pick another on the dial.', locked: 'Opens once you reach {n}', reached: 'Farthest: {n}',
  paused: 'Paused', resume: 'Resume', quit: 'Back to chart', restart: 'Start over', pauseBtn: 'Pause', leave: 'End drift',
  planet: 'You hit a planet', hole: 'A black hole took you', rock: 'You hit an asteroid', beam: 'A fire string burned you', void: 'The eclipse caught you', lost: 'You left the chart', end: 'Drift over',
  tipplanet: 'Hook a little earlier and the string pulls you clear.', tiphole: 'You can hook black holes too. Hold to swing out.', tiprock: 'The star with the ring is the one you will hook.', tipbeam: 'Fire strings keep a beat. Cross when they go dark.', tipvoid: 'Swing half a turn longer to leave faster.', tiplost: 'Each side string catches you once per mansion.',
  again: 'Fly again', share: 'Share', home: 'Back to chart', newBest: 'New best', arrived: 'Reached {n}', lapped: 'Lap {l} done, on to {n}',
  stats: 'Stars hooked {a}, grazes {b}, stardust {c}', statsNova: ', supernovas {d}',
  graze: 'Graze', perfect: 'Skimmed it', close: 'Just in time', guest: 'Guest star', ready: 'Shield ready', nova: 'Supernova', lap: 'Lap {n} complete', lapNote: 'The chart unrolls again, and the eclipse is faster now',
  tHold: 'Hold', tHoldKey: 'Hold Space', tHoldMouse: 'Hold the mouse', tHoldTouch: 'Hold the screen', tRelease: 'Let go', tNice: 'That’s it', tGraze: 'Fly close to planets for more points', tMeter: 'Fill the ring with stardust to survive one crash', tGift: 'Your first flight starts with a shield',
  unlocked: 'New comet: {n}', music: 'Music', sfx: 'Sound effects', speed: 'Game speed', s80: 'Gentle', s90: 'Relaxed', s100: 'Normal', reduce: 'Reduce flashing and shaking', gfx: 'Graphics', gauto: 'Auto', ghigh: 'Detailed', glow: 'Battery saver', lang: 'Language', on: 'On', off: 'Off', keys: 'Space or click to hook. P pauses, R restarts, M mutes. Gamepads work too.',
  challenge: 'You’ve been challenged', challengeText: 'Same chart. They reached {n} with {s} points. The blue shadow is their flight.', accept: 'Take it on', challengeBad: 'This challenge link is incomplete. Ask them to share it again.', beat: 'Challenge won', beaten: '{n} points short of the challenge',
  shareText: 'I reached {n} in Gravity String with {s} points. Same chart, your turn:', copy: 'Copy link', copied: 'Copied', saveImg: 'Save image', sendImg: 'Send image', shareTitle: 'Share this flight', shareNote: 'The link holds your whole flight, so friends can race your shadow.',
  ahead: '{n} ahead of the shadow', behind: '{n} behind the shadow', notYet: 'Not reached yet', useSkin: 'In use', pickSkin: 'Use this comet', needcell: 'Reach {n} to unlock', needdust: 'Collect {n} stardust in total. So far: {m}', needgraze: 'Graze {n} planets in total. So far: {m}', needmult: 'Build a ×{n} chain in one flight', needdaily: 'Play today’s chart on {n} days. So far: {m}', neednova: 'Set off {n} supernovas in total. So far: {m}',
  skinsNote: 'Names from the comet atlas painted on silk at Mawangdui over two thousand years ago.', codexNote: 'Mansions you have flown through stay here. Lines follow a real star catalogue.', loading: 'Unrolling the chart', failed: 'The chart didn’t load', failedText: 'Check your connection, then refresh the page.', noGL: 'This browser has no WebGL2', noGLText: 'Update it, or try a recent Chrome, Edge, Firefox or Safari.', lostGL: 'The graphics device was reset', reload: 'Reload', credits: 'Licences and credits', muted: 'Muted', unmuted: 'Sound on',
};

const DICT = { zh, en };
export const i18n = { lang: 'zh' };
export const detect = () => ((navigator.languages || [navigator.language || 'en']).some((l) => /^zh/i.test(l)) ? 'zh' : 'en');
export function t(key, vars) { let s = DICT[i18n.lang][key] ?? DICT.zh[key] ?? key; if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]); return s; }
export const num = (n) => Math.floor(n).toLocaleString('en-US');
/** 第 cell 宿的名稱 */
export function mansion(cell) { const m = MANSIONS[((cell % 29) + 29) % 29]; return i18n.lang === 'zh' ? (cell % 29 === 28 ? '紫微垣' : `${m[0]}宿`) : cell % 29 === 28 ? 'the Purple Forbidden Enclosure' : m[2]; }
export const allText = () => JSON.stringify([zh, SECTOR_NAMES.zh]);
