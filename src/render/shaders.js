// 所有著色器。座標慣例：world = 遊戲座標；view = 旋轉到螢幕方向、仍以遊戲單位計。

const COMMON = /* glsl */`
uniform vec4 uCam;    // 相機 x, y, 單位→裁切座標的縮放
uniform vec2 uRot;    // 螢幕旋轉（橫向 1,0；直向 0,1）
uniform float uTime;
vec2 rot(vec2 d) { return vec2(uRot.x * d.x - uRot.y * d.y, uRot.y * d.x + uRot.x * d.y); }
vec2 toView(vec2 w) { return rot(w - uCam.xy); }
vec4 clip(vec2 v) { return vec4(v * uCam.zw, 0., 1.); }
`;

const NOISE = /* glsl */`
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
float fbm3(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn3(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
`;

export const FULL_VS = /* glsl */`
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }
`;

// ---------------------------------------------------------------- 背景：星雲 + 真實銀河
export const BG_FS = NOISE + /* glsl */`
in vec2 vUv; out vec4 o;
uniform vec2 uHalf, uRot; uniform float uTime, uPanA, uPanB, uMix, uSkyScale, uLat;
uniform sampler2D uNebA, uNebB; uniform vec3 uBaseA, uBaseB; uniform mat3 uSky; uniform vec2 uGain;
vec3 neb(sampler2D t, vec2 q, float pan) {
  vec2 uv = vec2((q.x + pan) / 2300., q.y / 1150. + .5);
  vec2 w = vec2(vn(uv * 5. + uTime * .013), vn(uv * 5. + 9. - uTime * .011)) - .5;
  vec3 a = texture(t, uv + w * .022).rgb;
  // 第二層取同一張圖的另一處、移動較慢，疊出縱深
  vec3 b = texture(t, uv.yx * vec2(.55, .8) + vec2(.31 + pan / 9000., .17) - w * .015).rgb;
  a *= a; b *= b;
  return a + b * .38;
}
void main() {
  vec2 v = (vUv * 2. - 1.) * uHalf;
  vec2 q = vec2(uRot.x * v.x + uRot.y * v.y, -uRot.y * v.x + uRot.x * v.y);
  q.y += uLat;
  vec3 n = vec3(0.);
  if (uMix < .999) n += neb(uNebA, q, uPanA) * (1. - uMix) * uGain.x;
  if (uMix > .001) n += neb(uNebB, q, uPanB) * uMix * uGain.y;
  // 細節：沿著氣流扭曲的細絲，讓放大後的星雲仍有紋理
  vec2 dq = (q + vec2(uPanA, 0.)) * .0085; vec2 dw = vec2(fbm(dq + 3.7), fbm(dq * 1.1 + 11.3)) - .5;
  float fil = fbm(dq * 2.1 + dw * 3.4 + uTime * .006); n *= .42 + 1.25 * smoothstep(.22, .74, fil);
  vec3 base = mix(uBaseA, uBaseB, uMix);
  vec3 c = base * (.75 + .5 * (1. - length(v / uHalf) * .7)) + n * .3;
  // 視線方向換回赤道座標，再對銀河北極取夾角，得到真正的銀河帶
  vec3 e = normalize(vec3(q / uSkyScale, 1.)) * uSky;
  float sb = dot(e, vec3(-.8677, -.1981, .4560)), gc = .5 + .5 * dot(e, vec3(-.0549, -.8734, -.4838));
  float f = fbm3(e * 7.), f2 = fbm3(e * 19. + 4.);
  float band = exp(-sb * sb * 34.) * (.25 + .95 * gc * gc * gc);
  float rift = smoothstep(.0, .16, abs(sb + (f - .5) * .22)) * .75 + .25;
  c += band * rift * (f * .8 + f2 * .7) * vec3(.62, .66, .86) * .085;
  o = vec4(c, 1.);
}`;

