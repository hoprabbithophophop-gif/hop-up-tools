// FC 締切リマインダーの説明のページの図の撮り方（形は ../capture.mjs の頭）
// 公演名・日時・会場・貼り付ける申込状況は、全部ここにある作り物。データベースにも受付にも1件も行かず（lib.mjs の fixture）、実在の公演名・人の名前は写さない。
// 発行した後の画面は、同期用URLを本当には発行せず、端末の記録に作り物の印を置いて出す。
import { wait } from "../lib.mjs";

const NOW = "2026-10-07T10:00:00+09:00";
const at = (md, hm) => { const [m, d] = md.split("/"); return `2026-${m.padStart(2, "0")}-${d.padStart(2, "0")}T${hm}:00+09:00`; };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const LABEL = { apply_start: "申込開始", apply_end: "申込締切", result: "当落確認", payment_start: "入金開始", payment: "入金締切", event: "公演", goods_sale_start: "通販開始", goods_sale_end: "通販締切" };
// [番号, 題, 締切や公演の [種類, 日, 時刻, 開場]]
const NEWS = [
  ["n1", "モーニング娘。'26 見本コンサート 秋 FC先行受付のお知らせ", [["apply_start", "10/1", "12:00"], ["apply_end", "10/12", "17:00"], ["result", "10/16", "15:00"], ["payment", "10/20", "23:00"], ["event", "11/14", "14:30", "13:45"], ["event", "11/14", "18:00", "17:15"]]],
  ["n2", "アンジュルム 見本コンサート 秋 FC先行受付のお知らせ", [["apply_start", "10/5", "12:00"], ["apply_end", "10/15", "17:00"], ["result", "10/20", "15:00"], ["payment", "10/26", "23:00"], ["event", "11/21", "17:00", "16:00"]]],
  ["n3", "Juice=Juice 見本イベント FC先行受付のお知らせ", [["apply_start", "10/6", "12:00"], ["apply_end", "10/18", "17:00"], ["event", "11/28", "15:00", "14:30"]]],
  ["n4", "BEYOOOOONDS 見本公演 FC先行受付のお知らせ", [["apply_start", "9/21", "12:00"], ["apply_end", "10/1", "17:00"], ["result", "10/6", "15:00"], ["payment", "10/13", "23:00"], ["event", "11/7", "16:00", "15:00"]]],
  ["n5", "つばきファクトリー 見本コンサート 冬 FC先行受付のお知らせ", [["apply_start", "10/7", "12:00"], ["apply_end", "10/21", "17:00"], ["result", "10/27", "15:00"], ["event", "12/5", "17:30", "16:30"]]],
  ["n6", "アンジュルム 見本コンサート 秋 オリジナルグッズ公開！", [["goods_sale_start", "10/6", "18:00"], ["goods_sale_end", "10/19", "23:59"]]],
];
const news = NEWS.map(([uid, title]) => ({ uid, title, category: "見本", detail_url: "https://example.com/" }));
const rows = NEWS.flatMap(([news_uid, title, list], i) => list.map(([type, d, t, open], j) => ({
  id: uuid((i + 1) * 100 + j), news_uid, type, label: LABEL[type], deadline_at: at(d, t), location: type === "event" ? "見本ホール" : null, open_at: open ? at(d, open) : null,
  fc_news: { title, detail_url: "https://example.com/", category: "見本" },
}))).sort((a, b) => Date.parse(a.deadline_at) - Date.parse(b.deadline_at));
const idOf = (uid, type, k = 0) => rows.filter((r) => r.news_uid === uid && r.type === type)[k].id;

const fixture = (u, m) => {
  const p = u.pathname;
  if (m !== "GET" && m !== "HEAD") return { ok: true }; // 保存の受付。成功を返して「反映されていません」の帯を出さない
  if (p.endsWith("/fc_deadlines")) return rows;
  if (p.endsWith("/fc_news")) return news;
  return [];
};
const PASTE = ["申込済", "モーニング娘。'26 見本コンサート 秋", "", "当選", "入金待ち", "BEYOOOOONDS 見本公演", "入金締切日：2026/10/13（火）"].join("\n");
const go = async ({ open }, path, storage = {}) => {
  const page = await open(path, { fixture, now: NOW, storage, settle: 2500 });
  await page.locator("nav:visible, footer:visible").first().waitFor();
  return page;
};
/** その物の上の端が、画面の上から y の所に来るまで送る */
const toY = async (page, l, y) => { await l.first().evaluate((e, y) => window.scrollBy({ top: e.getBoundingClientRect().top - y, behavior: "instant" }), y); await wait(page, 500); };
const button = (page, name, exact = true) => page.getByRole("button", { name, exact });
const row = (page, title) => page.locator("div.flex.items-center.gap-4.px-4.py-4", { hasText: title });
const nav = (page) => page.locator("nav.fixed button, nav[class*=bottom-0] button");
const sync = { "fc-sub-favorites": { members: [], groups: ["モーニング娘。'26"] }, "fc-watchlist": ["n2"], "fc-sub-included": [idOf("n1", "apply_end"), idOf("n1", "result"), idOf("n1", "payment"), idOf("n1", "event", 0), idOf("n2", "apply_end"), idOf("n2", "event")], "fc-sub-dismissed": [idOf("n1", "event", 1)] };

