// 推し転の説明のページの図の撮り方（形は ../capture.mjs の頭）。縦だけの遊びなので、横の写しは無い（横でも縦の写しが出る）。
// 見本に差し替えた物は無い。回数を数える通信は lib.mjs の open が止める。遊び本体（public/oshiten）には手を入れず、ここから押して進める。
import { wait } from "../lib.mjs";

const start = async ({ open }, storage = {}) => {
  const p = await open("/oshiten/", { settle: 1200, storage });
  if (await p.locator("#skip").isVisible()) await p.locator("#skip").click();
  await p.locator("#tbtn.show").waitFor({ timeout: 30000 });
  await wait(p, 2500);
  return p;
};
// 動いている途中の絵で止める（図には still: true を付ける）
const freeze = (p) => p.evaluate(() => {
  Object.defineProperty(document, "hidden", { value: true, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));   // 遊び自身の「ひと休み」で止める
  document.querySelector("#pause").style.display = "none";
  clearTimeout(document.querySelector("#hands")._t);        // 手だけは、ひと休みの間も下がるので止める
  for (const a of document.getAnimations({ subtree: true })) if (a.playState === "running") a.pause();
  window.requestAnimationFrame = () => 0;
});
const state = (p) => p.evaluate(() => {
  const on = (q) => { const e = document.querySelector(q); return !!e?.getClientRects().length && +getComputedStyle(e).opacity > 0.05; };
  const cards = document.querySelector("#cards"), text = (q) => document.querySelector(q)?.innerText.trim() ?? "";
  return {
    result: !document.querySelector("#result").hidden, story: !document.querySelector("#story").hidden, over: document.querySelector("#over").classList.contains("show"),
    choice: document.querySelectorAll("#schoices button").length ? "#schoices" : document.querySelectorAll("#ochoices button").length ? "#ochoices" : "",
    line: document.querySelector("#main").classList.contains("open"), cards: cards.classList.contains("show") && !cards.classList.contains("arm"),
    guide: on("#guide") ? text("#guide .tx") : "", bubble: document.querySelector("#bubble").classList.contains("show") ? text("#bubble") : "", note: text("#inner") + text("#memo"), i: window.__G?.i ?? 0,
    fans: [...document.querySelectorAll("#stage .fan")].map((e, k) => { const r = e.getBoundingClientRect(); return { k, x: r.x + r.width / 2, y: r.y + r.height * 0.3, w: r.width, h: r.height, tap: !!e._tap && !e.__done }; }).filter((f) => f.tap),
  };
});
// 50人の回を、来た人を押し、合う返し方を選びながら進める。stop が真を返した所で止まる
const play = async (c, stop, reach = 150, want = () => true) => {   // reach は、まん中から何px の所に来たら押すか。want は、その回の列に、図に要る人が居るか（居なければ、最初の画面からくじを引き直す）
  const p = await start(c, { oshiten_tut: "1", oshiten_n: "50" });
  const W = p.viewportSize().width, mid = W / 2;
  for (let k = 0; ; k++) {
    await p.locator("#start").click();
    await p.waitForFunction(() => window.__G?.run?.seq?.length);
    if (await p.evaluate(want)) break;
    if (k > 60) throw new Error("図に要る人の居る回が出ない");
    await p.reload();
    if (await p.locator("#skip").isVisible()) await p.locator("#skip").click();
    await p.locator("#tbtn.show").waitFor({ timeout: 30000 });
    await wait(p, 900);
  }
  for (const until = Date.now() + 12 * 60e3; Date.now() < until;) {
    const s = await state(p);
    if (await stop(p, s)) return p;
    if (s.result) throw new Error("撮る場面が来ないまま終わった");
    if (s.story || s.over) {
      if (s.choice) await p.locator(`${s.choice} button`).first().click({ timeout: 1500 }).catch(() => {});
      else await p.locator(s.story ? "#sdlg" : "#odlg").click({ timeout: 1500 }).catch(() => {});
      await wait(p, 300);
      continue;
    }
    if (s.line) { await p.mouse.click(mid, 280); await wait(p, 400); continue; }
    if (s.cards) {
      const v = /にっこり/.test(s.guide) ? "s" : /最後まで聞/.test(s.guide) ? "l" : /ノリ|盛り上が/.test(s.guide) ? "n" : /言葉で返|覚えてる/.test(s.guide) ? "k" : "skln"[s.i % 4];
      await p.evaluate((v) => document.querySelector(`#cards button[data-v="${v}"]`).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true })), v);
    }
    for (const f of s.fans) if (Math.abs(f.x - mid) < reach) {
      await p.evaluate((k) => { const e = document.querySelectorAll("#stage .fan")[k]; if (e) e.__done = 1; }, f.k);
      await p.mouse.click(f.x, f.y);
      if (await stop(p, { ...s, waved: f })) return p;
    }
    await wait(p, 60);
  }
  throw new Error("12分たっても撮る場面まで進まない");
};
const box = (f) => ({ first: () => ({ boundingBox: f }) });
// 目の前の人（一番まん中にいる人）の、画面に見えている所
const near = (p) => box(() => p.evaluate(() => {
  const st = document.querySelector("#stage").getBoundingClientRect(), mid = st.x + st.width / 2;
  const r = [...document.querySelectorAll("#stage .fan")].map((e) => (e.querySelector("svg > *") ?? e).getBoundingClientRect()).sort((a, b) => Math.abs(a.x + a.width / 2 - mid) - Math.abs(b.x + b.width / 2 - mid))[0];
  const top = Math.max(r.top, st.top), x = Math.max(r.x, st.x), low = Math.min(r.bottom, document.querySelector("#table").getBoundingClientRect().top);
  return { x, y: top, width: Math.min(r.right, st.right) - x, height: Math.max(low, top + r.height * 0.4) - top };
}));
const hands = (p) => box(() => p.evaluate(() => {
  const [a, b] = [...document.querySelectorAll("#hands svg")].map((e) => e.getBoundingClientRect()), y = Math.min(a.top, b.top);
  const st = document.querySelector("#main").getBoundingClientRect(), x = Math.max(st.left, Math.min(a.left, b.left));
  return { x, y, width: Math.min(st.right, Math.max(a.right, b.right)) - x, height: Math.min(innerHeight, Math.max(a.bottom, b.bottom)) - y };
}));