// ---------------------------------------------------------------- 真實星點（耶魯亮星表）
export const STAR_VS = COMMON + /* glsl */`
layout(location = 0) in vec2 aQ; layout(location = 1) in vec3 aDir; layout(location = 2) in vec2 aMT;
uniform mat3 uSky; uniform float uSkyScale, uPx, uLat, uDim;
out vec2 vQ; out vec3 vC; out float vB;
vec3 kelvin(float k) { // 色溫的粗略近似，刻意加一點飽和
  return k < 6600. ? mix(vec3(1., .52, .25), vec3(1., .96, .92), smoothstep(2400., 6600., k)) : mix(vec3(1., .96, .92), vec3(.58, .72, 1.), smoothstep(6600., 14000., k)); }
void main() {
  vec3 v = uSky * aDir;
  if (v.z < .2) { gl_Position = vec4(3., 3., 3., 1.); return; }
  float mag = aMT.x * 8.5 - 1.5, flux = pow(10., -.4 * (mag - 2.5));
  float id = fract(dot(aDir, vec3(91.7, 37.3, 53.1)));
  float tw = 1. + .28 * sin(uTime * (1.5 + id * 4.) + id * 60.) * (.35 + .65 * step(mag, 4.5));
  vec2 p = v.xy / v.z * uSkyScale; p.y -= uLat;
  float s = max(uPx, .55) * (1.75 + 2.5 * pow(flux, .33));
  vB = clamp(flux * 1.6 + .10, 0., 9.) * smoothstep(8.2, 5.2, mag) * 2.2 * tw * uDim; vC = kelvin(2000. + aMT.y * 25500.); vQ = aQ;
  gl_Position = clip(rot(p) + aQ * s * 2.2);
}`;
export const STAR_FS = /* glsl */`
in vec2 vQ; in vec3 vC; in float vB; out vec4 o;
void main() {
  float r = dot(vQ, vQ); if (r > 1.) discard;
  float core = exp(-r * 11.), sp = max(0., 1. - abs(vQ.x) * 1.05) * exp(-abs(vQ.y) * 24.) + max(0., 1. - abs(vQ.y) * 1.05) * exp(-abs(vQ.x) * 24.);
  vec3 c = mix(vC, vec3(1.), core * .55) * core + vC * sp * smoothstep(1.2, 5., vB) * .16;
  o = vec4(c * vB * (1. - r), 0.);
}`;

