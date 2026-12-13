// 灰toダイヤモンドの説明のページの図の撮り方（形は ../capture.mjs の頭）
// 横のスマートフォンでは、どの画面の代わりにも「縦画面にして」の案内だけが出るので、横の写しは案内の図（landscape）だけにある。
// 流れるコメントの本文と書いた人、動画の題名は見本の字に替える。曲の終わりの見せ場（鏡が散る所）は写さない。
import { wait, player, btn, embedTitles } from "../lib.mjs";

const PATH = "/hai-to-diamond", BASE = "コメントの本文が、ここに入ります。";
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
// コメントの数・長さ・時刻はそのままで、中身だけ見本の字にする
const mock = (u, rows) => !u.pathname.endsWith("hai-to-diamond-comments") || !Array.isArray(rows) ? null : rows.map((c) => {
  const head = c.timeSec == null ? "" : `${clock(c.timeSec)} `, n = Math.max(8, [...c.text].length - head.length);
  return { ...c, text: head + (n < BASE.length ? "コメントの本文です".slice(0, Math.max(7, n)) : BASE.repeat(Math.ceil(n / BASE.length)).slice(0, Math.floor(n / BASE.length) * BASE.length)), author: "@投稿した人" };
});

const openAs = (open, o) => open(PATH, { mock, ...o, settle: 300 });
const ready = async (open, o = {}) => {
  const page = await openAs(open, o);
  await page.getByText("動画の再生ボタンを押すと").first().waitFor({ timeout: 90000 });
  await wait(page, 4000);
  if (o.embed !== "fake") await embedTitles(page);
  return page;
};
// 動画の下に出る題名は YouTube の物なので、同じ所で折り返す、同じ幅の見本の字にする
const credit = (page) => page.evaluate(() => {
  const e = document.querySelector("[data-testid=diamond-video-credit]");
  if (!e) return;
  const t = [...e.childNodes].at(-1), r = document.createRange(), h = e.offsetHeight;
  r.selectNodeContents(t);
  const say = "動画の題名がここに入ります。".repeat(5);
  let at = 0;
  // 1行の中では折り返さないように、字の間に見えない字（U+2060）を挟む
  t.nodeValue = [...r.getClientRects()].map((b) => { const n = Math.max(2, Math.floor(b.width / 12)); at += n; return [...say.slice(at - n, at)].join("\u2060"); }).join(" ");
  if (e.offsetHeight !== h) document.title = "題名の行数が変わった";
});
const until = (page, t) => page.waitForFunction((t) => window.__players.at(-1).t >= t, t, { timeout: 240000, polling: 100 });
const tap = async (page, i) => { await page.locator("[data-diamond-page][data-front='1'] button").nth(i).click({ timeout: 3000 }).catch(() => {}); };
// 再生中の画面を、秒 to まで進める。💎はときどき押す
const play = async (open, to, speed = 4, o = {}) => {
  const page = await ready(open, { embed: "fake", ...o });
  await player(page, "state", 1);
  await player(page, "run", speed);
  await wait(page, 1500);
  for (let t = 12, i = 0; t < to - 4; t += 12, i++) { await until(page, t); await tap(page, i % 4); if (i % 3 === 0) { await wait(page, 150); await tap(page, i % 4); } }
  await until(page, to - 3);
  await player(page, "run", 1);
  await until(page, to);
  await wait(page, 500);
  await credit(page);
  return page;
};
// 字そのものの範囲を囲む（字の入れ物が画面いっぱいに広い時）
const textBox = (page, text) => ({ first: () => ({ boundingBox: () => page.evaluate((text) => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) if (w.currentNode.nodeValue.includes(text)) {
    const r = document.createRange(); r.selectNodeContents(w.currentNode);
    const b = r.getBoundingClientRect();
    return { x: b.x, y: b.y, width: b.width, height: b.height };
  }
  return null;
}, text) }) });
const ticker = "[data-testid=diamond-comment-ticker]";
const settings = async (open) => { const p = await ready(open); await p.getByLabel("表示設定").click(); await wait(p); return p; };
const group = (p, name) => p.getByRole("dialog").getByText(name, { exact: true }).locator("xpath=following-sibling::div[1]");
const dialog = (p) => p.getByRole("dialog");
const PD = ["p", "d"];

