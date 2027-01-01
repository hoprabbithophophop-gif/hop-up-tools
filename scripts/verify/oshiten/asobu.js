// 推し転の検査で使う 遊ぶ人の役。画面に出た物だけを押す。種で決まる返し方をする。
// kuse: 上手（合う返しを選ぶ。合う返しだけは中の表を見る）／でたらめ／てきとう（よく見逃す）／だまる（何も返さない）
window.__asobu = (seed, kuse) => {
  let s = seed >>> 0; const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const $ = (q) => document.querySelector(q), vis = (e) => e && !e.hidden && !e.closest("[hidden]"), pick = (b) => b[Math.floor(r() * b.length)];
  const reply = kuse === "だまる" ? 0 : kuse === "てきとう" ? 0.25 : 0.7; let kid = 0;
  const step = () => {
    setTimeout(step, 90 + r() * 90);
    const bl = $("#blog button"); if (bl) { bl.click(); return; }
    if (vis($("#result")) || vis($("#title"))) return;
    if (vis($("#story"))) { const b = [...document.querySelectorAll("#schoices button")]; if (b.length) { if (kuse !== "だまる" || !vis($("#sdlg")) === false) pick(b).click(); } else $("#story").click(); return; }
    if ($("#over").classList.contains("show")) { const b = [...document.querySelectorAll("#ochoices button")]; if (b.length) (kuse === "上手" ? b[0] : pick(b)).click(); else $("#over").click(); return; }
    const c = $("#cards");
    if (c.classList.contains("show") && !c.classList.contains("arm")) {
      // 子どもの場面は 誰でも返すまで進まない。だまる人も しばらくして1つ押す
      if (r() < reply || (reply < 0.5 && ++kid > 60)) { kid = 0; let b = [...c.querySelectorAll("button")].filter((x) => getComputedStyle(x).display !== "none" && getComputedStyle(x).visibility !== "hidden" && x.textContent);
        if (kuse === "上手" && c._cur && window.__best) { const v = window.__best(c._cur); const g = b.filter((x) => v.includes(x.dataset.v)); if (g.length) b = g; }
        if (b.length) pick(b).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); }
    } else if (r() < 0.8) { const f = [...document.querySelectorAll("#stage .fan")].filter((x) => x._tap); const u = f.filter((x) => !x.classList.contains("waved")), a = kuse === "上手" ? u : f; if (a.length) a[Math.floor(r() * a.length)]._tap(); }
  };
  step();
};
