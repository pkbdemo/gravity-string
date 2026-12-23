# 授權與素材 / Licences and credits

程式碼與本專案自己製作的圖像採用 [MIT 授權](LICENSE)。以下是第三方素材，全部可以自由使用與再散布。

Code and artwork made for this project are under the [MIT licence](LICENSE). Third-party material is listed below. All of it may be used and redistributed freely.

| 用在哪裡 / Used for | 來源 / Source | 授權 / Licence |
| --- | --- | --- |
| 星球表面 / Planet surfaces | [ambientCG](https://ambientcg.com/)：Ground054、Ground097、Ice001、Ice002、Lava001、Lava004、Marble012、Moss002、Onyx001、Onyx006、Onyx011、Onyx013、Onyx015、Rock029、Rock050 | CC0 1.0 |
| 樂器與音效取樣 / Instrument and effect samples | [Versilian Community Sample Library (VCSL)](https://github.com/sgossner/VCSL) | CC0 1.0 |
| 弦樂、長笛、豎琴等取樣 / Strings, flute, harp and other samples | [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) | CC0 1.0 |
| 標題字型 / Display typeface | [仙人掌明體 Cactus Classical Serif](https://github.com/MoonlitOwen/CactusSerif)（只收錄遊戲用到的字 / subset） | [SIL OFL 1.1](licenses/OFL-CactusClassicalSerif.txt) |
| 內文字型 / Text typeface | [朱古力黑體 Chocolate Classical Sans](https://github.com/MoonlitOwen/ChocolateSans)（只收錄遊戲用到的字 / subset） | [SIL OFL 1.1](licenses/OFL-ChocolateClassicalSans.txt) |
| 星空與星宿連線的座標 / Star positions | 耶魯亮星表第五版 Yale Bright Star Catalogue, 5th ed. (Hoffleit & Warren, 1991)，經由 [YaleBrightStarCatalog](https://github.com/brettonw/YaleBrightStarCatalog) 的 JSON 版 | [MIT](licenses/MIT-YaleBrightStarCatalog.txt) |

## 自己製作的部分 / Made for this project

- **星球、星雲、小行星**：用 [Blender](https://www.blender.org/) 4.5 的程式化材質、體積散射與網格運算產生，腳本在 [`tools/blender`](tools/blender)。
- **配樂**：五段主題與編曲都寫在 [`src/audio/scores.js`](src/audio/scores.js)，由瀏覽器即時演奏上述取樣。沒有使用現成樂曲。
- **圖示、介面、文字**：本專案原創。

- **Planets, nebulae and asteroids** were generated with [Blender](https://www.blender.org/) 4.5 (procedural materials, volume scattering, mesh sculpting). The scripts are in [`tools/blender`](tools/blender).
- **Music**: five themes written for this game in [`src/audio/scores.js`](src/audio/scores.js), performed live in the browser with the samples above. No existing recordings of music are used.
- **Icons, interface and writing** are original.

## 名稱的由來 / Where the names come from

彗星外觀的名稱來自長沙馬王堆三號漢墓出土帛書《天文氣象雜占》的彗星圖。外形是依名稱重新想像，不是文物的複製圖。

The comet names come from the comet drawings in the silk manuscript *Tianwen qixiang zazhan*, excavated from Mawangdui tomb no. 3 in Changsha. The shapes in the game are new interpretations, not copies of the artefact.

- [CASE 報科學：馬王堆彗星圖](https://case.ntu.edu.tw/blog/?p=43603)
- [武漢大學簡帛研究中心](http://m.bsm.org.cn/?boshu%2F4993.html=)
- [Wikipedia: Divination by Astrological and Meteorological Phenomena](https://en.wikipedia.org/wiki/Divination_by_Astrological_and_Meteorological_Phenomena)
