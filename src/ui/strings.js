// 會被撥動的底線：主要按鈕底下是一條弦，滑過或按下時會振動。

const live = new Set(); let raf = 0;
function loop(now) {
  for (const s of live) {
    const t = (now - s.t0) / 1000, a = s.amp * Math.exp(-t * 3.6), w = 100, y = 6; let d = `M0 ${y}`;
    for (let i = 1; i <= 24; i++) { const u = i / 24; d += ` L${(u * w).toFixed(1)} ${(y + a * (Math.sin(u * Math.PI) * Math.cos(t * 62) + 0.4 * Math.sin(u * Math.PI * 2) * Math.cos(t * 124 + 1) + 0.2 * Math.sin(u * Math.PI * 3) * Math.cos(t * 186))).toFixed(2)}`; }
    s.path.setAttribute('d', d); if (a < 0.06) { s.path.setAttribute('d', `M0 ${y} L100 ${y}`); live.delete(s); }
  }
  raf = live.size ? requestAnimationFrame(loop) : 0;
}
export const motion = { off: false };
export function pluck(el, amp = 5) { const s = el._string; if (!s || motion.off) return; s.amp = amp; s.t0 = performance.now(); live.add(s); if (!raf) raf = requestAnimationFrame(loop); }

/** 替按鈕加上弦 */
export function stringify(el, onPluck) {
  if (el._string) return; el.insertAdjacentHTML('beforeend', '<svg class="str" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6 L100 6" vector-effect="non-scaling-stroke"/></svg>');
  el._string = { path: el.querySelector('.str path'), amp: 0, t0: 0 };
  el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !el.disabled) { pluck(el, 3.4); onPluck?.(el); } }); el.addEventListener('focus', () => { if (el.matches(':focus-visible')) pluck(el, 3); });
}
