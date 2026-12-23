// 一個按鍵：滑鼠、觸控、鍵盤、手把全部變成「按住 / 放開」。

const KEYS = new Set(['Space', 'Enter', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'KeyJ', 'KeyK', 'KeyZ', 'KeyX']);

export class Input {
  constructor(stage, { press, key, menu }) {
    this.hold = false; this.tap = false; this.pointers = new Set(); this.keys = new Set(); this.pad = false; this.start = false; this.dead = false; this.press = press; this.menu = menu;
    const down = (src) => { this.tap = true; this.#sync(); press(src); };
    stage.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); this.pointers.add(e.pointerId); try { stage.setPointerCapture(e.pointerId); } catch { /* 指標已離開 */ } down('pointer'); });
    const up = (e) => { if (this.pointers.delete(e.pointerId)) this.#sync(); };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(n, up);
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const busy = document.querySelector('dialog[open]') || (e.target instanceof Element && e.target.closest('button, input, a, [tabindex]'));
      if (KEYS.has(e.code) && !busy) { e.preventDefault(); if (e.repeat || this.keys.has(e.code)) return; this.keys.add(e.code); down('key'); return; }
      if (!e.repeat) key(e.code, !!busy, e);
    });
    addEventListener('keyup', (e) => { if (this.keys.delete(e.code)) this.#sync(); });
    addEventListener('blur', () => { this.clear(); });
  }
  #sync() { const h = this.pointers.size > 0 || this.keys.size > 0 || this.pad; if (!h) this.dead = false; this.hold = h && !this.dead; }
  clear() { this.pointers.clear(); this.keys.clear(); this.tap = false; this.#sync(); }
  /** 這次按壓已經用在介面上，放開前都不算勾星 */
  swallow() { this.tap = false; this.dead = this.pointers.size > 0 || this.keys.size > 0 || this.pad; this.hold = false; }
  poll() {
    if (!navigator.getGamepads) return; let on = false, start = false; for (const g of navigator.getGamepads()) if (g) { for (let i = 0; i < Math.min(8, g.buttons.length); i++) if (g.buttons[i].pressed) on = true; if (g.buttons[9]?.pressed) start = true; } // 0 到 7 是面鍵與肩鍵，9 是選單鍵
    if (start !== this.start) { this.start = start; if (start) this.menu(); }
    if (on !== this.pad) { this.pad = on; if (on) { this.tap = true; this.#sync(); this.press('pad'); } else this.#sync(); }
  }
}