/** 上の帯と一番下の3つのボタンに隠れていない部分だけ */
const seen = (at) => (page) => ({ first: () => ({ boundingBox: async () => {
  const b = await at(page).first().boundingBox(), head = await page.locator("header").first().boundingBox(), foot = await page.locator("nav.fixed").boundingBox();
  const y = Math.max(b.y, head.y + head.height + 4), to = Math.min(b.y + b.height, foot.y - 5);
  return { ...b, y, height: to - y };
} }) });
const day = (page, d) => page.locator(`[data-day-cell="${new Date(`2026-${d}T12:00:00+09:00`).toDateString()}"]`);
/** バーのうち、画面に見えている部分（バーは左右に送る枠の中にあり、外へはみ出した所は画面に出ない） */
const bar = (uid) => (page) => ({ first: () => ({ boundingBox: () => page.locator(`[data-gantt-uid="${uid}"] .gantt-bar-apply`).evaluate((e) => {
  const b = e.getBoundingClientRect(), w = e.closest("[style*='overflow-x']").getBoundingClientRect(), x = Math.max(b.x, w.x + 4), to = Math.min(b.right, w.right - 4);
  return { x, y: b.y, width: to - x, height: b.height };
}) }) });

const importOpen = (to, y) => async (c) => {
  const p = await go(c, "/fc-ticket?tab=input");
  await p.locator("textarea").fill(PASTE);
  await toY(p, to(p), y);
  return p;
};
const PASTE_BOX = { n: 14, label: "貼り付ける欄", at: seen((p) => p.locator("textarea")) };
const CONFIRM = { n: 15, label: "締切を確認", at: (p) => button(p, "締切を確認") };
const HELP = { n: 16, label: "コピーする範囲", at: (p) => p.getByLabel("コピー範囲の説明を見る") };
const syncOpen = (to, y) => async (c) => { const p = await go(c, "/fc-ticket?tab=subscribe", sync); await toY(p, to(p), y); return p; };
const GROUPS = { n: 19, label: "グループ名", at: (p) => button(p, "モーニング娘。'26").locator("..") };
const CHECK = { n: 20, label: "チェック", side: "ts", at: (p) => p.locator("[data-event-group] label", { hasText: "当落確認" }).locator("input") };
const ALL_SHOWS = { n: 21, label: "全通", at: (p) => button(p, "全通") };

const LIMIT = (p) => p.getByText("申込締切", { exact: true }).locator("visible=true").first().locator("..");

