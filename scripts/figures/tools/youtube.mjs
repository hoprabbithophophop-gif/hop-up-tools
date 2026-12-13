// HELLO! VIDEO の説明のページの図の撮り方（形は ../capture.mjs の頭）
//   動画の題名・チャプターの名前・動画の番号は、見本の字に替える（動画が消えた後も写しに残らないように）。チャンネル名・本数・日付はそのまま。
//   共有した URL を開く画面は、本物の受付に送らず（期限を延ばす書き込みなので）、見本の返事を返す。動画は代わりの部品で出す。
import { wait, btn } from "../lib.mjs";

// 字の幅（全角=1、半角=0.55）が本物に一番近い見本の題名を選ぶ。行の数を変えないため
const width = (s) => [...s].reduce((w, c) => w + (/[\x20-\x7eｦ-ﾟ]/.test(c) ? 0.55 : 1), 0);
const TAILS = [
  ["", "が入ります", "がここに入ります", "がここに入ります。長い時は2行で切れます", "がここに入ります。長い時は2行で切れて、残りは「…」に変わります"],
  ["", "です", "の見本の字です", "の見本の字です。本物の題名は道具で見られます", "の見本の字です。本物の題名は、道具を開くと同じ所に出ます"],
  ["", "の字", "を書く所です", "を書く所です。2行を超えると後ろは出ません", "を書く所です。2行を超えた題名は、後ろの字が「…」に変わります"],
];
const TITLES = (n) => TAILS[n % 3].map((t) => `動画の題名 その${n}${t}`);
const near = (list, s) => list.reduce((a, b) => (Math.abs(width(b) - width(s)) < Math.abs(width(a) - width(s)) ? b : a));
const chapterName = (n) => `チャプターの名前 その${n}`;
const LINE = /^(\d{1,2}:\d{2}(?::\d{2})?[\u200B]*[～〜\s-]+)(.+)$/gm;

function sample() {
  const seen = { home: new Map(), pick: new Map() };
  return (u, json) => {
    if (u.pathname.endsWith("/rpc/get_and_extend_playlist")) return [{ id: "sample", title: "プレイリストの題名", items: QUEUE.slice(0, 3).map((q) => ({ videoId: q.videoId, videoTitle: q.videoTitle, publishedAt: q.publishedAt, chapterTitle: q.chapterLabel, startSeconds: q.startSeconds, endSeconds: q.endSeconds, isFullVideo: false, isShort: false })) }];
    if (!u.pathname.endsWith("/youtube_videos") || !Array.isArray(json)) return null;
    // DISCOVER は1本ずつ取りに来る。一覧とは別に番号を振る
    const kind = u.searchParams.get("limit") === "1" ? "pick" : "home", ids = seen[kind];
    return json.map((v) => {
      if (!v.title) return v;
      if (!ids.has(v.video_id)) ids.set(v.video_id, ids.size + 1);
      const n = ids.get(v.video_id);
      let c = 0;
      return { ...v, video_id: `${kind === "pick" ? "pickup" : "sample"}-${String(n).padStart(4, "0")}`, title: near(TITLES(n), v.title), description_short: (v.description_short ?? "").replace(LINE, (_, t) => t + chapterName(++c)) };
    });
  };
}

const item = (n, start, end) => ({ id: `chapter_sample-${n}_${start}`, videoId: `sample-000${n}`, videoTitle: `動画の題名 その${n}`, publishedAt: "2026-01-01T00:00:00Z", channelName: "", thumbnailUrl: "", chapterLabel: chapterName(n), chapterTimestamp: "", startSeconds: start, endSeconds: end, isFullVideo: false, isShort: false });
const TIMES = [[60, 110], [75, 315], [0, 228], [120, 345], [30, 254], [90, 301]];
const QUEUE = TIMES.map(([a, b], i) => item(i + 1, a, b));

const home = ({ open }) => open("/youtube", { mock: sample(), embed: "fake" });
const list = async ({ open }, queue = QUEUE) => {
  const p = await open("/youtube", { mock: sample(), embed: "fake", storage: { "hop-yt-queue": queue } });
  await nav(p).click();
  await wait(p);
  return p;
};
/** 向きごとに札の言葉と置く所を変える時に使う。{ p: [札, 置く所, 囲む物（省くと at）], ld: … } */
const per = (n, at, o) => Object.entries(o).map(([v, [label, side, own]]) => ({ n, label, side, at: own ?? at, views: [...v] }));
const nav = (p) => p.locator("nav button", { hasText: "Playlist" });
const view = (p) => p.getByTestId("play-view");
const row = (p, n) => view(p).getByText(chapterName(n), { exact: true });