// ---------------------------------------------------------------- 星球、星環、黑洞（全部是片段著色器裡的解析球）
export const BODY_VS = COMMON + /* glsl */`
layout(location = 0) in vec2 aQ;
layout(location = 1) in vec4 aPos;   // x, y, 半徑, 種類(0 星球 2 黑洞 3 火塔)
layout(location = 2) in vec4 aRot;   // 自轉角, 軸傾, 貼圖層, 光環外徑
layout(location = 3) in vec4 aRing;  // 環傾角, 環滾轉, 裂痕 0~1, 高亮 0~1
layout(location = 4) in vec4 aTint;  // 大氣色 rgb, 淡入
out vec2 vL; flat out vec4 vPos, vRot, vRing, vTint; flat out vec2 vC; flat out float vPx;
uniform float uPx;
void main() {
  float ext = aPos.w == 2. ? 5.2 : aPos.w == 3. ? 3.6 : max(1.62, aRot.w * 1.04);
  vec2 c = toView(aPos.xy);
  if (aRing.z > 0.) c += vec2(sin(uTime * 71. + aPos.x), sin(uTime * 83. + aPos.y)) * aRing.z * aRing.z * 2.6;
  vL = aQ * ext; vPos = aPos; vRot = aRot; vRing = aRing; vTint = aTint; vC = c; vPx = uPx / aPos.z;
  gl_Position = clip(c + vL * aPos.z);
}`;
export const BODY_FS = NOISE + /* glsl */`
in vec2 vL; flat in vec4 vPos, vRot, vRing, vTint; flat in vec2 vC; flat in float vPx; out vec4 o;
uniform sampler2DArray uCol, uAux; uniform float uTime, uTexH; uniform vec3 uKey, uKeyC, uAmb, uAccent; uniform vec4 uLamp; uniform vec3 uLampC;
mat2 r2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

vec4 ringAt(vec2 p, out float rr) { // 環面上的點 → 顏色與不透明度
  rr = length(p); float t = (rr - 1.22) / (vRot.w - 1.22);
  if (t < 0. || t > 1.) return vec4(0.);
  float n = vn(vec2(t * 26. + vRot.z * 7., .5)) * .6 + vn(vec2(t * 71., 3.)) * .4;
  float gap = 1. - smoothstep(.03, .0, abs(t - .62)) * .85;
  float a = smoothstep(0., .07, t) * smoothstep(1., .9, t) * (.25 + .75 * n) * gap;
  return vec4(mix(vTint.rgb, vec3(1., .95, .86), .55) * (.35 + .75 * n), a * .85);
}

vec4 planet(vec2 l) {
  float rad = length(l), pa = max(vPx, .002);
  vec3 col = vec3(0.); float alpha = 0.;
  vec2 toLamp = uLamp.xy - vC; float ld = length(toLamp) / vPos.z;
  vec3 L2 = normalize(vec3(toLamp / vPos.z, .75)); float lampI = uLamp.z / (1. + ld * ld * .9);
  float night = smoothstep(-.25, .35, dot(l, uKey.xy));

  if (rad < 1. + pa) {
    vec2 q = l * min(1., .9995 / max(rad, 1e-4)); float z = sqrt(max(0., 1. - dot(q, q)));
    vec3 V = vec3(q, z);
    // 轉到星球座標：先滾轉、再傾斜
    vec3 n = V; n.xy = r2(-vRot.y) * n.xy; n.yz = r2(.42) * n.yz;
    float lon = atan(n.x, n.z) + vRot.x, lat = asin(clamp(n.y, -1., 1.));
    vec3 uv = vec3(lon / 6.2831853, lat / 3.1415927 + .5, vRot.z);
    float lod = log2(max(1., uTexH / 3.1416 * vPx / max(z, .16))) - .35;
    vec4 t = textureLod(uCol, uv, lod), x = textureLod(uAux, uv, lod);
    vec2 bump = (x.xy * 2. - 1.) * 1.1;
    vec3 E = normalize(vec3(n.z, 0., -n.x) + vec3(1e-4)), N0 = cross(n, E);
    vec3 nn = normalize(n + E * bump.x - N0 * bump.y);
    nn.yz = r2(-.42) * nn.yz; nn.xy = r2(vRot.y) * nn.xy;
    float d = dot(nn, uKey), geo = dot(V, uKey);
    float dif = smoothstep(-.12, 1., d) * smoothstep(-.18, .12, geo);
    if (vRot.w > 0.) { // 星環投影在球面上
      vec3 rn = vec3(0., cos(vRing.x), sin(vRing.x)); rn.xy = r2(vRing.y) * rn.xy;
      float k = -dot(V, rn) / dot(uKey, rn);
      if (k > 0.) { float rr; vec3 h = V + uKey * k; vec4 rg = ringAt(vec2(length(h), 0.), rr); dif *= 1. - rg.a * .75; }
    }
    vec3 alb = t.rgb;
    float gloss = smoothstep(.45, .95, dot(alb, vec3(.33)));
    vec3 H = normalize(uKey + vec3(0., 0., 1.)); float spec = pow(max(0., dot(nn, H)), 42.) * (.12 + .5 * gloss) * smoothstep(0., .2, geo);
    col = alb * (uKeyC * dif * 1.55 + uAmb * (.35 + .65 * z)) + uKeyC * spec;
    float ll = max(0., dot(nn, L2) * .85 + .15);
    col += (alb * .9 + .06) * uLampC * ll * lampI;
    col += uLampC * pow(max(0., dot(nn, normalize(L2 + vec3(0., 0., 1.)))), 30.) * lampI * .35;
    float crack = vRing.z;
    vec3 glowC = mix(alb, vec3(1.), .12) * (1. + crack * 5.) + vec3(1., .5, .14) * crack * 3.;
    col += glowC * x.z * (.55 + .85 * (1. - dif) + crack * 5. * (.75 + .25 * sin(uTime * 40.)));
    // 大氣：邊緣散射，晨昏線附近最濃
    float fr = pow(1. - z, 2.6);
    col += vTint.rgb * fr * (.14 + 1.15 * smoothstep(-.35, .7, geo)) * .95;
    col += uAccent * vRing.w * fr * 1.1;
    alpha = smoothstep(1. + pa * .5, 1. - pa * .5, rad);
    col *= alpha;
  }
  float hz = max(0., rad - 1.), win = smoothstep(.6, .22, hz) * smoothstep(1. - pa, 1. + pa, rad); // 光暈在四邊形邊界前歸零
  float halo = exp(-hz * 9.) * win;
  col += vTint.rgb * halo * (.05 + .34 * night);
  col += uAccent * vRing.w * exp(-hz * 5.) * win * .3;
  col += vec3(1., .55, .18) * vRing.z * exp(-hz * 4.) * win * 1.4;

  if (vRot.w > 0.) {
    vec2 p = r2(-vRing.y) * l; float si = sin(vRing.x); vec2 h = vec2(p.x, p.y / si); float rr; vec4 rg = ringAt(h, rr);
    if (rg.a > 0.) {
      vec3 P = vec3(p, -p.y * cos(vRing.x) / si); P.xy = r2(vRing.y) * P.xy;
      float b = dot(P, uKey), c2 = dot(P, P) - 1., disc = b * b - c2;
      float lit = (b < 0. && disc > 0.) ? .1 : 1.;
      vec3 rc = rg.rgb * (uKeyC * lit * 1.05 + uAmb * .8 + uLampC * lampI * .7);
      bool front = P.z > 0.;
      if (front || rad > 1.) { col = rc * rg.a + col * (1. - rg.a); alpha = rg.a + alpha * (1. - rg.a); }
    }
  }
  return vec4(col, alpha);
}

vec4 hole(vec2 l) {
  float r = length(l), a = atan(l.y, l.x);
  float shadow = smoothstep(1.02, .96, r);
  vec3 c = vec3(0.);
  // 吸積盤：前側壓扁的盤面 + 被重力彎到上方的光環
  vec2 p = r2(-vRing.y) * l; vec2 d = vec2(p.x, p.y / .27); float dr = length(d), da = atan(d.y, d.x);
  float sw = fbm(vec2(dr * 2.6 - uTime * .25, (da + 9. / (dr + .6) - uTime * 1.7) * 1.5));
  float disk = smoothstep(1.35, 1.7, dr) * smoothstep(4.4, 2., dr);
  float dop = 1. + .75 * sin(da + 1.57);
  vec3 hot = mix(uAccent, vec3(1., .93, .82), smoothstep(3.4, 1.5, dr));
  float front = step(p.y, 0.) + step(1.02, r) * step(0., p.y);
  vec3 dk = hot * disk * (.25 + 1.5 * sw * sw) * dop * dop * 1.5 * min(1., front);
  float arc = exp(-pow((r - 1.32) * 5.2, 2.)) * (.55 + .45 * sin(a - vRing.y + 1.57)) + exp(-pow((r - 1.07) * 26., 2.)) * 1.7;
  c = dk + mix(uAccent, vec3(1.), .5) * arc * (.75 + .5 * fbm(vec2(a * 3. + uTime * .6, r * 4.)));
  c += uAccent * exp(-max(0., r - 1.) * 1.7) * .1 * (1. - shadow);
  float al = max(shadow, clamp(disk * .5 * min(1., front), 0., .8));
  if (p.y > 0. || disk < .02) c *= 1. - shadow; else c = mix(c, c * .9, shadow);
  float fade = smoothstep(5.2, 3.4, r);
  c += uAccent * vRing.w * exp(-abs(r - 1.6) * 3.) * .5;
  return vec4(c * fade, al * fade);
}

vec4 pylon(vec2 l) { // 火塔：小而熾熱的焰心
  float r = length(l), a = atan(l.y, l.x), n = fbm(vec2(a * 1.6 + sin(a) , r * 2.2 - uTime * 1.6));
  float body = smoothstep(1.05, .8, r), fl = exp(-max(0., r - .7) * (2.6 - n * 1.6)) * (.5 + n);
  vec3 c = mix(vec3(1., .2, .04), vec3(1., .85, .5), smoothstep(1.1, .1, r)) * (body * 2.2 + fl * (.6 + vRing.z * 1.8));
  return vec4(c * smoothstep(3.6, 2., r), body);
}

void main() {
  vec4 c = vPos.w == 2. ? hole(vL) : vPos.w == 3. ? pylon(vL) : planet(vL);
  o = c * vTint.a;
}`;

