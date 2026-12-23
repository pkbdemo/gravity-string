import { MANSIONS } from './mansions.js';

// 二十八宿與紫微垣的一句話說明。[中文, 英文]，順序同 MANSIONS。
export const CODEX = [
  ['青龍的雙角。主星角宿一就是室女座的藍白色亮星，春夜裡很好找。', 'The twin horns of the Azure Dragon. Its main star is blue-white Spica, easy to find on spring nights.'],
  ['青龍的頸項。四顆星在室女座排成一張彎弓。', 'The Dragon’s neck: four stars of Virgo strung like a bow.'],
  ['青龍的胸。天秤座四顆星圍成一只斗。', 'The Dragon’s chest: four stars of Libra shaped like a measuring cup.'],
  ['青龍的腹。天蠍座頭部四星直列，古人叫它天駟，天上的四匹馬。', 'The Dragon’s belly: four stars lined up in the head of Scorpius, once called the Heavenly Team of Horses.'],
  ['青龍的心。中間的紅星就是「大火」，「七月流火」說的正是它。', 'The Dragon’s heart. The red star in the middle is Antares, the “Great Fire” of the old poems.'],
  ['青龍的尾。九顆星勾出天蠍座彎起的尾鉤。', 'The Dragon’s tail: nine stars tracing the curled sting of Scorpius.'],
  ['一只簸箕，在人馬座。古人說月亮走到箕宿，就要起風了。', 'A winnowing basket in Sagittarius. When the Moon reached it, people expected wind.'],
  ['南斗六星，在人馬座，和北斗遙遙相對。', 'The Southern Dipper: six stars of Sagittarius that answer the Big Dipper across the sky.'],
  ['牽牛。摩羯座的六顆星，和織女的傳說連在一起。', 'The ox-herd’s ox: six stars of Capricornus, tied to the legend of the Weaver Girl.'],
  ['婺女。寶瓶座四顆暗星，主管布帛與嫁娶。', 'The Maiden: four faint stars of Aquarius that watched over cloth and weddings.'],
  ['《堯典》說「宵中星虛」：黃昏時它升到正南，就是秋分。', 'When this pair stood due south at dusk, the oldest Chinese calendar text called it the autumn equinox.'],
  ['屋脊。三顆星橫跨寶瓶座與飛馬座，形狀像屋頂。', 'A rooftop: three stars across Aquarius and Pegasus, joined like a gable.'],
  ['營室。飛馬座大四邊形的西邊兩星，古人見它當空便動工蓋房子。', 'The western side of the Great Square of Pegasus. Seeing it overhead meant it was time to build.'],
  ['東壁。飛馬座大四邊形的東邊兩星，主管天下的圖書。', 'The eastern side of the Great Square, keeper of all the books under heaven.'],
  ['白虎的腿。仙女座與雙魚座的十六顆星，像跨開的一大步。', 'The White Tiger’s legs: sixteen stars of Andromeda and Pisces in mid-stride.'],
  ['三顆星，就是白羊座的頭。古時主管牧養牲畜。', 'Three stars that also make the head of Aries. It looked after the herds.'],
  ['天上的倉庫。三顆星在白羊座背上，主管五穀。', 'The granary of the sky: three stars on the back of Aries that stored the harvest.'],
  ['昴星團，肉眼能數到六七顆。《堯典》用它來定冬至。', 'The Pleiades. Most eyes can count six or seven, and they once marked the winter solstice.'],
  ['捕兔用的長柄網。紅色亮星是畢宿五，旁邊的畢星團是離我們最近的疏散星團。', 'A long-handled hunting net. Red Aldebaran burns beside the Hyades, the nearest open star cluster.'],
  ['白虎的口。獵戶座頭頂的三顆小星，二十八宿裡最窄的一宿。', 'The Tiger’s mouth: three small stars above Orion’s shoulders, the narrowest mansion of all.'],
  ['獵戶座。三星成線的腰帶最好認，「動如參與商」說的就是它。', 'Orion, with the famous belt of three. Old poems say it never meets the Heart in the same sky.'],
  ['東井。雙子座八顆星圍成井欄，二十八宿裡最寬的一宿。', 'A well: eight stars of Gemini shaped like its railing, and the widest mansion of all.'],
  ['四顆星圍著一團白霧，那是巨蟹座的鬼星團。', 'Four stars around a patch of mist, which is really the Beehive Cluster in Cancer.'],
  ['朱雀的喙。八顆星垂成柳枝，也是長蛇座的頭。', 'The Vermilion Bird’s beak: eight stars drooping like a willow, and the head of Hydra too.'],
  ['朱雀的頸。橘紅色的主星是長蛇座最亮的一顆，周圍沒有別的亮星。', 'The Bird’s neck. Orange Alphard, brightest in Hydra, shines here almost alone.'],
  ['朱雀的嗉囊。在長蛇座中段，像一張撒開的羅網。', 'The Bird’s crop, in the middle of Hydra, spread like a cast net.'],
  ['朱雀的翅膀。古書記它有二十二顆星，是二十八宿裡最多的。', 'The Bird’s wings. Old charts give it twenty-two stars, more than any other mansion.'],
  ['一輛車的骨架。烏鴉座四顆星，也是巡天的最後一站。', 'The frame of a chariot: four stars of Corvus, and the last stop of the journey.'],
  ['天帝的宮城。群星繞著它轉，北斗七星是巡行的帝車。', 'The celestial emperor’s palace. Every star circles it, and the Big Dipper is his carriage.'],
];

/** 二十八宿配七曜：角木蛟、亢金龍、氐土貉… */
export const fullName = (i) => (i === 28 ? '紫微垣' : `${MANSIONS[i][0]}${'木金土日月火水'[i % 7]}${MANSIONS[i][3]}`);
export const ANIMALS = ['Wood Serpent', 'Metal Dragon', 'Earth Raccoon Dog', 'Sun Rabbit', 'Moon Fox', 'Fire Tiger', 'Water Leopard', 'Wood Unicorn', 'Metal Ox', 'Earth Bat', 'Sun Rat', 'Moon Swallow', 'Fire Pig', 'Water Porcupine', 'Wood Wolf', 'Metal Dog', 'Earth Pheasant', 'Sun Rooster', 'Moon Crow', 'Fire Monkey', 'Water Ape', 'Wood Wild Dog', 'Metal Sheep', 'Earth River Deer', 'Sun Horse', 'Moon Deer', 'Fire Snake', 'Water Earthworm', ''];
