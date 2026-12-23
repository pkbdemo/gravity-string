"""依介面實際用到的字，把兩套 OFL 字型裁成小檔 woff2。
python tools/build_fonts.py <字型資料夾> <專案根目錄>
"""
import glob, os, sys
from concurrent.futures import ProcessPoolExecutor
from fontTools import subset
SRC, ROOT = sys.argv[1:3]
JOBS = [('CactusClassicalSerif-Regular.ttf', 'display.woff2'), ('ChocolateClassicalSans-Regular.ttf', 'text.woff2')]
def text():
    s = set(chr(c) for c in range(32, 127)) | set('×−–—‘’“”…·、。，：；！？「」『』《》（）　＋')
    for f in ['index.html', 'src/ui/i18n.js', 'src/ui/ui.js', 'src/ui/sign.js', 'src/data/mansions.js', 'src/data/codex.js', 'src/data/skins.js']:
        s |= {c for c in open(f'{ROOT}/{f}', encoding='utf-8').read() if ord(c) > 0x2000}
    return ''.join(sorted(s))
def run(job):
    src, out = job; o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'vert', 'vrt2', 'tnum', 'lnum', 'locl', 'ccmp']; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]; o.hinting = False; o.desubroutinize = True; o.notdef_outline = True
    f = subset.load_font(f'{SRC}/{src}', o); sub = subset.Subsetter(o); T = text(); sub.populate(text=T); sub.subset(f); p = f'{ROOT}/assets/fonts/{out}'; subset.save_font(f, p, o)
    cmap = set(f.getBestCmap()); return out, os.path.getsize(p) // 1024, ''.join(c for c in T if ord(c) not in cmap)
if __name__ == '__main__':
    os.makedirs(f'{ROOT}/assets/fonts', exist_ok=True)
    open(f'{ROOT}/assets/fonts/chars.txt', 'w', encoding='utf-8', newline='\n').write(text() + '\n')  # 測試會用它檢查有沒有漏字
    with ProcessPoolExecutor(2) as ex:
        for name, kb, miss in ex.map(run, JOBS): print(name, kb, 'KB', 'missing:', repr(miss))
    print('glyphs', len(text()))
