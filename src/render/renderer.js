// GPU 管線：背景 → 場景（HDR、多重取樣）→ 泛光 → 重力透鏡與調色。

import { createGL, Program, Target, MsaaTarget, Stream } from './gl.js';
import * as S from './shaders.js';
import { Library, rockMeshes } from './assets.js';
import { SECTORS } from './palette.js';

const KEY = (() => { const v = [-0.55, 0.62, 0.56], l = Math.hypot(...v); return v.map((c) => c / l); })();

export class Renderer {
  constructor(canvas, { base = 'assets/', small = false } = {}) {
    const c = createGL(canvas);
    if (!c) throw new Error('webgl2');
    const gl = (this.gl = c.gl);
    this.canvas = canvas; this.hdr = c.hdr; this.small = small;
    this.samples = small || !c.hdr ? 0 : Math.min(4, c.maxSamples);
    this.scale = 1; this.slowT = 0; this.fastT = 0; this.ema = 16;
    const P = (n, v, f) => new Program(gl, n, v, f);
    this.p = {
      bg: P('bg', S.FULL_VS, S.BG_FS), star: P('star', S.STAR_VS, S.STAR_FS), body: P('body', S.BODY_VS, S.BODY_FS), rock: P('rock', S.ROCK_VS, S.ROCK_FS),
      line: P('line', S.LINE_VS, S.LINE_FS), sprite: P('sprite', S.SPRITE_VS, S.SPRITE_FS), void: P('void', S.VOID_VS, S.VOID_FS), sign: P('sign', S.SIGN_VS, S.SIGN_FS),
      down: P('down', S.FULL_VS, S.DOWN_FS), up: P('up', S.FULL_VS, S.UP_FS), final: P('final', S.FULL_VS, S.FINAL_FS),
    };
    this.lib = new Library(gl, base, small);
    this.empty = gl.createVertexArray();
    this.bodies = new Stream(gl, 16 * 96, [[1, 4], [2, 4], [3, 4], [4, 4]], { instanced: true });
    this.under = new Stream(gl, 10 * 700, [[1, 4], [2, 2], [3, 4]], { instanced: true });
    this.over = new Stream(gl, 10 * 2400, [[1, 4], [2, 2], [3, 4]], { instanced: true });
    this.back = new Stream(gl, 9 * 5200, [[0, 4], [1, 4], [2, 1]]);
    this.front = new Stream(gl, 9 * 5200, [[0, 4], [1, 4], [2, 1]]);
    this.lens = new Float32Array(16); this.wave = new Float32Array(16); this.signs = [];
  }