/** チャプターがちょうど n 件の動画を一覧から探して押す */
const sheet = async (ctx) => {
  const p = await home(ctx), n = ctx.view === "l" ? 2 : 5;
  const card = p.locator("main div.cursor-pointer", { has: p.getByText(`${n} chapters`, { exact: true }) }).first();
  for (let i = 0; i < 60 && !(await card.count()); i++) { await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await wait(p, 900); }
  await card.scrollIntoViewIfNeeded();
  await wait(p, 1500);
  await card.click();
  await wait(p, 1500);
  return p;
};
const sheetRow = (p, name) => p.locator("div.fixed div.cursor-pointer", { has: p.locator("p", { hasText: new RegExp(`^${name}$`) }) }).first();

/** 本物の指の動き。横へ dx だけ動かして離す */
const swipe = async (p, loc, dx) => {
  const b = await loc.boundingBox(), y = b.y + b.height / 2, x = b.x + (dx > 0 ? 40 : 130);
  const c = await p.context().newCDPSession(p);
  const send = (type, at) => c.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x: at, y }] });
  await send("touchStart", x);
  for (let i = 1; i <= 10; i++) { await send("touchMove", x + (dx * i) / 10); await wait(p, 16); }
  await send("touchEnd");
  await wait(p, 600);
};
const modal = (p) => p.locator("div.fixed", { hasText: "開始タイムスタンプ" }).last();

