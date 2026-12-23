"""把耶魯亮星表 (BSC5) 轉成遊戲用的星空：assets/sky.bin 與 src/data/mansions.js。
用法：python tools/build_sky.py <bsc5-short.json> <專案根目錄>
"""
import json, math, re, struct, sys

SRC, ROOT = sys.argv[1], sys.argv[2]
SUP = {'¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9'}

stars = []
for s in json.load(open(SRC, encoding='utf-8')):
    if 'RA' not in s or 'V' not in s: continue
    h, m, sec = map(float, re.findall(r'[\d.]+', s['RA'])); d, dm, ds = map(float, re.findall(r'[\d.]+', s['Dec']))
    ra = math.radians((h + m / 60 + sec / 3600) * 15); dec = math.radians((d + dm / 60 + ds / 3600) * (-1 if s['Dec'][0] in '-−' else 1))
    b = ''.join(SUP.get(c, c) for c in s.get('B', ''))
    stars.append(dict(hr=int(s['HR']), v=float(s['V']), k=float(s.get('K', 6500) or 6500), b=b, f=s.get('F', ''), c=s.get('C', ''),
                      p=(math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)), ra=math.degrees(ra) / 15, dec=math.degrees(dec)))
# 65 Psc 是雙星，單顆亮度略低於門檻，但屬於奎宿，要保留
stars = [s for s in stars if s['v'] < 6.6 or (s['f'] == '65' and s['c'] == 'Psc')]
stars.sort(key=lambda s: s['v'])


def find(tag):
    """'α2 Lib'（拜耳名）或 '65 Psc'（佛氏號）或 'HR 3981'"""
    a, c = tag.split()
    if a == 'HR': r = [i for i, s in enumerate(stars) if s['hr'] == int(c)]
    elif a.isdigit(): r = [i for i, s in enumerate(stars) if s['f'] == a and s['c'] == c]
    else:
        r = [i for i, s in enumerate(stars) if s['b'] == a and s['c'] == c]
        if not r: r = [i for i, s in enumerate(stars) if s['b'].rstrip('123456789') == a.rstrip('123456789') and s['c'] == c]
    if not r: raise SystemExit(f'找不到 {tag}')
    return r[0]  # 已依亮度排序，取最亮


