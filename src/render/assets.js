// 素材載入：下載、解碼、送進 GPU。星球貼圖依星域分批載入，第一批到了就能開始玩。

import { Program, texture } from './gl.js';
import { FULL_VS, DERIVE_FS, COPY_FS } from './shaders.js';
import { LOOKS, SECTORS } from './palette.js';

export async function grab(url, type = 'arrayBuffer', tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url}：HTTP ${r.status}`);
      return await r[type]();
    } catch (e) { if (i + 1 >= tries) throw e; await new Promise((f) => setTimeout(f, 400 * (i + 1))); }
  }
}

async function bitmap(url) {
  const blob = await grab(url, 'blob');
  try { return await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
  catch { return createImageBitmap(blob); }
}

export class Library {
  constructor(gl, base, small) {
    this.gl = gl; this.base = base;
    this.w = small ? 512 : 1024; this.h = this.w / 2; this.levels = Math.log2(this.w) + 1; this.skip = small ? 1 : 0;
    this.ready = new Array(LOOKS.length).fill(false);
    this.nebula = SECTORS.map(() => null); this.jobs = new Map(); this.any = 0;
    const array = (fmt) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, this.levels, fmt, this.w, this.h, LOOKS.length);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.color = array(gl.SRGB8_ALPHA8); this.aux = array(gl.RGBA8);
    this.black = texture(gl, 1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { data: new Uint8Array([0, 0, 0, 255]) });
    this.derive = new Program(gl, 'derive', FULL_VS, DERIVE_FS); this.copy = new Program(gl, 'copy', FULL_VS, COPY_FS);
    this.fb = gl.createFramebuffer(); this.vao = gl.createVertexArray();
    this.linked = new Promise((ok) => { this.open = ok; });
  }

  /** 著色器就緒後才開始上傳貼圖；下載可以先跑 */
  finish() { this.derive.finish(); this.copy.finish(); this.open(); }

  #source(bmp, internal, wrap) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap === gl.REPEAT ? gl.CLAMP_TO_EDGE : wrap);
    return t;
  }

  /** 把 2D 貼圖逐層 mip 複製進陣列的某一層 */
  #store(src, array, layer, flip, skip) {
    const gl = this.gl;
    this.copy.use().tex('uT', src).f('uFlip', flip ? 1 : 0);
    for (let l = 0; l < this.levels; l++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, array, l, layer);
      gl.viewport(0, 0, Math.max(1, this.w >> l), Math.max(1, this.h >> l));
      this.copy.f('uLod', l + skip); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  async #look(i) {
    if (this.ready[i]) return;
    const n = LOOKS[i], [c, x] = await Promise.all([bitmap(`${this.base}planets/${n}_c.webp`), bitmap(`${this.base}planets/${n}_x.webp`)]);
    await this.linked;
    const gl = this.gl;
    if (gl.isContextLost()) return;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.vao); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    const src = this.#source(c, gl.SRGB8_ALPHA8, gl.REPEAT);
    this.#store(src, this.color, i, true, this.skip); gl.deleteTexture(src);
    // 由高度圖推導法線，先存成 2D 貼圖做 mip，再放進陣列
    const raw = this.#source(x, gl.RGBA8, gl.REPEAT);
    const mid = texture(gl, this.w, this.h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { filter: gl.LINEAR, wrap: gl.REPEAT });
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mid, 0); gl.viewport(0, 0, this.w, this.h);
    this.derive.use().tex('uT', raw).v2('uPxl', 1 / this.w, 1 / this.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, mid); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.#store(mid, this.aux, i, false, 0);
    gl.deleteTexture(raw); gl.deleteTexture(mid); c.close?.(); x.close?.();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.ready[i] = true; this.any = i;
  }

  async #neb(s) {
    if (this.nebula[s]) return;
    const b = await bitmap(`${this.base}nebula/${SECTORS[s].nebula}.webp`);
    if (this.gl.isContextLost()) return;
    this.nebula[s] = this.#source(b, this.gl.RGBA8, this.gl.MIRRORED_REPEAT); b.close?.();
  }

  /** 載入某個星域需要的全部貼圖；重複呼叫只會做一次 */
  sector(s) {
    if (!this.jobs.has(s)) {
      const ids = [0, 1, 2, 3].map((k) => s * 4 + k);
      const job = Promise.all([this.#neb(s), ...ids.map((i) => this.#look(i)), s === 1 || s === 3 ? this.#look(11) : null]).catch((e) => { this.jobs.delete(s); throw e; });
      this.jobs.set(s, job);
    }
    return this.jobs.get(s);
  }

  layer(look) {
    if (this.ready[look]) return look;
    const s = Math.floor(look / 4) * 4;
    for (let k = 0; k < 4; k++) if (this.ready[s + k]) return s + k;
    return this.any;
  }

  neb(s) { return this.nebula[s] || this.nebula.find(Boolean) || this.black; }
}

/** 解析 rocks.bin，建立每種小行星的頂點緩衝 */
export function rockMeshes(gl, buf) {
  const dv = new DataView(buf); let o = 4; const out = [];
  for (let i = 0, n = dv.getUint32(0, true); i < n; i++) {
    const count = dv.getUint32(o, true); o += 4;
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, o, count * 12), gl.STATIC_DRAW); o += count * 12;
    out.push({ vb, count });
  }
  return out;
}
