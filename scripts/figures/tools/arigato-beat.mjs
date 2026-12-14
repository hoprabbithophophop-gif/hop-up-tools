// ありがとビートの説明のページの図の撮り方（形は ../capture.mjs の頭）
// 横のスマートフォンでは、どの画面の代わりにも「縦に持つと遊べます」の案内だけが出るので、横の写しは案内の図（landscape）だけにある。
// パソコンは 800×800 にする: 横長の窓では動画が大きくなって選択肢のボタンが画面の外に出る。窓の幅を高さと同じくらいに狭めた形。
import { readFileSync } from "node:fs";
import { wait, btn, player, sideways } from "../lib.mjs";

const size = { d: { width: 800, height: 800 } };
const views = ["p", "d"];

// 正しいコールと時刻（画面のプログラムが持っているデータ）。かっこの付いた物は押さない
const src = readFileSync(new URL("../../../src/pages/hi-tension/arigatoBeatCalls.ts", import.meta.url), "utf8");
const all = [...src.matchAll(/\{ t: ([\d.]+), lenBeats: [\d.]+, note: "([^"]+)" \}/g)].map((m) => ({ t: +m[1], note: m[2] }));
const calls = all.filter((c) => !/^[（(]/.test(c.note)).map((c) => ({ ...c, answer: /^fu/i.test(c.note) ? "Fu" : c.note }));
const SHIFT1 = 6 - all[0].t + 60 / 149; // レベル1の動画は頭がこれだけ遅い

// 遊んだ人の押し方。ms=ずれ（+は遅い）/ "x"=違うコールを押す / null=押さない。ここに無いコールは PERFECT の範囲で少しずつずらす
const MISS = {
  1: { 1: 236, 3: "x", 8: null, 13: 251, 18: null, 25: 218, 32: null, 35: 264, 39: 243, 48: null, 62: "x", 84: 229 },
  2: { 1: 243, 3: "x", 7: 221, 8: null, 13: null, 18: 262, 24: 214, 30: "x", 32: null, 33: 287, 34: "x", 40: null, 47: 232, 54: "x", 55: 258, 59: "x", 65: null, 67: 246, 78: 219, 81: "x", 86: 273, 92: null, 99: "x" },
};
const how = (level, i) => (i in MISS[level] ? MISS[level][i] : ((i * 37 + level * 11) % 150) - 10);

/** 時刻をコールの所へ動かし、本物のボタンを押す。1つずつ順に */
async function tap(page, level, from, to) {
  const list = calls.slice(from, to).map((c, k) => ({ ...c, t: c.t + (level === 1 ? SHIFT1 : 0), how: how(level, from + k) }));
  await page.evaluate(async (list) => {
    const q = window.__players.at(-1), frame = () => new Promise((r) => requestAnimationFrame(r));
    for (const c of list) {
      if (c.how === null) { q.t = c.t + 0.31; for (let i = 0; i < 4; i++) await frame(); continue; }
      q.t = c.t + (typeof c.how === "number" ? c.how : 90) / 1000;
      const at = (want) => [...document.querySelectorAll("button")].filter((b) => /^(62|72)px$/.test(b.style.height)).find((b) => (b.textContent === c.answer) === want);
      let b;
      for (let i = 0; i < 12 && !(b && i > 3); i++) { await frame(); b = at(c.how !== "x"); }
      b?.click();
      for (let i = 0; i < 2; i++) await frame();
    }
  }, list);
}
async function begin(page, level) {
  await page.locator("button", { hasText: `レベル${level}` }).first().click();
  await wait(page, 400);
  for (const t of [0.1, 0.2, 0.3]) { await player(page, "time", t); await wait(page, 120); }
}
async function play(page, level) {
  await begin(page, level);
  await tap(page, level, 0, calls.length);
  await player(page, "time", 214);
  await page.getByText("正解タイミング").waitFor({ timeout: 5000 });
}
/** 両方のレベルを最後まで遊んだ後の、レベル2の結果 */
async function played({ open, view }) {
  const page = await open("/arigato-beat", { embed: "fake" });
  await play(page, 1);
  await btn(page, "レベル選択へ戻る").click();
  await wait(page, 500);
  await play(page, 2);
  await wait(page, 2500); // 動画の黒い幕（2秒）と判定の字が消えるまで
  console.log(`  ${view}: ${await page.getByText("正解タイミング").locator("..").innerText()}`.replace(/\s+/g, " "));
  return page;
}
const scroller = (page) => page.locator("div[style*='overflow-y']");
const card = (page, i) => page.getByText("見返す（動画").nth(i).locator("..");
// 流れるバーを、囲みを測る時と写しを撮る時で同じ所に止める
const freeze = (page) => page.evaluate(() => { window.requestAnimationFrame = () => 0; });

/** 縦とパソコンで、札の言葉や置く所を変える */
const both = (mark, p, d) => [{ ...mark, ...p, views: ["p"] }, { ...mark, ...d, views: ["d"] }];

export const shots = {
  landscape: sideways("/arigato-beat", 3, "動画も止まる"),
  level: {
    views, size,
    open: ({ open }) => open("/arigato-beat"),
    marks: [
      ...both({ n: 1, label: "レクチャー動画で練習", at: (p) => btn(p, "レベル1") }, { side: "ibe" }, { side: "r" }),
      ...both({ n: 2, label: "バーは「？」になる", at: (p) => btn(p, "レベル2") }, { side: "ibe" }, { side: "r" }),
    ],
  },
  play: {
    views, size,
    open: async ({ open }) => {
      const page = await open("/arigato-beat", { embed: "fake" });
      await begin(page, 2);
      await wait(page, 2200);
      await tap(page, 2, 0, 1);
      await player(page, "time", 5.2);
      await wait(page, 900);
      await freeze(page);
      return page;
    },
    marks: [
      { n: 4, label: "流れてくるコール", at: (p) => p.getByText("？", { exact: true }) },
      { n: 5, label: "中央の縦線", at: "div[style*='left: 50%'][style*='width: 2px']" },
      { n: 6, label: "正しいコールを押す", at: "div[style*='repeat(3']" },
      { n: 7, label: "レベルを選ぶ画面へ", at: (p) => btn(p, "やめる") },
    ],
  },
  result: {
    views, size, open: played,
    marks: [
      { n: 8, label: "合った数", at: (p) => p.getByText("正解タイミング").locator("..") },
      ...both({ n: 9, label: "曲の場面", at: (p) => p.getByText(/^イントロ（/) }, { side: "ie" }, {}),
      { n: 10, label: "成績を切り替える", at: (p) => p.getByRole("button", { name: /^レベル1$/ }).locator("..").locator("button").all() },
    ],
  },
  "result-end": {
    views, size,
    open: async (c) => { const page = await played(c); await scroller(page).evaluate((e) => e.scrollTo(0, e.scrollHeight)); await wait(page, 400); return page; },
    marks: [
      ...both({ n: 11, at: (p) => btn(p, "もう一回") }, { label: "頭から", side: "r" }, { label: "最初からやり直す", side: "r" }),
      ...both({ n: 12, at: (p) => btn(p, "シェアする") }, { label: "投稿へ", side: "r" }, { label: "X の投稿画面を開く", side: "r" }),
    ],
  },
  review: {
    views, size,
    open: async (c) => {
      const page = await played(c);
      await btn(page, "見返す").click();
      await wait(page, 600);
      await player(page, "time", calls[1].t - all[0].t + 6 - (60 / 149) * 1.5); // 「7」を数えている時
      await wait(page, 400);
      await card(page, 0).evaluate((e) => { const s = e.closest("div[style*='overflow-y']"); s.scrollTop += e.getBoundingClientRect().top - s.getBoundingClientRect().top - 4; });
      await wait(page, 400);
      await freeze(page);
      return page;
    },
    marks: [
      { n: 13, label: "動画で見返す", at: (p) => btn(p, "見返す") },
      { n: 14, label: "拍を数える数字", side: "is", at: (p) => p.getByText("7", { exact: true }).locator("..") },
    ],
  },
};