# (字, 拼音, 英文, 動物, 連線)；連線以逗號分段，段內依序相連
M = [
    ('角', 'Jiao', 'Horn', '蛟', 'α Vir-ζ Vir'),
    ('亢', 'Kang', 'Neck', '龍', 'λ Vir-κ Vir-ι Vir-φ Vir'),
    ('氐', 'Di', 'Root', '貉', 'α2 Lib-ι Lib-γ Lib-β Lib-α2 Lib'),
    ('房', 'Fang', 'Room', '兔', 'β1 Sco-δ Sco-π Sco-ρ Sco'),
    ('心', 'Xin', 'Heart', '狐', 'σ Sco-α Sco-τ Sco'),
    ('尾', 'Wei', 'Tail', '虎', 'ε Sco-μ1 Sco-ζ2 Sco-η Sco-θ Sco-ι1 Sco-κ Sco-λ Sco-υ Sco'),
    ('箕', 'Ji', 'Winnowing Basket', '豹', 'γ2 Sgr-δ Sgr-ε Sgr-η Sgr-γ2 Sgr'),
    ('斗', 'Dou', 'Dipper', '獬', 'μ1 Sgr-λ Sgr-φ Sgr-σ Sgr-τ Sgr-ζ Sgr-φ Sgr'),
    ('牛', 'Niu', 'Ox', '牛', 'β Cap-α2 Cap-ξ2 Cap-β Cap-ρ Cap-ο Cap-π Cap-β Cap'),
    ('女', 'Nü', 'Girl', '蝠', 'ε Aqr-μ Aqr-4 Aqr-3 Aqr'),
    ('虛', 'Xu', 'Emptiness', '鼠', 'β Aqr-α Equ'),
    ('危', 'Wei', 'Rooftop', '燕', 'α Aqr-θ Peg-ε Peg'),
    ('室', 'Shi', 'Encampment', '豬', 'α Peg-β Peg,λ Peg-μ Peg,ο Peg-η Peg,τ Peg-υ Peg'),
    ('壁', 'Bi', 'Wall', '貐', 'γ Peg-α And'),
    ('奎', 'Kui', 'Legs', '狼', 'η And-ζ And-65 Psc-ε And-δ And-π And-ν And-μ And-β And-σ Psc-τ Psc-91 Psc-υ Psc-φ Psc-χ Psc-ψ1 Psc-η And'),
    ('婁', 'Lou', 'Bond', '狗', 'γ Ari-β Ari-α Ari'),
    ('胃', 'Wei', 'Stomach', '雉', '35 Ari-39 Ari-41 Ari-35 Ari'),
    ('昴', 'Mao', 'Hairy Head', '雞', '17 Tau-19 Tau-21 Tau-20 Tau-23 Tau-17 Tau,20 Tau-η Tau-27 Tau,23 Tau-η Tau'),
    ('畢', 'Bi', 'Net', '烏', 'λ Tau-γ Tau-δ1 Tau-δ3 Tau-ε Tau,γ Tau-71 Tau-θ1 Tau-α Tau'),
    ('觜', 'Zi', 'Turtle Beak', '猴', 'φ1 Ori-λ Ori-φ2 Ori-φ1 Ori'),
    ('參', 'Shen', 'Three Stars', '猿', 'α Ori-ζ Ori-ε Ori-δ Ori-γ Ori,ζ Ori-κ Ori,δ Ori-β Ori'),
    ('井', 'Jing', 'Well', '犴', 'μ Gem-ν Gem-γ Gem-ξ Gem,ε Gem-36 Gem-ζ Gem-λ Gem,ν Gem-36 Gem,γ Gem-ζ Gem'),
    ('鬼', 'Gui', 'Ghost', '羊', 'θ Cnc-η Cnc-γ Cnc-δ Cnc-θ Cnc'),
    ('柳', 'Liu', 'Willow', '獐', 'δ Hya-σ Hya-η Hya-ρ Hya-ε Hya-ζ Hya-ω Hya-θ Hya'),
    ('星', 'Xing', 'Star', '馬', 'ι Hya-τ2 Hya-τ1 Hya-α Hya-27 Hya-26 Hya'),
    ('張', 'Zhang', 'Extended Net', '鹿', 'κ Hya-υ1 Hya-λ Hya-μ Hya-υ1 Hya,μ Hya-φ1 Hya'),
    ('翼', 'Yi', 'Wings', '蛇', 'α Crt-β Crt-γ Crt-δ Crt-α Crt,δ Crt-ε Crt-θ Crt,γ Crt-ζ Crt-η Crt,α Crt-ν Hya,β Crt-χ1 Hya'),
    ('軫', 'Zhen', 'Chariot', '蚓', 'γ Crv-ε Crv-β Crv-δ Crv-γ Crv'),
    ('紫微', 'Ziwei', 'Purple Palace', '', 'α UMa-β UMa-γ UMa-δ UMa-ε UMa-ζ UMa-η UMa,δ UMa-α UMa,α UMi-β UMi'),
]

out = []
for ch, py, en, beast, spec in M:
    idx, lines = [], []
    for part in spec.split(','):
        seq = [find(t) for t in part.split('-')]
        for i in seq:
            if i not in idx: idx.append(i)
        lines += [[idx.index(a), idx.index(b)] for a, b in zip(seq, seq[1:])]
    c = [sum(stars[i]['p'][k] for i in idx) for k in range(3)]; n = math.sqrt(sum(v * v for v in c)); c = [v / n for v in c]
    if ch == '紫微': c = [0.0, 0.0, 1.0]
    far = max(math.degrees(math.acos(max(-1, min(1, sum(a * b for a, b in zip(stars[i]['p'], c)))))) for i in idx)
    print(f"{ch:3} 星數 {len(idx):2}  中心 RA {(math.degrees(math.atan2(c[1], c[0])) / 15) % 24:5.2f}h Dec {math.degrees(math.asin(c[2])):6.1f}  半徑 {far:4.1f}°  " + ' '.join(f"{stars[i]['b'] or stars[i]['f']}{stars[i]['c']}({stars[i]['v']})" for i in idx))
    out.append([ch, py, en, beast, [round(v, 5) for v in c], idx, lines])

with open(ROOT + '/assets/sky.bin', 'wb') as f:
    f.write(struct.pack('<I', len(stars)))
    for s in stars:
        f.write(struct.pack('<hhhBB', *(round(v * 32767) for v in s['p']), max(0, min(255, round((s['v'] + 1.5) * 30))), max(0, min(255, round((s['k'] - 2000) / 100)))))
with open(ROOT + '/src/data/mansions.js', 'w', encoding='utf-8', newline='\n') as f:
    f.write('// 由 tools/build_sky.py 產生。星等與座標取自 Yale Bright Star Catalogue 5（公有領域）。\n')
    f.write('// [字, 拼音, 英文, 二十八禽, 中心方向(赤道直角座標), 星（sky.bin 索引）, 連線]\nexport const MANSIONS = [\n')
    for r in out: f.write('  ' + json.dumps(r, ensure_ascii=False, separators=(',', ':')) + ',\n')
    f.write('];\n')
print(len(stars), '顆星')
