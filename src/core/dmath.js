// 決定性數學。
// 各家瀏覽器的 Math.sin / cos / atan2 / exp 在最後幾位可能不同，會讓同一份操作紀錄
// 在別人的裝置上重播出不同結果。這裡只用四則運算、floor 與 sqrt（IEEE-754 保證一致）。

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
const HALF = 1.5707963267948966;

export function dsin(a) {
  let x = a - TAU * Math.floor((a + PI) / TAU); // 落在 [-π, π)
  if (x > HALF) x = PI - x;
  else if (x < -HALF) x = -PI - x;
  const z = x * x;
  return x * (1 + z * (-1.6666666666666666e-1 + z * (8.333333333333333e-3 + z * (-1.984126984126984e-4 +
    z * (2.7557319223985893e-6 + z * (-2.505210838544172e-8 + z * 1.6059043836821613e-10))))));
}

export function dcos(a) { return dsin(a + HALF); }

function atanUnit(z) { // |z| <= 1
  let off = 0, s = 1;
  if (z < 0) { z = -z; s = -1; }
  if (z > 0.41421356237309503) { off = 0.7853981633974483; z = (z - 1) / (z + 1); }
  const q = z * z;
  let p = 0;
  for (let k = 25; k >= 1; k -= 2) p = 1 / k - q * p;
  return s * (off + z * p);
}

export function datan2(y, x) {
  if (x === 0 && y === 0) return 0;
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  let a = ax >= ay ? atanUnit(ay / ax) : HALF - atanUnit(ax / ay);
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}

export function dexp(x) {
  const n = Math.floor(x * 1.4426950408889634 + 0.5);
  const r = x - n * 0.6931471805599453;
  let p = 1;
  for (let k = 14; k >= 1; k--) p = 1 + (r * p) / k;
  let m = n < 0 ? -n : n, b = n < 0 ? 0.5 : 2;
  while (m > 0) { if (m & 1) p *= b; b *= b; m >>= 1; }
  return p;
}

/** 每個時間步 dt、時間常數 tau 的指數逼近係數 */
export const ease = (dt, tau) => 1 - dexp(-dt / tau);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const len = (x, y) => Math.sqrt(x * x + y * y);

/** 點到線段的距離 */
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return len(px - ax - dx * t, py - ay - dy * t);
}