export const shots = {
  calendar: {
    open: async (c) => { const p = await go(c, "/fc-ticket"); if (c.view === "l") await toY(p, button(p, "すべて"), 66); return p; },
    marks: [
      { n: 1, label: "3つのボタン", at: async (p) => nav(p).all() },
      { n: 2, label: "日付", at: async (p) => [day(p, "10-05"), day(p, "10-08")] },
      { n: 3, label: "グループ名", at: async (p) => ["モーニング娘。'26", "アンジュルム", "Juice=Juice", "つばきファクトリー", "BEYOOOOONDS"].map((g) => button(p, g).first()) },
      { n: 4, label: "メンバーで絞る", at: (p) => p.getByPlaceholder("表示をメンバーで絞る") },
      { n: 5, label: "申込期間のバー", at: bar("n2") },
    ],
  },
  bar: {
    open: async (c) => {
      const p = await go(c, "/fc-ticket");
      if (c.view === "l") await toY(p, day(p, "10-08"), 66);
      await day(p, "10-08").scrollIntoViewIfNeeded();
      const b = await bar("n1")(p).first().boundingBox(), t = await day(p, "10-08").boundingBox();
      await p.mouse.click(t.x + 10, b.y + b.height / 2);
      await wait(p, 500);
      return p;
    },
    marks: [
      { n: 6, label: "締切", side: "i", views: ["p", "l"], at: LIMIT },
      { n: 6, label: "締切", side: "r", gap: 22, views: ["d"], at: LIMIT }, // 中に置くと日付の頭が隠れるので、小さな枠の外へ出す
      { n: 7, label: "公式のページへ", views: ["p", "d"], at: (p) => p.getByText("申込ページを開く →") },
      { n: 7, label: "公式のページへ", views: ["l"], side: "l", gap: 14, at: (p) => p.getByText("申込ページを開く →") },
    ],
  },
  day: {
    open: async (c) => {
      const p = await go(c, "/fc-ticket");
      await day(p, "10-08").first().evaluate((e) => { const s = e.closest("[style*='overflow-x']"); s.scrollLeft += 44 * 4; });
      await wait(p, 300);
      await day(p, "10-12").click();
      await wait(p, 500);
      const add = button(p, /カレンダーに追加/);
      await toY(p, add, c.view === "l" ? 84 : c.view === "p" ? 540 : 560);
      await add.first().click();
      await wait(p, 500);
      return p;
    },
    marks: [
      { n: 8, label: "カレンダーに追加", at: (p) => button(p, /カレンダーに追加/).first() },
      { n: 9, label: "選べる3つ", side: "r", views: ["p", "d"], at: async (p) => [button(p, /Google カレンダー/), button(p, /Yahoo! カレンダー/), button(p, /Apple \/ その他/)] },
      { n: 9, label: "選べる3つ", side: "l", views: ["l"], at: async (p) => [button(p, /Google カレンダー/), button(p, /Yahoo! カレンダー/), button(p, /Apple \/ その他/)] },
    ],
  },
  watchlist: {
    open: async (c) => {
      const p = await go(c, "/fc-ticket", { "fc-watchlist": ["n1"] });
      await button(row(p, "モーニング娘。'26 見本コンサート"), /申込んだ/).click();
      await wait(p, 500);
      await toY(p, row(p, "モーニング娘。'26 見本コンサート"), c.view === "l" ? 90 : c.view === "p" ? 380 : 330);
      return p;
    },
    marks: [
      { n: 10, label: "気になる", at: (p) => row(p, "アンジュルム").getByRole("button").first() },
      { n: 11, label: "申込んだ", at: (p) => button(row(p, "アンジュルム"), /申込んだ/) },
      { n: 12, label: "入金した", at: (p) => button(row(p, "モーニング娘。'26 見本コンサート"), "入金した") },
      { n: 13, label: "申込取消", at: (p) => button(row(p, "モーニング娘。'26 見本コンサート"), "申込取消") },
    ],
  },
  // 横の画面は低く、3つが1枚に入らないので2枚に分ける
  import: { views: ["p", "d"], open: importOpen((p) => p.getByLabel("コピー範囲の説明を見る"), 130), marks: [PASTE_BOX, CONFIRM, HELP] },
  "import-l1": { views: ["l"], open: importOpen((p) => p.getByLabel("コピー範囲の説明を見る"), 86), marks: [PASTE_BOX, HELP] },
  "import-l2": { views: ["l"], open: importOpen((p) => button(p, "締切を確認"), 190), marks: [CONFIRM] },
  result: {
    size: { l: { width: 932, height: 430 } }, // 375 の高さでは、締切の日時が下のボタンに隠れる
    open: async (c) => {
      const p = await go(c, "/fc-ticket?tab=input");
      await p.locator("textarea").fill(PASTE);
      await button(p, "締切を確認").click();
      await wait(p, 600);
      await toY(p, button(p, /再入力/), c.view === "d" ? 150 : 74);
      return p;
    },
    marks: [
      { n: 17, label: "締切の日時", at: seen((p) => p.getByText(/^申込締切 10\/12/)) },
      { n: 18, label: "貼り直す", at: (p) => button(p, /再入力/) },
    ],
  },
  sync: { views: ["p", "d"], open: syncOpen((p) => p.getByText("メンバー・グループの登録"), 90), marks: [GROUPS, CHECK, ALL_SHOWS] },
  "sync-l1": { views: ["l"], open: syncOpen((p) => p.getByText("メンバー・グループの登録"), 90), marks: [GROUPS] },
  "sync-l2": { views: ["l"], open: syncOpen((p) => p.getByText("配信する予定", { exact: true }), 80), marks: [CHECK, ALL_SHOWS] },
  url: {
    open: async (c) => {
      const p = await go(c, "/fc-ticket?tab=subscribe", { ...sync, "fc-sub-slug": "mihon-mihon-mihon-mihon-mihon-00" });
      await toY(p, p.getByText("同期用URL", { exact: true }), c.view === "l" ? 90 : 300);
      return p;
    },
    marks: [
      { n: 22, label: "カレンダーに追加", at: (p) => p.locator("a[href^='webcal']") },
      { n: 23, label: "URLをコピー", at: (p) => button(p, /URLをコピー/) },
    ],
  },
};
