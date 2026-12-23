// 音訊引擎：取樣庫、混音匯流排、殘響與發聲。

const SEND = { rev: 0, dly: 0 };

export class Engine {
  /** ctx 可傳入 OfflineAudioContext 供離線算圖測試 */
  constructor(ctx = null) {
    this.ctx = ctx; this.bank = {}; this.names = {}; this.vol = { master: 0.8, music: 0.75, sfx: 0.9 }; this.voices = 0; this.maxVoices = 72; this.built = false;
    if (ctx) this.build();
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  get live() { return !!this.ctx && this.built; }

  /** 必須在使用者手勢中呼叫；瀏覽器不支援時安靜略過 */
  unlock() {
    try {
      if (!this.ctx) {
        const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return false;
        this.ctx = new C({ latencyHint: 'interactive' }); this.build();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      return true;
    } catch { return false; }
  }
  get running() { return this.live && this.ctx.state === 'running'; }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }

  build() {
    const c = this.ctx, g = (v) => { const n = c.createGain(); n.gain.value = v; return n; };
    // 共用的濾波器固定用雙聲道，音源時有時無才不會讓聲道數跳來跳去而產生雜音
    const bq = () => { const n = c.createBiquadFilter(); n.channelCount = 2; n.channelCountMode = 'explicit'; return n; };
    this.out = g(this.vol.master);
    const lim = c.createDynamicsCompressor(); lim.channelCount = 2; lim.channelCountMode = 'explicit'; lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 9; lim.attack.value = 0.004; lim.release.value = 0.16;
    this.out.connect(lim); const trim = g(0.46); lim.connect(trim);
    // 最後一道柔性限幅：0.7 以下原封不動，再大聲也只會慢慢貼近 0.96，不會爆音（曲線的輸入範圍是正負 2）
    const soft = c.createWaveShaper(), curve = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = i / 1024 - 2, a = Math.abs(x); curve[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26)); }
    soft.curve = curve; soft.oversample = '2x'; trim.connect(soft); soft.connect(c.destination); this.post = soft;
    this.music = g(this.vol.music); this.duckG = g(1); this.lp = bq(); this.lp.type = 'lowpass'; this.lp.frequency.value = 19000; this.lp.Q.value = 0.4;
    const air = bq(), mud = bq(); air.type = 'highshelf'; air.frequency.value = 3200; air.gain.value = 5; mud.type = 'lowshelf'; mud.frequency.value = 150; mud.gain.value = -2.5; // 補空氣感、收低頻
    this.music.connect(mud); mud.connect(air); air.connect(this.lp); this.lp.connect(this.duckG); this.duckG.connect(this.out);
    this.sfx = g(this.vol.sfx); this.sfx.connect(this.out);
    // 殘響：即時生成的脈衝響應，不必下載
    this.rev = c.createConvolver(); this.rev.buffer = this.#impulse(3.1); this.revIn = g(1); const hp = bq(); hp.type = 'highpass'; hp.frequency.value = 190; const revOut = g(0.85);
    this.revIn.connect(hp); hp.connect(this.rev); this.rev.connect(revOut); revOut.connect(this.duckG);
    // 附點八分的左右回聲
    this.dlyIn = g(1); this.dL = c.createDelay(2); this.dR = c.createDelay(2); const fb = g(0.36), tone = bq(), pl = c.createStereoPanner(), pr = c.createStereoPanner(), dOut = g(0.5);
    tone.type = 'lowpass'; tone.frequency.value = 2600; pl.pan.value = -0.7; pr.pan.value = 0.7;
    this.dlyIn.connect(this.dL); this.dL.connect(pl); this.dL.connect(this.dR); this.dR.connect(pr); this.dR.connect(tone); tone.connect(fb); fb.connect(this.dL); pl.connect(dOut); pr.connect(dOut); dOut.connect(this.duckG); dOut.connect(this.revIn);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.built = true;
  }

  #impulse(sec) {
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * sec), b = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-t * 2.1) * (1 - Math.exp(-t * 90)) * (1 - i / n), k = 0.75 * Math.exp(-t * 1.5) + 0.05; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * e; }
      for (const [ms, a] of [[11, 0.5], [23, -0.36], [37, 0.3], [53, -0.22], [71, 0.17]]) { const i = Math.floor(((ms * (ch ? 1.13 : 1)) / 1000) * sr); if (i < n) d[i] += a * 0.35; }
    }
    return b;
  }

  /** 下載並解碼取樣。先解碼必要的一批，其餘背景進行 */
  async load(base = 'assets/', { onFirst, small = false } = {}) {
    const [index, res] = await Promise.all([fetch(`${base}audio.json`).then((r) => r.json()), fetch(`${base}audio.bin`)]); if (!res.ok) throw new Error(`audio.bin：HTTP ${res.status}`);
    const O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; if (!O) return;
    const dec = new O(1, 1, small ? 32000 : 44100);
    const one = async (it) => {
      try {
        const buf = await dec.decodeAudioData(data.slice(it.o, it.o + it.l).buffer); const d = buf.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.006) i++; // 去掉 MP3 編碼器補的開頭靜音
        const s = { buf, root: it.m, skip: Math.max(0, i / buf.sampleRate - 0.003) }; (this.bank[it.g] ||= []).push(s); this.names[it.n] = s;
      } catch { /* 少一個取樣不影響遊戲 */ }
    };
    const first = index.filter((i) => i.p === 0), rest = index.filter((i) => i.p !== 0);
    // 邊下載邊解碼：檔案開頭就是必要的一批，到齊便能開始演奏
    const end = (l) => Math.max(...l.map((i) => i.o + i.l)), size = end(index), head = end(first), data = new Uint8Array(size); let at = 0, ready = null;
    const start = () => { ready ||= Promise.all(first.map(one)).then(() => onFirst?.()); };
    if (res.body) { const rd = res.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; if (at < size) data.set(value.subarray(0, size - at), at); at += value.length; if (at >= head) start(); } }
    else { data.set(new Uint8Array(await res.arrayBuffer()).subarray(0, size)); at = size; }
    if (at < size) throw new Error('audio.bin 不完整'); start(); await ready;
    for (let i = 0; i < rest.length; i += 6) await Promise.all(rest.slice(i, i + 6).map(one));
  }

  /** 播放一個取樣。o：{ t, rate, gain, pan, a 起音, d 持續, r 收尾, lp, rev, dly, bus } */
  play(s, o = {}) {
    if (!s || !this.live || this.voices > this.maxVoices) return null;
    const c = this.ctx, t = Math.max(c.currentTime, o.t || 0), rate = o.rate || 1, src = c.createBufferSource(), g = c.createGain(), gain = o.gain ?? 0.5;
    src.buffer = s.buf; src.playbackRate.value = rate; let tail = src;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(o.lp, c.sampleRate * 0.49); tail.connect(f); tail = f; }
    tail.connect(g); let end = g;
    if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); end = p; }
    const a = o.a || 0.002, len = (s.buf.duration - s.skip) / rate, dur = Math.min(o.d ?? 99, len), r = o.r ?? 0.12;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + a);
    if (dur < len) { g.gain.setValueAtTime(gain, t + Math.max(a, dur)); g.gain.setTargetAtTime(0, t + Math.max(a, dur), r / 3); }
    end.connect(o.bus || this.sfx); const mk = (k, to) => { if (k) { const q = c.createGain(); q.gain.value = k; end.connect(q); q.connect(to); } }; mk(o.rev ?? SEND.rev, this.revIn); mk(o.dly ?? SEND.dly, this.dlyIn);
    src.start(t, s.skip); src.stop(t + Math.min(len, dur + r * 1.6) + 0.05); this.voices++; src.onended = () => { this.voices--; };
    return { src, g };
  }

  /** 依音高挑最近的取樣再微調速率 */
  note(group, midi, o = {}) {
    const b = this.bank[group]; if (!b) return null;
    let s = b[0]; for (const q of b) if (Math.abs(q.root - midi) < Math.abs(s.root - midi)) s = q;
    return this.play(s, { ...o, rate: 2 ** ((midi - s.root) / 12) * (o.rate || 1) });
  }
  hit(name, o) { return this.play(this.names[name], o); }

  /** 濾波雜訊：風聲、甩出、熄滅 */
  whoosh({ t = 0, from = 400, to = 2400, d = 0.35, gain = 0.2, q = 1.1, pan = 0, rev = 0.15, a = 0.3 } = {}) {
    if (!this.live) return; const c = this.ctx, s = Math.max(c.currentTime, t), n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    n.buffer = this.noise; n.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, s); f.frequency.exponentialRampToValueAtTime(to, s + d); p.pan.value = pan;
    g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(gain, s + d * a); g.gain.exponentialRampToValueAtTime(0.0008, s + d);
    n.connect(f); f.connect(g); g.connect(p); p.connect(this.sfx); if (rev) { const r = c.createGain(); r.gain.value = rev; p.connect(r); r.connect(this.revIn); } n.start(s, Math.random()); n.stop(s + d + 0.05);
  }
  /** 低頻衝擊 */
  thump({ t = 0, from = 120, to = 38, d = 0.4, gain = 0.6 } = {}) {
    if (!this.live) return; const c = this.ctx, s = Math.max(c.currentTime, t), o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(from, s); o.frequency.exponentialRampToValueAtTime(to, s + d * 0.5);
    g.gain.setValueAtTime(gain, s); g.gain.exponentialRampToValueAtTime(0.001, s + d); o.connect(g); g.connect(this.sfx); o.start(s); o.stop(s + d + 0.02);
  }

  ramp(param, v, sec, at = this.now) { param.cancelScheduledValues(at); param.setValueAtTime(param.value, at); param.linearRampToValueAtTime(v, at + sec); }
  setVolume(k, v) { this.vol[k] = v; if (!this.live) return; const n = { master: this.out, music: this.music, sfx: this.sfx }[k]; n.gain.setTargetAtTime(v, this.now, 0.03); }
  duck(k, sec) { if (!this.live) return; const p = this.duckG.gain, t = this.now; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(k, t + 0.03); p.setTargetAtTime(1, t + 0.05 + sec * 0.3, sec * 0.4); }
  filter(hz, sec) { if (!this.live) return; const p = this.lp.frequency, t = this.now; p.cancelScheduledValues(t); p.setValueAtTime(Math.max(60, p.value), t); p.exponentialRampToValueAtTime(Math.min(hz, this.ctx.sampleRate * 0.49), t + sec); }
  setDelay(sec) { if (this.live) { this.dL.delayTime.value = sec; this.dR.delayTime.value = sec; } }
}