const settings = (tab) => async (c) => {
  const p = await start(c);
  await p.locator("#stbtn").click();
  await wait(p, 2500);
  if (tab === 2) {
    await p.locator("#tnt2").click();
    await wait(p, 500);
    await p.locator("#myline").fill("いつもありがとう！");
    await p.locator("#lnpick button").nth(2).click();
    await p.evaluate(() => document.activeElement?.blur());
    await wait(p, 500);
  }
  return p;
};
// つまみは、上の名前の段と、下の「ゆっくり・ふつう」の段と一緒に囲む
const slider = (id) => (p) => [p.locator(`label[for=${id}]`), p.locator(`#${id}`), p.locator(`#${id} + .en`)];
// 縦とパソコンで札を置く所を変える
const both = (m, p, d) => [{ ...m, side: p, views: ["p"] }, { ...m, side: d, views: ["d"] }];
const result = (at) => async (c) => {
  const p = await play(c, (_, s) => s.result, 150, () => window.__G.run.seq.filter((g) => g.per.mc && !g.per.ak).length >= 2);   // 本文で読み方を説明する「推しの色の服」の人が来る回
  await p.locator("#shsave:not([disabled])").waitFor({ timeout: 90000 });
  await wait(p, 6000);
  if (at) await p.locator(at).evaluate((e) => e.scrollIntoView());
  await wait(p, 800);
  return p;
};
const views = ["p", "d"];

export const shots = {
  title: {
    views, open: (c) => start(c),
    marks: [
      { n: 1, label: "推しの色", at: "#mcpick" },
      ...both({ n: 2, label: "はじめる", at: "#start" }, "l", "r"),
      { n: 3, label: "設定", at: "#stbtn" },
      ...both({ n: 4, label: "言語", at: "#lgbtn" }, "te", "r"),
    ],
  },
  wave: {
    views, still: true,
    open: async (c) => {
      const p = await play(c, async (p, s) => {
        if (!s.waved || s.i < 3 || s.guide || s.bubble || s.note) return false;
        await wait(p, 180);
        // 次に来た人が話しかけ始めていない時だけ使う
        if (await p.evaluate(() => document.querySelector("#cards").classList.contains("show") || document.querySelector("#bubble").classList.contains("show") || document.querySelector("#inner").innerText + document.querySelector("#memo").innerText)) return false;
        await freeze(p);
        return true;
      }, 40);
      return p;
    },
    marks: [{ n: 5, label: "目の前の人", at: near }, { n: 6, label: "両手", at: hands }],
  },
  talk: {
    views, still: true,
    open: (c) => play(c, async (p, s) => {
      if (!s.cards || s.guide || !s.bubble || s.i < 3) return false;
      await wait(p, 500);
      const t = await state(p);
      if (!t.cards || t.guide || !t.bubble) return false;
      await freeze(p);
      return true;
    }),
    marks: [
      { n: 7, label: "相手の言葉", at: "#bubble" },
      { n: 8, label: "返し方", at: "#cards" },
      { n: 9, label: "途中でやめる", at: "#quit" },
    ],
  },
  "set-move": {
    views, open: settings(1),
    marks: [
      ...both({ n: 10, label: "流れる速さ", at: slider("tnsp") }, "ib", "r"),
      ...both({ n: 11, label: "揺れの大きさ", at: slider("tnmv") }, "ib", "r"),
      { n: 12, label: "見本", at: "#tnpv" },
      { n: 13, at: "#tnclr", side: "l", views: ["p"] },   // 左の案内の文を隠さないように、数字だけにする
      { n: 13, label: "戻す", at: "#tnclr", side: "r", views: ["d"] },
    ],
  },
  "set-line": {
    views, open: settings(2),
    marks: [
      ...both({ n: 14, label: "人数", at: slider("tnnr") }, "ib", "r"),
      ...both({ n: 15, label: "ひとこと", at: "#myline" }, "te", "r"),
      ...both({ n: 16, label: "合う返し方", at: "#lnpick" }, "be", "r"),
      ...both({ n: 17, label: "決める", at: "#tnok" }, "t", "r"),
    ],
  },
  result: {
    views, open: result(),
    marks: [
      { n: 18, label: "最後の結果", at: "#rlead" },
      { n: 19, label: "点", at: "#rscore" },
      { n: 20, label: "内訳", at: "#rlist" },
    ],
  },
  video: {
    views, open: result("#share"),
    clip: (p) => p.evaluate(() => { const r = document.querySelector("#share").getBoundingClientRect(); return [r.top - 10, Math.min(document.querySelector("#rrev").getBoundingClientRect().top, r.bottom + 10)]; }),
    marks: [
      ...both({ n: 21, label: "短い動画", at: "#shcv" }, "ib", "l"),
      // 縦は動画の絵を隠すので、ボタンの札は数字だけにする（ボタンに字がある）
      ...[[22, "動画を保存", "#shsave"], [23, "Xに投稿", "#shx"], [24, "Threadsに投稿", "#shth"]].flatMap(([n, label, at]) => [{ n, at, side: "is", gap: 6, views: ["p"] }, { n, label, at, side: "r", views: ["d"] }]),
    ],
  },
};