// ---------------------------------------------------------------- 小行星與碎片（Blender 雕出的低面數網格）
export const ROCK_VS = COMMON + /* glsl */`
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 5) in float aA;  // 法線、環境光遮蔽
layout(location = 2) in vec4 aPos; layout(location = 3) in vec4 aSpin; layout(location = 4) in vec2 aLook; // 層, 熱度
out vec3 vN, vO; out float vAo; flat out vec2 vLook; out vec2 vV;
void main() {
  vec3 ax = normalize(aSpin.xyz); float c = cos(aSpin.w), s = sin(aSpin.w);
  mat3 m = mat3(c) + (1. - c) * outerProduct(ax, ax) + s * mat3(0., ax.z, -ax.y, -ax.z, 0., ax.x, ax.y, -ax.x, 0.);
  vec3 p = m * aP; vN = m * aN; vO = aP; vAo = aA; vLook = aLook;
  vV = toView(aPos.xy) + p.xy * aPos.z;
  gl_Position = clip(vV); gl_Position.z = -p.z * .3;
}`;
export const ROCK_FS = /* glsl */`
in vec3 vN, vO; in float vAo; flat in vec2 vLook; in vec2 vV; out vec4 o;
uniform sampler2DArray uCol; uniform vec3 uKey, uKeyC, uAmb, uAccent, uLampC; uniform vec4 uLamp;
void main() {
  vec3 N = normalize(vN), d = normalize(vO);
  vec3 t = textureLod(uCol, vec3(atan(d.x, d.z) / 6.2831853 * 2., asin(d.y) / 3.1415927 + .5, vLook.x), 2.2).rgb;
  vec2 tl = (uLamp.xy - vV) / 60.; float li = uLamp.z / (1. + dot(tl, tl) * .8);
  vec3 a = t * (.35 + .65 * vAo);
  vec3 c = a * (uKeyC * max(0., dot(N, uKey)) * 1.7 + uAmb * .9) + a * uLampC * li * max(0., dot(N, normalize(vec3(tl, .7))));
  c += uAccent * pow(1. - max(0., N.z), 3.) * .16 * vAo;
  c += vec3(1., .42, .1) * vLook.y * (.4 + 1.6 * pow(1. - vAo, 2.)) * 2.;
  o = vec4(c, 1.);
}`;

