// 推し転の検査で使う 作り物の時計。ページの台本より先に読み込ませる。
// 待ち（setTimeout）・1コマごとの処理（requestAnimationFrame）・歩く動き（animate）を、本物の時間を待たずに順番どおり進める。
// ゲームの中身には手を入れない。列の絵だけは 描いても何も確かめられず遅いので描かない。
(() => {
  const FRAME = 48, base = 1798761600000;
  let now = 1000, n = 0, heap = [], stop = false;
  const ids = new Map();
  const less = (a, b) => a.t < b.t || (a.t === b.t && a.n < b.n);
  const push = (x) => { heap.push(x); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i, a = 2 * i + 1, b = a + 1; if (a < heap.length && less(heap[a], heap[m])) m = a; if (b < heap.length && less(heap[b], heap[m])) m = b; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return r; };
  const add = (t, f) => { const x = { t, n: ++n, f }; ids.set(x.n, x); push(x); return x.n; };
  const del = (id) => { const x = ids.get(id); if (x) { x.f = null; ids.delete(id); } };
  performance.now = () => now;
  Date.now = () => base + Math.floor(now);
  window.setTimeout = (f, ms, ...a) => add(now + Math.max(1, +ms || 0), () => f(...a));
  window.clearTimeout = del;
  window.setInterval = (f, ms, ...a) => { let id; const go = () => { f(...a); ids.set(id, x = { t: now + ms, n: id, f: go }); push(x); }; let x; id = add(now + ms, go); return id; };
  window.clearInterval = del;
  window.requestAnimationFrame = (f) => add((Math.floor(now / FRAME) + 1) * FRAME, () => f(now));
  window.cancelAnimationFrame = del;
  // 歩く動き：終わる時刻だけを正しく持つ。途中の場所は 進み具合から出せる
  class Ugoki {
    constructor(ms) { this.ms = ms; this.at = now; this.past = 0; this.playState = "running"; this.playbackRate = 1; this.finished = new Promise((r, j) => { this.r = r; this.j = j; }); this.finished.catch(() => {}); this.go();
      this.effect = { target: null, getComputedTiming: () => ({ progress: Math.min(1, this.spent() / this.ms), duration: this.ms }) }; }
    spent() { return this.past + (this.playState === "running" ? now - this.at : 0); }
    go() { this.id = add(this.at + Math.max(1, this.ms - this.past), () => { this.past = this.ms; this.playState = "finished"; this.r(this); }); }
    get currentTime() { return this.spent(); } set currentTime(v) { del(this.id); this.past = v; this.at = now; if (this.playState === "running") this.go(); }
    pause() { if (this.playState !== "running") return; this.past = this.spent(); this.playState = "paused"; del(this.id); }
    play() { if (this.playState !== "paused") return; this.playState = "running"; this.at = now; this.go(); }
    cancel() { del(this.id); if (this.playState !== "finished") this.j(new Error("cancel")); this.playState = "idle"; }
  }
  Element.prototype.animate = function (k, o) { return new Ugoki(typeof o === "number" ? o : (o && o.duration) || 1); };
  window.Image = class { set src(v) { add(now + 1, () => this.onerror && this.onerror()); } };
  addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "#qcv,#sq{display:none!important}*{transition:none!important;animation:none!important}"; document.head.appendChild(s); });
  // 1つの時刻ごとに いったん手を離して、約束ごと（Promise）の続きを全部流してから次へ進む
  const ch = new MessageChannel();
  ch.port1.onmessage = () => { if (stop) return; if (heap.length) { const t = heap[0].t; now = Math.max(now, t); const m = n; while (heap.length && heap[0].t <= t && heap[0].n <= m) { const x = pop(); if (!x.f) continue; ids.delete(x.n); x.f(); } } ch.port2.postMessage(0); };
  ch.port2.postMessage(0);
  window.__tokei = { now: () => now, stop: () => { stop = true; }, add };
})();