  /** 把文字畫布送進 GPU（只取紅色通道當作覆蓋率） */
  signTexture(canvas) {
    const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, canvas); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  }

  /** 等著色器編譯完、天空與小行星資料就緒 */
  finish(sky, rocks) {
    const gl = this.gl;
    for (const p of Object.values(this.p)) p.finish();
    this.lib.finish();
    this.stars = gl.createVertexArray(); gl.bindVertexArray(this.stars);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bodies.buf); // 佔位，避免屬性 0 無緩衝
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, sky.stars, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.SHORT, true, 8, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, true, 8, 6); gl.vertexAttribDivisor(2, 1);
    this.starCount = sky.total;
    this.rocks = rockMeshes(gl, rocks).map((m) => {
      const s = new Stream(gl, 10 * 90, [[2, 4], [3, 4], [4, 2]]);
      gl.bindVertexArray(s.vao);
      for (const l of [2, 3, 4]) gl.vertexAttribDivisor(l, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 12, 8);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.UNSIGNED_BYTE, true, 12, 11);
      return { s, count: m.count };
    });
    gl.bindVertexArray(null);
  }

  // ---- 資料寫入 -------------------------------------------------------
  body(x, y, r, kind, spin, tilt, layer, ring, rt, rr, crack, hot, c, a) {
    const s = this.bodies; if (s.full) return; const d = s.data, o = s.at; s.n++;
    d[o] = x; d[o + 1] = y; d[o + 2] = r; d[o + 3] = kind; d[o + 4] = spin; d[o + 5] = tilt; d[o + 6] = layer; d[o + 7] = ring;
    d[o + 8] = rt; d[o + 9] = rr; d[o + 10] = crack; d[o + 11] = hot; d[o + 12] = c[0]; d[o + 13] = c[1]; d[o + 14] = c[2]; d[o + 15] = a;
  }
  rock(mesh, x, y, size, ax, ay, az, ang, layer, heat) {
    const s = this.rocks[mesh].s; if (s.full) return; const d = s.data, o = s.at; s.n++;
    d[o] = x; d[o + 1] = y; d[o + 2] = size; d[o + 3] = 0; d[o + 4] = ax; d[o + 5] = ay; d[o + 6] = az; d[o + 7] = ang; d[o + 8] = layer; d[o + 9] = heat;
  }
  sprite(s, kind, x, y, w, h, rot, c, a) {
    if (s.full || a < 0.002) return; const d = s.data, o = s.at; s.n++;
    d[o] = x; d[o + 1] = y; d[o + 2] = w; d[o + 3] = h; d[o + 4] = rot; d[o + 5] = kind; d[o + 6] = c[0]; d[o + 7] = c[1]; d[o + 8] = c[2]; d[o + 9] = a;
  }
  /** 開一條新的帶子；之後連續呼叫 pt() */
  strip(s, kind) { s.kind = kind; s.open = true; }
  #vert(s, x, y, side, u, c, a) {
    const d = s.data, o = s.at; s.n++;
    d[o] = x; d[o + 1] = y; d[o + 2] = side; d[o + 3] = u; d[o + 4] = c[0]; d[o + 5] = c[1]; d[o + 6] = c[2]; d[o + 7] = a; d[o + 8] = s.kind;
  }
  pt(s, x, y, nx, ny, w, u, c, a) {
    if (s.n + 6 > s.max) return;
    if (s.open) {
      s.open = false;
      if (s.n) { const d = s.data, o = s.at; d.copyWithin(o, o - 9, o); s.n++; this.#vert(s, x + nx * w, y + ny * w, 1, u, c, a); }
    }
    this.#vert(s, x + nx * w, y + ny * w, 1, u, c, a); this.#vert(s, x - nx * w, y - ny * w, -1, u, c, a);
  }
  /** 兩點之間的直線 */
  line(s, kind, x1, y1, x2, y2, w, c, a1, a2 = a1, u1 = 0, u2 = 1) {
    const l = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / l, ny = (x2 - x1) / l;
    this.strip(s, kind); this.pt(s, x1, y1, nx, ny, w, u1, c, a1); this.pt(s, x2, y2, nx, ny, w, u2, c, a2);
  }
  begin() { for (const s of [this.bodies, this.under, this.over, this.back, this.front]) s.reset(); for (const r of this.rocks) r.s.reset(); this.lens.fill(0); this.wave.fill(0); this.lensN = 0; this.waveN = 0; }
  addLens(x, y, r, k) { if (this.lensN < 4) this.lens.set([x, y, r, k], this.lensN++ * 4); }
  addWave(x, y, r, k) { if (this.waveN < 4) this.wave.set([x, y, r, k], this.waveN++ * 4); }

  // ---- 尺寸與畫質 -----------------------------------------------------
  resize(w, h) {
    this.canvas.width = w; this.canvas.height = h; this.w = w; this.h = h; this.#targets();
  }
  #targets() {
    const gl = this.gl, w = Math.max(2, Math.round(this.w * this.scale)), h = Math.max(2, Math.round(this.h * this.scale));
    for (const t of [this.ms, this.scene, this.bgT, ...(this.mips || [])]) t?.free();
    if (this.depth) { gl.deleteRenderbuffer(this.depth); this.depth = null; }
    this.scene = new Target(gl, w, h, this.hdr); this.ms = null;
    if (this.samples > 1) { this.ms = new MsaaTarget(gl, w, h, this.hdr, this.samples); if (!this.ms.ok) { this.ms.free(); this.ms = null; this.samples = 0; } }
    if (!this.ms) {
      this.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    }
    const small = (a, b) => { let t = new Target(gl, a, b, this.hdr, { small: this.r11 !== false }); if (!t.ok) { t.free(); this.r11 = false; t = new Target(gl, a, b, this.hdr); } return t; };
    const k = this.small ? 3 : 2;
    this.bgT = small(Math.ceil(w / k), Math.ceil(h / k));
    this.mips = [];
    for (let i = 0, a = w, b = h; i < (this.small ? 5 : 6); i++) { a = Math.max(2, Math.ceil(a / 2)); b = Math.max(2, Math.ceil(b / 2)); this.mips.push(small(a, b)); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** 依實際幀時間自動升降解析度 */
  adapt(ms) {
    if (ms > 200 || this.locked) return;
    this.ema += (ms - this.ema) * 0.06;
    this.slowT = this.ema > 21 ? this.slowT + ms : 0; this.fastT = this.ema < 17.4 ? this.fastT + ms : 0;
    // 降到六成仍然沒有變快：是系統把幀率鎖住了（例如省電模式），還原畫質就好
    if (this.slowT > 900 && this.scale <= 0.63 && this.ema > this.from * 0.9) { this.scale = 1; this.locked = true; this.#targets(); return; }
    if (this.slowT > 900 && this.scale === 1) this.from = this.ema;
    if (this.slowT > 900 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale - 0.125); this.slowT = 0; this.capped = (this.capped || 0) + 1; this.#targets(); }
    else if (this.fastT > 9000 && this.scale < 1 && (this.capped || 0) < 3) { this.scale = Math.min(1, this.scale + 0.125); this.fastT = 0; this.#targets(); }
  }

  // ---- 繪製 -----------------------------------------------------------
  #cam(p, o) { const c = o.cam; return p.use().v4('uCam', c.x + c.sx, c.y + c.sy, 1 / c.halfW, 1 / c.halfH).v2('uRot', c.rx, c.ry).f('uTime', o.time).f('uPx', (2 * c.halfW) / this.scene.w); }
  #light(p, o) { return p.v3('uKey', KEY).v3('uKeyC', o.grade.key).v3('uAmb', o.grade.amb).v3('uAccent', o.grade.accent).v4('uLamp', o.lamp[0], o.lamp[1], o.lamp[2], 0).v3('uLampC', o.lampC).tex('uCol', this.lib.color, this.gl.TEXTURE_2D_ARRAY).tex('uAux', this.lib.aux, this.gl.TEXTURE_2D_ARRAY); }
  #lines(s, o) { if (s.n < 3) return; const gl = this.gl; this.#cam(this.p.line, o); gl.bindVertexArray(s.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, s.n); }
  #sprites(s, o) { if (!s.n) return; this.#cam(this.p.sprite, o); s.drawQuads(); }

  render(o) {
    const gl = this.gl, { cam: c, grade: g, sky } = o;
    if (gl.isContextLost()) return;
    for (const s of [this.bodies, this.under, this.over, this.back, this.front]) s.upload();
    const A = SECTORS[g.a], B = SECTORS[g.b], lat = c.y * 0.12;

    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.bgT.bind(); gl.bindVertexArray(this.empty);
    this.p.bg.use().v2('uHalf', c.halfW, c.halfH).v2('uRot', c.rx, c.ry).f('uTime', o.time).f('uPanA', c.x * 0.11 + g.a * 700).f('uPanB', c.x * 0.11 + g.b * 700).f('uMix', g.mix).f('uSkyScale', sky.scale).f('uLat', lat)
      .tex('uNebA', this.lib.neb(g.a)).tex('uNebB', this.lib.neb(g.b)).v3('uBaseA', A.base).v3('uBaseB', B.base).m3('uSky', sky.m).v2('uGain', A.gain, B.gain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    (this.ms || this.scene).bind();
    this.lib.copy.use().tex('uT', this.bgT.tex).f('uFlip', 0).f('uLod', 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    this.#cam(this.p.star, o).m3('uSky', sky.m).f('uSkyScale', sky.scale).f('uLat', lat).f('uDim', o.starK ?? 1);
    gl.bindVertexArray(this.stars); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.small ? 9000 : this.starCount);

    if (this.signs.length) { const p = this.#cam(this.p.sign, o); gl.bindVertexArray(this.empty); for (const s of this.signs) { p.tex('uT', s.tex).v4('uRect', s.x, s.y, s.w / 2, s.h / 2).v3('uC', s.c).f('uA', s.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    this.#lines(this.back, o); this.#sprites(this.under, o);
    if (this.bodies.n) { this.#light(this.#cam(this.p.body, o), o).f('uTexH', this.lib.h); this.bodies.drawQuads(); }

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
    this.#light(this.#cam(this.p.rock, o), o);
    for (const r of this.rocks) if (r.s.n) { r.s.upload(); gl.bindVertexArray(r.s.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, r.count, r.s.n); }
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND);

    if (o.void && o.void[3] > 0.01) { this.#cam(this.p.void, o).v4('uDisc', ...o.void).v3('uAccent', g.accent); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    this.#lines(this.front, o); this.#sprites(this.over, o);
    gl.disable(gl.BLEND);
    if (this.ms) this.ms.resolve(this.scene);

    // 泛光
    gl.bindVertexArray(this.empty);
    let src = this.scene; this.p.down.use();
    this.mips.forEach((m, i) => { m.bind(); this.p.down.tex('uT', src.tex).v2('uPxl', 1 / src.w, 1 / src.h).f('uFirst', i ? 0 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); src = m; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.p.up.use();
    for (let i = this.mips.length - 1; i > 0; i--) { const from = this.mips[i], to = this.mips[i - 1]; to.bind(); this.p.up.tex('uT', from.tex).v2('uPxl', 1 / from.w, 1 / from.h).f('uK', 1); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h);
    this.p.final.use().tex('uScene', this.scene.tex).tex('uBloom', this.mips[0].tex).v2('uHalf', c.halfW, c.halfH).v2('uRes', this.w, this.h).f('uTime', o.time)
      .f('uBloomK', o.bloom ?? 0.085).f('uAberr', o.aberr || 0).f('uExpo', o.expo ?? 1).f('uFlash', o.flash || 0).v3('uFlashC', o.flashC || [1, 1, 1]).v2('uFlashP', o.lamp[0], o.lamp[1]).f('uGrey', o.grey || 0).f('uSat', o.sat ?? 1.08).f('uGrain', 0.018)
      .v4s('uLens', this.lens).v4s('uWave', this.wave).v3('uLift', g.lift).v3('uTintHi', g.hi);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
