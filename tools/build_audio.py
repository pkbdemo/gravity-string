"""把 CC0 取樣（VCSL、VSCO 2 CE）修剪、校音、壓成單一音訊包。
python tools/build_audio.py <取樣資料夾> <專案根目錄> <ffmpeg>
輸出 assets/audio.bin（多段 MP3 相接）與 assets/audio.json（索引：位移、長度、真實音高、分組）。
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
SRC, ROOT, FF = sys.argv[1:4]
N = {'C': 0, 'Cs': 1, 'D': 2, 'Ds': 3, 'E': 4, 'F': 5, 'Fs': 6, 'G': 7, 'Gs': 8, 'A': 9, 'As': 10, 'B': 11}
def midi(n, base=12):  # base=12：C4=60；base=24：C3=60
    k = 2 if n[1] == 's' else 1
    return N[n[:k]] + base + 12 * int(n[k:])
L = []  # (分組, 名稱, 檔名, 標稱音高或 None, 最長秒數, 聲道, 品質, 載入順序)
def add(g, f, m, sec, ch=1, q=6, pri=1, name=None): L.append((g, name or f'{g}{len([1 for x in L if x[0] == g])}', f, m, sec, ch, q, pri))
for n in 'B1 Cs2 Ds2 Fs2 Gs2 B2 Cs3 Ds3 Fs3 Gs3 B3 Cs4 Ds4 Fs4 Gs4 B4'.split(): add('zheng', f'dt_{n}_f_1', midi(n, 24), 2.4 if n[-1] in '12' else 1.5, q=5, pri=0)
for n in 'Fs3 Gs3 B3 Cs4 Ds4 Fs4'.split(): add('zhengv', f'dt_{n}_vib_mf_1', midi(n, 24), 1.9, q=5)
for n in 'Fs3 B3 Ds4'.split(): add('trem', f'dt_{n}_Trem_1', midi(n, 24), 4.2)
add('fx', 'dt_Gliss_Up_Med_mf_1', None, 3.4, name='glissUp', pri=0); add('fx', 'dt_Gliss_Dwn_Med_mf_1', None, 4, name='glissDown'); add('fx', 'dt_Gliss_Up_Swl_ff_1', None, 4.6, name='glissSwell')
add('fx', 'dt_FX_05c', None, .3, name='snap', pri=0)
for n, k in zip('Cs3 Ds3 Fs3 Gs3 B3 Cs4 Ds4 Fs4'.split(), (7, 9, 10, 11, 12, 2, 13, 14)): add('kalimba', f'Mbira6_Normal_MainSpirit_{n}_k{k}_vl3_rr2', midi(n, 24), 1.2, pri=0)
for n, r in (('C5', '02'), ('G5', '01'), ('C6', '01'), ('G6', '01')): add('glock', f'glock_soft_{n}_{r}', midi(n, 24), 2.0, pri=0)
for n in 'E3 Gs3 C4 Fs4 Gs4 C5'.split(): add('chime', f'hc_sus_{n}_r01_main', midi(n, 24), 3.8, pri=0 if n in ('Gs3', 'Fs4') else 1)
for n, r in (('D4', 1), ('G4', 1), ('B4', 1), ('D5', 2)): add('bell', f'TB_hit_{n}_v2_{r}', midi(n), 5.5, pri=0 if n == 'G4' else 1)
for n in 'E1 Gs1 Cs2 E2'.split(): add('pizz', f'BKCtbss_Pizz_{n}_v1_rr1', midi(n, 24), 1.7, q=5)
for n in 'C1 G1 D2'.split(): add('cello', f'vc_susvib_{n}_v1_1', midi(n, 24), 6.6, 2, 6)
for n in 'B2 F3 C4 G4'.split(): add('viola', f'ViolaEns_susvib_{n}_v1_1', midi(n, 24), 7.4, 2, 6)
for n in 'E4 B4 D5'.split(): add('violin', f'VlnEns_susVib_{n}_v1', midi(n, 24), 7.4, 2, 6)
for n in 'A3 Cs4 Ds4 Fs4 Gs4 C5'.split(): add('ocarina', f'StdOcarina_SusVib_{n}', midi(n, 24), 3.6)
for n in 'E4 A4 C5 E5'.split(): add('flute', f'LDFlute_susvib_{n}_v1_1', midi(n, 24), 3.6)
for n in 'Fs4 C5 E5'.split(): add('recorder', f'AltRecorder_SusVib_{n}_rr1_Main', midi(n, 24), 3.6)
add('glass', 'glass1_Ds4_Slow_1_Main', midi('Ds4', 24), 7.5); add('glass', 'glass2_Fs4_Slow_1_Main', midi('Fs4', 24), 7.5)
for n, v in (('E3', 'mf1'), ('B3', 'mf1'), ('F4', 'mf1'), ('C5', 'mf1'), ('E5', 'mf1')): add('harp', f'KSHarp_{n}_{v}', midi(n), 2.6)
add('hit', 'gong_f', None, 9, 2, name='gong', pri=1); add('hit', 'gong_p', None, 9, 2, name='gongSoft'); add('hit', 'susCymb1_cresc_2s', None, 5, name='swell', pri=0); add('hit', 'susCymb1_hit_f1', None, 4, name='crash')
add('hit', 'bassdrum_hit_f', None, 2.4, name='boom', pri=0); add('hit', 'bassdrum_hit_mf1', None, 2.0, name='boomMid', pri=0); add('hit', 'bassdrum_hit_pp1', None, 1.8, name='boomSoft')
for nm, f in (('drumL', 'HDrumL_Hit_v3_rr1_Sum'), ('drumL2', 'HDrumL_Hit_v2_rr1_Sum'), ('drumLm', 'HDrumL_HitMuted_v2_rr1_Sum'), ('drumS', 'HDrumS_Hit_v3_rr1_Sum'), ('drumSm', 'HDrumS_HitMuted_v3_rr1_Sum'), ('dum', 'Darbuka_1_hit_vl2_rr1'), ('dum2', 'Darbuka_1_hit_vl1_rr1'), ('tek', 'Darbuka_3_hit_vl2_rr1'), ('ka', 'Darbuka_5_hit_vl1_rr1'), ('logHi', 'LogDrumHi_MedM_v1_rr1_Sum'), ('logLo', 'LogDrumLo_MedM_v1_rr1_Sum'), ('wood', 'wood_click_mp'), ('wood2', 'wood_click2_mp'), ('wood3', 'wood_click3_vl1'), ('shakeD', 'Mid_ShakerHighFaster_Down_rr1'), ('shakeU', 'Mid_ShakerHighFaster_Up_rr1'), ('shakeD2', 'Mid_ShakerHighFaster_Down_rr2'), ('shakeU2', 'Mid_ShakerHighFaster_Up_rr2')): add('hit', f, None, 1.1, name=nm, pri=0 if nm in ('wood', 'wood3', 'drumL', 'tek') else 1)
add('hit', 'Fing_Cymb', None, 3.2, name='fing', pri=0); add('hit', 'BellTree_Stroke_1_Mid', None, 2.6, name='tree', pri=0); add('hit', 'windchimes_asc1', None, 4.6, 2, name='windUp'); add('hit', 'windchimes_desc1', None, 5, 2, name='windDown')
add('hit', 'glass_break', None, .5, name='glassA', pri=0); add('hit', 'glass_break3', None, .5, name='glassB', pri=0); add('hit', 'glass_break5', None, .6, name='glassC', pri=0); add('hit', 'metal_hit9', None, .6, name='metal', pri=0)

def pitch(m, sr, nominal):
    """在標稱音高附近用自相關的第 k 個週期峰值求精確音高"""
    a = int(.08 * sr); s = m[a:a + int(.7 * sr)]; s = s - s.mean()
    if len(s) < 2048: return nominal, 0
    n = 1 << int(np.ceil(np.log2(len(s) * 2))); r = np.fft.irfft(np.abs(np.fft.rfft(s * np.hanning(len(s)), n)) ** 2); r = r / r[0]
    best = (nominal, -1)
    f = 440 * 2 ** ((nominal - 69) / 12)
    for k in (8, 5, 3, 2, 1):
        T = sr / f * k; w = T * .035
        if T > len(s) * .45: continue
        i0, i1 = int(T - w), int(T + w) + 2; i = i0 + int(np.argmax(r[i0:i1]))
        if i in (i0, i1 - 1): continue
        y0, y1, y2 = r[i - 1], r[i], r[i + 1]; d = .5 * (y0 - y2) / (y0 - 2 * y1 + y2); v = y1 - .25 * (y0 - y2) * d
        if v > .25: return 69 + 12 * np.log2(sr / ((i + d) / k) / 440), float(v)
    return best

def one(e):
    g, name, f, nom, sec, ch, q, pri = e
    x, sr = sf.read(f'{SRC}/{f}.wav', always_2d=True); m = x.mean(1)
    pk = np.abs(m).max(); on = np.argmax(np.abs(m) > pk * (.05 if nom is None or g in ('zheng', 'zhengv', 'kalimba', 'glock', 'pizz', 'harp', 'bell', 'chime') else .02)); a = max(0, on - int(.004 * sr))
    root, conf = pitch(m[a:], sr, nom) if nom is not None else (None, 1)
    y = x[a:a + int(sec * sr)]; y = y if ch == 2 and y.shape[1] == 2 else y.mean(1, keepdims=True)
    hp = 1 - np.exp(-2 * np.pi * 26 / sr); lo = np.zeros(y.shape[1])
    y = y - y.mean(0)
    n = len(y); fi = int(.0015 * sr); fo = min(n // 2, int(min(1.2, sec * .28) * sr)); env = np.ones(n); env[:fi] = np.linspace(0, 1, fi); env[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
    y = y * env[:, None]
    # 響度一致：打擊與撥弦看峰值，長音看 RMS
    rms = np.sqrt((y ** 2).mean()); peak = np.abs(y).max(); sus = g in ('cello', 'viola', 'violin', 'ocarina', 'flute', 'recorder', 'glass', 'trem')
    y = y * min(.89 / peak, (.16 / rms) if sus else 9e9)
    pcm = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
    out = subprocess.run([FF, '-v', 'error', '-f', 's16le', '-ar', str(sr), '-ac', str(y.shape[1]), '-i', '-', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', str(q), '-compression_level', '0', '-write_id3v1', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=pcm, capture_output=True, check=True).stdout
    return e, out, root, conf, n / sr

with ThreadPoolExecutor(8) as ex: res = list(ex.map(one, L))
res.sort(key=lambda r: r[0][7])
blob, index = b'', []
for (g, name, f, nom, *_ , pri), out, root, conf, dur in res:
    it = {'g': g, 'n': name, 'o': len(blob), 'l': len(out), 'p': pri}
    if root is not None:
        it['m'] = round(float(root), 2)
        if abs(root - nom) > .45 or conf < .3: print('CHECK', name, f, 'nominal', nom, 'measured', round(float(root), 2), 'conf', round(conf, 2))
    index.append(it); blob += out
open(f'{ROOT}/assets/audio.bin', 'wb').write(blob)
json.dump(index, open(f'{ROOT}/assets/audio.json', 'w'), separators=(',', ':'))
first = sum(i['l'] for i in index if i['p'] == 0)
print(len(index), 'samples', len(blob) // 1024, 'KB, first batch', first // 1024, 'KB, seconds', round(sum(r[4] for r in res)))
by = {}
for i in index: by[i['g']] = by.get(i['g'], 0) + i['l'] // 1024
print(by)