// ---------------------------------------------------------------- 線與帶：引力弦、彗尾、邊界弦、星宿連線、火弦
export const LINE_VS = COMMON + /* glsl */`
layout(location = 0) in vec4 aA;   // x, y, 橫向 -1~1, 沿線參數
layout(location = 1) in vec4 aC; layout(location = 2) in float aK;
out vec2 vU; out vec4 vC; flat out float vK;
void main() { vU = aA.zw; vC = aC; vK = aK; gl_Position = clip(toView(aA.xy)); }`;
export const LINE_FS = NOISE + /* glsl */`
in vec2 vU; in vec4 vC; flat in float vK; out vec4 o; uniform float uTime;
void main() {
  float s = min(1., abs(vU.x)), g; // 多重取樣可能外插到 1 以外，先夾住避免 pow 出現 NaN
  vec3 c = vC.rgb;
  if (vK < .5) g = exp(-s * s * 60.) * 1.3 + exp(-s * 5.) * .28 * (1. - s);            // 發光細線
  else if (vK < 1.5) {                                                                  // 彗尾
    float n = vn(vec2(vU.y * 13. - uTime * 5., vU.x * 3. + 7.)), n2 = vn(vec2(vU.y * 31. - uTime * 11., vU.x * 7.));
    g = pow(1. - s, 1.7) * (.45 + .75 * n * n2 * 2.) ; c = mix(c, vec3(1.), pow(1. - s, 7.) * .3 * vC.a);
  } else if (vK < 2.5) g = exp(-s * s * 9.) * smoothstep(.32, .5, abs(fract(vU.y) - .5) + .18); // 虛線
  else if (vK < 3.5) {                                                                  // 火弦
    float n = fbm(vec2(vU.y * 7., uTime * 3.2)) - .5, m = abs(vU.x + n * .55);
    g = exp(-m * 15.) * 3.2 + exp(-m * 3.6) * .7 * (1. - s) * (.6 + vn(vec2(vU.y * 22. + uTime * 9., uTime * 4.)));
    c = mix(c, vec3(1., .93, .72), exp(-m * 19.));
  } else g = 1. - smoothstep(.55, 1., s);                                               // 實線
  o = vec4(c * g * vC.a, 0.);
}`;