export const shots = {
  home: {
    open: home,
    marks: [
      { n: 1, label: "種類を切り替え", side: "be", at: "header button[aria-label='すべての動画']" },
      { n: 2, label: "探す", side: "bs", at: "header button[aria-label='検索']" },
    ],
  },
  search: {
    open: async (ctx) => {
      const p = await home(ctx);
      await p.locator("header button[aria-label='検索']").click();
      // 9本そろうまで待つ。本番の返事が途中で切れた時は、SHUFFLE で引き直す
      const ninth = p.locator("div.grid-cols-3 img").nth(8);
      await ninth.waitFor({ timeout: 12000 }).catch(() => p.getByRole("button", { name: /SHUFFLE/ }).click());
      await ninth.waitFor();
      await wait(p, 1500);
      return p;
    },
    marks: [
      { n: 3, label: "絞り込む", side: "r", at: (p) => ["GROUP", "TYPE", "CHANNEL", "YEAR"].map((t) => p.getByRole("button", { name: t, exact: true })) },
      ...per(4, (p) => p.getByRole("button", { name: "DISCOVER", exact: true }), { p: ["ランダムに並ぶ", "bs"], ld: ["ランダムに並ぶ", "r"] }),
      { n: 5, label: "引き直す", side: "l", at: (p) => p.getByRole("button", { name: /SHUFFLE/ }) },
    ],
  },
  chapters: {
    open: sheet,
    marks: [
      { n: 6, label: "動画を丸ごと", side: "ie", at: (p) => p.getByText("全編再生", { exact: true }).locator("..") },
      { n: 7, label: "試しに見る", side: "ie", at: (p) => p.getByText(chapterName(1), { exact: true }).locator("..") },
      { n: 8, label: "キューに入れる", side: "be", at: (p) => sheetRow(p, chapterName(1)).getByText("add", { exact: true }).locator("..") },
      { n: 9, label: "まとめて入れる", side: "t", at: (p) => p.getByRole("button", { name: "すべてをキューに追加" }) },
    ],
  },
  playlist: {
    open: list,
    marks: [
      { n: 10, label: "この画面を開く", side: "t", pad: 0, at: nav },
      { n: 11, label: "順に再生", side: "r", at: (p) => btn(p, "すべて再生") },
    ],
  },
  hover: {
    views: ["d"],
    open: async (ctx) => { const p = await list(ctx); await row(p, 2).hover(); await wait(p, 900); return p; },
    marks: [{ n: 12, label: "動かす・外す", side: "l", at: (p) => { const g = view(p).locator("div.group").nth(1).locator("div.absolute").last(); return [g.getByLabel("1つ上に移動"), g.getByLabel("キューから削除")]; } }],
  },
  // 札が隣の行を隠さないように、下が空いている一番下の行を動かす（一番下なので、下向きの矢印は薄い）
  "swipe-right": {
    views: ["p", "l"],
    open: async (ctx) => { const p = await list(ctx); await swipe(p, row(p, 6), 110); return p; },
    marks: [{ n: 13, label: "1つずつ動かす", side: "bs", at: (p) => { const g = view(p).locator("div.group").nth(5).locator("div.absolute").first(); return [g.getByLabel("1つ上に移動"), g.getByLabel("1つ下に移動")]; } }],
  },
  "swipe-left": {
    views: ["p", "l"],
    open: async (ctx) => { const p = await list(ctx); await swipe(p, row(p, 2), -90); return p; },
    marks: [{ n: 14, label: "キューから外す", side: "l", at: (p) => view(p).locator("div.group").nth(1).getByText("削除", { exact: true }) }],
  },
  // 横長の画面で横長の動画を流すと、動画が画面を埋めて時刻の欄が隠れる。パソコンは欄が出る 800×800 の窓で撮り、横のスマートフォンは作らない
  trim: {
    views: ["p", "d"],
    size: { d: { width: 800, height: 800 } },
    open: async (ctx) => {
      const p = await list(ctx);
      await btn(p, "すべて再生").click();
      await wait(p, 1500);
      return p;
    },
    marks: [
      ...per(15, (p) => [view(p).getByText("開始", { exact: true }), view(p).locator("input").nth(0)], { p: ["直す", "is"], d: ["始まり", "ts"] }),
      ...per(16, (p) => [view(p).getByText("終了", { exact: true }), view(p).locator("input").nth(1)], { p: ["直す", "ie"], d: ["終わり", "te"] }),
      ...per(17, (p) => p.getByRole("button", { name: "開始をここに" }), { pd: ["今の位置を入れる", "bs"] }),
      ...per(18, (p) => p.getByRole("button", { name: "終了をここに" }), { pd: ["今の位置を入れる", "be"] }),
    ],
  },
  share: {
    open: async (ctx) => { const p = await list(ctx); await view(p).getByRole("button", { name: "全消去" }).scrollIntoViewIfNeeded(); await wait(p, 400); return p; },
    marks: [{ n: 19, label: "URL にして送る", side: "b", at: (p) => view(p).getByRole("button", { name: "共有", exact: true }) }],
  },
  "share-title": {
    open: async (ctx) => { const p = await list(ctx); await view(p).getByRole("button", { name: "共有", exact: true }).click(); await wait(p); return p; },
    marks: [{ n: 20, label: "50字まで", side: "te", at: (p) => p.locator("input[maxlength='50']") }],
  },
  receive: {
    open: ({ open }) => open("/youtube?p=sample", { mock: sample(), embed: "fake", storage: { "hop-yt-queue": QUEUE } }),
    marks: [
      ...per(21, (p) => btn(p, "置き換えて再生"), { p: ["入れ替え", "is"], ld: ["今のキューと入れ替え", "r"] }),
      ...per(22, (p) => btn(p, "あとで聴く"), { p: ["残す", "is"], ld: ["今のキューを残す", "r"] }),
      ...per(23, (p) => btn(p, "キャンセル"), { p: ["何もしない", "bs"], ld: ["何もしない", "r"] }),
    ],
  },
  "chapter-row": {
    open: sheet,
    marks: per(24, (p) => sheetRow(p, chapterName(1)).getByLabel("共有"), { p: ["1つだけ送る", "te"], ld: ["1つだけ送る", "r"] }),
  },
  "chapter-share": {
    open: async (ctx) => {
      const p = await sheet(ctx);
      // スマートフォンのブラウザには「ほかのアプリへ送る」働きがあり、「その他...」が出る。撮る側のブラウザには無いので、ある事だけ知らせる
      if (ctx.view !== "d") await p.evaluate(() => { if (!navigator.share) Object.defineProperty(navigator, "share", { value: async () => {}, configurable: true }); });
      await (ctx.real && !process.env.SAME_TEXT ? p.locator("div.fixed div.cursor-pointer").first() : sheetRow(p, chapterName(1))).getByLabel("共有").click();
      await wait(p);
      return p;
    },
    marks: [
      ...per(25, (p) => modal(p).locator("input"), { p: ["始まりを直す", "ie", (p) => modal(p).locator("input").locator("../..")], ld: ["始まりを直す", "l"] }),
      ...per(26, (p) => btn(p, "URLをコピー"), { p: ["写し取る", "is"], ld: ["URL を写し取る", "r"] }),
      ...per(27, (p) => btn(p, "YouTubeで開く"), { p: ["途中から", "is"], ld: ["その時刻から開く", "r"] }),
      ...per(28, (p) => btn(p, "𝕏"), { p: ["X に投稿", "bs"], l: ["X に投稿", "l"], d: ["X に投稿", "r"] }),
    ],
  },
};
