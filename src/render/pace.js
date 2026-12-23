// 畫質調節：大約每秒看一次實際的幀時間，決定要用多少解析度來畫。不碰 WebGL，可以單獨測試。

const LOW = 0.5;

export class Pace {
  /** msaa：這台裝置有沒有開多重取樣 */
  constructor(msaa) { this.scale = 1; this.msaa = msaa; this.ms = 16.7; this.usual = 16.8; this.from = 0; this.good = 0; this.top = 1; this.up = 0; this.since = 99; this.win = []; this.sum = 0; }

  /** 餵入一幀花了多少毫秒。畫質有變、需要重建畫布時回傳 true */
  push(t) {
    if (t > 1000) { this.win = []; this.sum = 0; return false; } // 剛切回分頁
    this.win.push(t); this.sum += t; if (this.sum < 900 || this.win.length < 5) return false;
    // 去掉最慢的一成再平均：載入素材時偶爾停頓一下，不算裝置慢
    const w = this.win.sort((a, b) => a - b), n = w.length - Math.max(1, Math.round(w.length * 0.12)); let s = 0; for (let i = 0; i < n; i++) s += w[i];
    const ms = (this.ms = s / n); this.win = []; this.sum = 0; this.since++;
    if (ms > this.usual * 1.25) return this.#slower(ms);
    this.good = ms < 17.6 && this.scale < this.top ? this.good + 1 : 0;
    if (this.good < 10) return false;
    this.good = 0; this.up = this.scale; this.since = 0; this.scale = Math.min(1, this.scale + 0.125); return true;
  }

  #slower(ms) {
    this.good = 0; if (this.scale === 1) this.from = ms;
    if (this.since <= 5) { this.scale = this.top = this.up; this.since = 99; return true; } // 剛升上去就變慢：退回去，之後不再嘗試
    // 解析度降了很多卻沒有變快：是系統把幀率鎖住了（例如省電模式），那就還原畫質，並以這個速度為準
    if (this.scale <= 0.63 && ms > this.from * 0.9) { this.scale = 1; this.usual = ms; return true; }
    if (this.scale > LOW) { this.scale = Math.max(LOW, this.scale - (ms > 40 ? 0.25 : 0.125)); return true; }
    if (this.msaa) { this.msaa = false; return true; }
    return false;
  }
}