// ---------------------------------------------------------------- 光點精靈：粒子、星屑、光暈、準星
export const SPRITE_VS = COMMON + /* glsl */`
layout(location = 0) in vec2 aQ; layout(location = 1) in vec4 aP; layout(location = 2) in vec2 aR; layout(location = 3) in vec4 aC;
out vec2 vQ; out vec4 vC; flat out vec2 vK; out float vPxr; uniform float uPx;
void main() {
  float c = cos(aR.x), s = sin(aR.x); vec2 q = aQ * aP.zw; vQ = aQ; vC = aC; vK = vec2(aR.y, aP.z / max(aP.w, .001)); vPxr = uPx / aP.w;
  gl_Position = clip(toView(aP.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y)));
}`;
export const SPRITE_FS = NOISE + /* glsl */`
in vec2 vQ; in vec4 vC; flat in vec2 vK; in float vPxr; out vec4 o; uniform float uTime;
void main() {
  float r = length(vQ), k = vK.x, g = 0.; vec3 c = vC.rgb;
  if (r > 1. && k < 6.5) discard;
  if (k < .5) { g = exp(-r * r * 5.) * (1. - r * r); c = mix(c, vec3(1.), exp(-r * r * 22.) * .6); }                    // 柔光點
  else if (k < 1.5) {                                                                                                   // 四芒星
    vec2 a = abs(vQ); float sp = exp(-a.y * 26.) * pow(1. - min(1., a.x), 2.) + exp(-a.x * 26.) * pow(1. - min(1., a.y), 2.);
    g = exp(-r * r * 30.) * 1.6 + sp * .9 + exp(-r * 6.) * .22; c = mix(c, vec3(1.), exp(-r * r * 60.) * .8);
  }
  else if (k < 2.5) { float w = max(.03, vPxr * 1.4); g = exp(-pow((r - .86) / w, 2.)) + exp(-abs(r - .86) * 14.) * .22; } // 圓環
  else if (k < 3.5) g = pow(max(0., 1. - abs(vQ.y)), 3.) * (1. - vQ.x * vQ.x);                                          // 火花（拉長）
  else if (k < 4.5) {                                                                                                   // 準星：四段弧
    float a = atan(vQ.y, vQ.x); float seg = smoothstep(.0, .12, abs(fract(a / 6.2831853 * 4. + .5) - .5) - .2);
    float w = max(.02, vPxr * 1.3); g = exp(-pow((r - .9) / w, 2.)) * seg;
  }
  else if (k < 5.5) { // 能量弧：種類 5.0~5.49 的小數部分是進度
    float a = fract(atan(vQ.x, vQ.y) / 6.2831853 + 1.), p = (k - 5.) * 2.02; float w = max(.035, vPxr * 1.3);
    float on = smoothstep(p, p - .012, a); g = exp(-pow((r - .88) / w, 2.)) * (on + .13); }
  else { float n = fbm(vQ * 2.4 + uTime * .2); g = smoothstep(1., .1, r + (n - .5) * .9) * .5; }                        // 煙塵
  o = vec4(c * g * vC.a, 0.);
}`;

// ---------------------------------------------------------------- 立在星空裡的宿名
export const SIGN_VS = COMMON + /* glsl */`
uniform vec4 uRect; out vec2 vUv;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vUv = vec2(q.x, -q.y) * .5 + .5; gl_Position = clip(toView(uRect.xy) + q * uRect.zw); }`;
export const SIGN_FS = NOISE + /* glsl */`
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec3 uC; uniform float uA;
void main() { // 金泥：筆畫裡濃淡不勻，邊緣略有剝落
  float t = texture(uT, vUv).r; if (t < .004) discard;
  float n = fbm(vUv * vec2(11., 17.) + 3.), f = vn(vUv * vec2(150., 230.)); t = smoothstep(.12 + .3 * f * smoothstep(.42, .75, n), .85, t);
  float k = uA * (.42 + .95 * smoothstep(.18, .8, n)) * (.86 + .28 * f);
  o = vec4(uC * t * k, t * uA * .6);
}`;