export const shots = {
  entry: {
    views: PD, open: ({ open }) => ready(open),
    marks: [{ n: 1, label: "押すと始まる", side: "r", at: (p) => p.frameLocator("iframe").locator(".ytp-large-play-button, .ytmCuedOverlayPlayButton, button[aria-label*='再生']") }],
  },
  play: {
    views: PD, open: ({ open }) => play(open, 150),
    marks: [
      { n: 2, label: "押すと飛ぶ", at: "[data-diamond-page][data-front='1'] button[aria-pressed=true]" },
      { n: 3, label: "左右に動かす", at: (p) => p.locator("[data-diamond-page][data-front='1'] button").all() },
      { n: 4, label: "飛ばした数", at: (p) => p.getByText("あなたの💎").locator("xpath=..") },
    ],
  },
  landscape: {
    views: ["l"],
    open: async ({ open }) => { const p = await openAs(open); await p.getByTestId("diamond-landscape-notice").waitFor({ timeout: 90000 }); await wait(p, 1000); return p; },
    marks: [{ n: 5, label: "動画も止まる", side: "bs", at: (p) => textBox(p, "現状、横画面") }],
  },
  comments: {
    views: PD, open: ({ open }) => play(open, 100),
    marks: [{ n: 6, label: "押すと全文が開く", at: ticker }],
  },
  "comment-open": {
    views: PD,
    open: async ({ open }) => {
      const p = await play(open, 100);
      const items = p.locator(`${ticker} [role=button]`);
      let best = 0, len = 0;
      for (let i = 0; i < await items.count(); i++) { const n = (await items.nth(i).innerText()).length; if (n > len) { len = n; best = i; } }
      await items.nth(best).dispatchEvent("click");
      await wait(p); await credit(p);
      return p;
    },
    marks: [{ n: 7, label: "元のコメントへ", at: (p) => p.getByText("YouTube で見る") }],
  },
  end: {
    views: PD,
    open: async ({ open }) => {
      const p = await play(open, 262);
      await until(p, 280).catch(() => {});
      await p.getByText("最初に戻る").waitFor({ timeout: 60000 });
      await wait(p, 15000);
      for (let i = 0; i < 2; i++) { await p.getByLabel("次の色").click(); await wait(p, 300); }
      await wait(p, 2000);
      return p;
    },
    marks: [
      { n: 8, label: "飛ばした数", side: "r", at: (p) => { const t = p.getByText("個 降らせました"); return [t, t.locator("xpath=preceding-sibling::*[1]")]; } },
      { n: 9, label: "今回分も含む", side: "bs", at: (p) => { const t = p.getByText("歴代累計", { exact: true }); return [t, t.locator("xpath=following-sibling::div[1]")]; } },
      { n: 10, label: "見返す", side: "be", at: (p) => p.locator("button", { hasText: /^\d:\d\d$/ }) },
      { n: 11, label: "色を替える", side: "b", at: (p) => [p.getByLabel("前の色"), p.getByLabel("次の色")] },
      { n: 12, label: "投稿画面が開く", at: (p) => btn(p, "でシェア") },
    ],
  },
  settings: {
    views: PD, open: ({ open }) => settings(open),
    marks: [
      { n: 13, label: "設定を開く", at: "[aria-label='表示設定']" },
      { n: 14, label: "ほかの人の💎の量", at: (p) => group(p, "みんなの💎") },
      { n: 15, label: "回転などを止める", at: (p) => group(p, "動き") },
      { n: 16, label: "14と15をまとめて変える", at: (p) => [dialog(p).getByText("かるくする", { exact: true }), dialog(p).getByText("標準", { exact: true })] },
    ],
  },
  "settings-color": {
    views: PD,
    open: async ({ open }) => { const p = await settings(open); await dialog(p).locator("> div").evaluate((e) => { e.scrollTop = e.scrollHeight; }); await wait(p, 400); return p; },
    marks: [{ n: 17, label: "💎の並べ方", at: (p) => group(p, "色の並び") }],
  },
};
