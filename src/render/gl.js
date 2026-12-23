// WebGL2 的薄包裝：編譯、uniform 快取、離屏畫布、動態頂點緩衝。

export function createGL(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  const hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');
  const samples = hdr ? gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) : gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES);
  return { gl, hdr, maxSamples: samples && samples.length ? samples[0] : 0 };
}

export class Program {
  constructor(gl, name, vs, fs) {
    this.gl = gl; this.name = name; this.u = {}; this.units = {};
    const p = (this.id = gl.createProgram());
    this.shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DArray;\n' + src);
      gl.compileShader(s); gl.attachShader(p, s); return s;
    });
    gl.linkProgram(p);
  }

  /** 連結結果延後檢查，讓驅動程式能平行編譯所有著色器 */
  finish() {
    const { gl, id } = this;
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = this.shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') + (gl.getProgramInfoLog(id) || '');
      throw new Error(`著色器 ${this.name} 編譯失敗：${log}`);
    }
    let unit = 0;
    gl.useProgram(id);
    for (let i = 0, n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const info = gl.getActiveUniform(id, i), key = info.name.replace('[0]', '');
      this.u[key] = gl.getUniformLocation(id, info.name);
      if (info.type === gl.SAMPLER_2D || info.type === gl.SAMPLER_2D_ARRAY) { this.units[key] = unit; gl.uniform1i(this.u[key], unit++); }
    }
    return this;
  }

  use() { this.gl.useProgram(this.id); return this; }
  f(k, v) { this.gl.uniform1f(this.u[k] ?? null, v); return this; }
  i(k, v) { this.gl.uniform1i(this.u[k] ?? null, v); return this; }
  v2(k, a, b) { this.gl.uniform2f(this.u[k] ?? null, a, b); return this; }
  v3(k, v) { this.gl.uniform3f(this.u[k] ?? null, v[0], v[1], v[2]); return this; }
  v4(k, a, b, c, d) { this.gl.uniform4f(this.u[k] ?? null, a, b, c, d); return this; }
  v4s(k, arr) { this.gl.uniform4fv(this.u[k] ?? null, arr); return this; }
  m3(k, m) { this.gl.uniformMatrix3fv(this.u[k] ?? null, false, m); return this; }
  tex(k, t, target = this.gl.TEXTURE_2D) {
    const n = this.units[k]; if (n === undefined) return this;
    this.gl.activeTexture(this.gl.TEXTURE0 + n); this.gl.bindTexture(target, t); return this;
  }
}

export function texture(gl, w, h, internal, format, type, { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, data = null } = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}

export class Target {
  constructor(gl, w, h, hdr, { small = false } = {}) {
    this.gl = gl; this.w = w; this.h = h;
    this.tex = hdr
      ? (small ? texture(gl, w, h, gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT) : texture(gl, w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT))
      : texture(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    this.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }
  bind() { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fb); this.gl.viewport(0, 0, this.w, this.h); }
  free() { this.gl.deleteTexture(this.tex); this.gl.deleteFramebuffer(this.fb); }
}

/** 多重取樣的場景畫布（含深度），畫完再 resolve 到一般貼圖 */
export class MsaaTarget {
  constructor(gl, w, h, hdr, samples) {
    this.gl = gl; this.w = w; this.h = h;
    this.color = gl.createRenderbuffer(); this.depth = gl.createRenderbuffer(); this.fb = gl.createFramebuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT16, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.color);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    this.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }
  bind() { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fb); this.gl.viewport(0, 0, this.w, this.h); }
  resolve(to) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.fb);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, to.w, to.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  }
  free() { const gl = this.gl; gl.deleteRenderbuffer(this.color); gl.deleteRenderbuffer(this.depth); gl.deleteFramebuffer(this.fb); }
}

/** 每幀重填的頂點資料。attrs: [位置, 分量數] */
export class Stream {
  constructor(gl, floats, attrs, { instanced = false } = {}) {
    this.gl = gl; this.data = new Float32Array(floats); this.n = 0;
    this.stride = attrs.reduce((a, [, c]) => a + c, 0); this.max = Math.floor(floats / this.stride);
    this.buf = gl.createBuffer(); this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    if (instanced) { gl.bindBuffer(gl.ARRAY_BUFFER, quad(gl)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    let o = 0;
    for (const [loc, c] of attrs) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, c, gl.FLOAT, false, this.stride * 4, o * 4);
      if (instanced) gl.vertexAttribDivisor(loc, 1);
      o += c;
    }
    gl.bindVertexArray(null);
  }
  reset() { this.n = 0; }
  get at() { return this.n * this.stride; }
  get full() { return this.n >= this.max; }
  upload() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * this.stride);
  }
  drawQuads() { if (!this.n) return; const gl = this.gl; gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); }
}

const quads = new WeakMap();
export function quad(gl) {
  if (!quads.has(gl)) {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); quads.set(gl, b);
  }
  return quads.get(gl);
}