// ---------------------------------------------------------------- 蝕：從背後追來的巨大黑日與日冕
export const VOID_VS = COMMON + /* glsl */`
uniform vec4 uDisc; out vec2 vP;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vP = q * 1.5; gl_Position = clip(toView(uDisc.xy + vP * uDisc.z)); }`;
export const VOID_FS = NOISE + /* glsl */`
in vec2 vP; out vec4 o; uniform vec4 uDisc; uniform float uTime; uniform vec3 uAccent;
void main() {
  float r = length(vP), a = atan(vP.y, vP.x), e = (r - 1.) * uDisc.z; // 距離黑日邊緣（遊戲單位）
  if (e > 420.) discard;
  float w = fbm(vec2(a * 46., e * .012 - uTime * .7)), w2 = fbm(vec2(a * 120. + 3., e * .02 - uTime * 1.3));
  float edge = e + (w - .5) * 34.;
  float body = smoothstep(7., -5., edge);
  float ray = pow(max(0., w * 1.25 - .15), 2.) * exp(-max(0., e) / 95.) + pow(w2, 3.) * exp(-max(0., e) / 52.) * 1.2;
  float rim = exp(-abs(edge) / 6.5);
  vec3 c = mix(vec3(1., .33, .12), vec3(1., .86, .66), rim) * (rim * 1.9 + ray * 1.15 * step(0., edge)) ;
  float inner = pow(vn(vec2(a * 60., e * .02 + uTime * .5)), 4.) * exp(min(0., e) / 60.) * step(e, 0.);
  c += vec3(.5, .06, .03) * inner;
  float haze = exp(-max(0., e) / 130.) * .55;
  o = vec4(c * uDisc.w, max(body, haze * .6) * min(1., uDisc.w * 1.4));
}`;

// ---------------------------------------------------------------- 後製
export const DOWN_FS = /* glsl */`
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPxl; uniform float uFirst;
vec3 s(float x, float y) { return texture(uT, vUv + vec2(x, y) * uPxl).rgb; }
float k(vec3 c) { return 1. / (1. + max(c.r, max(c.g, c.b))); }
void main() {
  vec3 a = s(-2., 2.), b = s(0., 2.), c = s(2., 2.), d = s(-2., 0.), e = s(0., 0.), f = s(2., 0.), g = s(-2., -2.), h = s(0., -2.), i = s(2., -2.), j = s(-1., 1.), l = s(1., 1.), m = s(-1., -1.), n = s(1., -1.);
  if (uFirst > .5) { // 第一層用亮度加權平均，避免單一亮點閃爍
    vec3 q0 = (j + l + m + n) * .25, q1 = (a + b + d + e) * .25, q2 = (b + c + e + f) * .25, q3 = (d + e + g + h) * .25, q4 = (e + f + h + i) * .25;
    float w0 = k(q0) * .5, w1 = k(q1) * .125, w2 = k(q2) * .125, w3 = k(q3) * .125, w4 = k(q4) * .125;
    vec3 r = (q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4) / (w0 + w1 + w2 + w3 + w4);
    o = vec4(clamp(r, vec3(0.), vec3(40.)), 1.);
  } else o = vec4(e * .125 + (a + c + g + i) * .03125 + (b + d + f + h) * .0625 + (j + l + m + n) * .125, 1.);
}`;
export const UP_FS = /* glsl */`
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPxl; uniform float uK;
void main() {
  vec3 c = texture(uT, vUv).rgb * 4.; vec2 p = uPxl;
  c += (texture(uT, vUv + vec2(p.x, 0.)).rgb + texture(uT, vUv - vec2(p.x, 0.)).rgb + texture(uT, vUv + vec2(0., p.y)).rgb + texture(uT, vUv - vec2(0., p.y)).rgb) * 2.;
  c += texture(uT, vUv + p).rgb + texture(uT, vUv - p).rgb + texture(uT, vUv + vec2(p.x, -p.y)).rgb + texture(uT, vUv + vec2(-p.x, p.y)).rgb;
  o = vec4(c / 16. * uK, 1.);
}`;
export const FINAL_FS = NOISE + /* glsl */`
in vec2 vUv; out vec4 o;
uniform sampler2D uScene, uBloom; uniform vec2 uHalf, uRes; uniform float uTime, uBloomK, uAberr, uExpo, uFlash, uGrey, uSat, uGrain;
uniform vec4 uLens[4];   // x, y（view 座標）, 半徑, 強度：黑洞
uniform vec4 uWave[4];   // x, y, 目前半徑, 強度：震波
uniform vec3 uLift, uTintHi, uFlashC; uniform vec2 uFlashP;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  vec2 p = (vUv * 2. - 1.) * uHalf, off = vec2(0.);
  for (int i = 0; i < 4; i++) {
    if (uLens[i].w > 0.) { vec2 d = p - uLens[i].xy; float r = length(d) + 1e-3, R = uLens[i].z; off -= d / r * R * R * uLens[i].w / max(r, R * .9) * smoothstep(R * 9., R * 2., r) * smoothstep(R * .3, R * 1.05, r); }
    if (uWave[i].w > 0.) { vec2 d = p - uWave[i].xy; float r = length(d) + 1e-3, x = (r - uWave[i].z) / (16. + uWave[i].z * .12); off -= d / r * exp(-x * x) * uWave[i].w; }
  }
  vec2 uv = vUv + off / uHalf * .5;
  vec2 ca = (vUv - .5) * uAberr;
  vec3 c = uAberr > .0002 ? vec3(texture(uScene, uv + ca).r, texture(uScene, uv).g, texture(uScene, uv - ca).b) : texture(uScene, uv).rgb;
  c += texture(uBloom, uv).rgb * uBloomK;
  c *= uExpo;
  vec2 q = vUv - .5; c *= 1. - dot(q, q) * .85;
  c = aces(c);
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, uSat * (1. - uGrey));
  c = c * mix(vec3(1.), uTintHi, l * .5) + uLift * (1. - l) * .5;
  if (uFlash > .002) { float d = length(p - uFlashP) / 430.; c = 1. - (1. - c) * (1. - uFlashC * min(1., uFlash * (.16 + 1.25 * exp(-d * d)))); } // 以彗星為中心的閃光
  c = pow(max(c, 0.), vec3(1. / 2.2));
  c += (hash(vUv * uRes + fract(uTime) * 61.) - .5) * (uGrain + 1. / 255.);
  o = vec4(c, 1.);
}`;

// ---------------------------------------------------------------- 載入時一次性：由高度圖推導法線，連同發光遮罩存進貼圖陣列
export const DERIVE_FS = /* glsl */`
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPxl;
float h(vec2 u) { u = vec2(fract(u.x), clamp(u.y, .002, .998)); return texture(uT, vec2(u.x, u.y * .5)).r; }
void main() {
  vec2 u = vec2(vUv.x, 1. - vUv.y), e = uPxl;
  float x = (h(u + vec2(e.x, 0.)) - h(u - vec2(e.x, 0.))) * 2. + h(u + e) - h(u + vec2(-e.x, e.y)) + h(u + vec2(e.x, -e.y)) - h(u - e);
  float y = (h(u - vec2(0., e.y)) - h(u + vec2(0., e.y))) * 2. + h(u - e) - h(u + vec2(-e.x, e.y)) + h(u + vec2(e.x, -e.y)) - h(u + e);
  float g = texture(uT, vec2(u.x, .5 + clamp(u.y, .002, .998) * .5)).r;
  o = vec4(clamp(vec2(-x, y) * .85 + .5, 0., 1.), g, h(u));
}`;
export const COPY_FS = /* glsl */`
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform float uFlip, uLod; void main() { o = textureLod(uT, vec2(vUv.x, uFlip > .5 ? 1. - vUv.y : vUv.y), uLod); }`;
