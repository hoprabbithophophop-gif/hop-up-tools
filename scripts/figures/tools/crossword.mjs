// クロスワードの説明のページの図の撮り方（形は ../capture.mjs の頭）
// みんなが作った問題の題名・作った人の名前・カギ・答え・ランキングの名前・ヒントは写さず、ここにある見本に替える。
// 始める・答え合わせ・ランキングに載せる などの受付（/api/…）には送らず、見本の返事を返す
import { wait, btn, embedTitles, sideways } from "../lib.mjs";

const ID = "mihon001"; // 見本の問題の番号（本物の棚には無い）
const VIDEO = "acQZk0gb8SA"; // 作る画面の見本の行に最初から付いている動画
// [答え, よこ, たて, 向き, カギ]
const WORDS = [
  ["コアラ", 3, 0, "h", "ユーカリの葉を食べて、木の上で長く眠る動物"],
  ["ラクダ", 5, 0, "v", "背中にこぶがあり、砂漠で荷物を運ぶ動物"],
  ["ネコ", 7, 1, "v", "ニャーと鳴き、家でよく飼われる動物"],
  ["ダイコン", 5, 2, "h", "おでんに入れたり、おろしたりする白い野菜"],
  ["イチゴ", 6, 2, "v", "ショートケーキの上に乗る、赤い実"],
  ["ゴリラ", 4, 3, "v", "胸をたたく姿で知られる、大きなサルの仲間"],
  ["リンゴ", 4, 4, "h", "青森県でたくさん作られている、丸い果物"],
  ["ハサミ", 2, 4, "v", "紙や布を切る時に使う、2枚の刃の道具"],
  ["サクラ", 2, 5, "h", "春に咲く、うすいピンク色の花"],
  ["テガミ", 0, 6, "h", "便せんに書き、切手をはって送る物"],
];
const keys = (w) => [...w[0]].map((_, i) => (w[3] === "h" ? `${w[1] + i},${w[2]}` : `${w[1]},${w[2] + i}`));
const CELLS = Object.fromEntries(WORDS.flatMap((w) => keys(w).map((k, i) => [k, w[0][i]])));
const heads = [...new Set(WORDS.map((w) => `${w[1]},${w[2]}`))].sort((a, b) => { const [x, y] = a.split(",").map(Number), [p, q] = b.split(",").map(Number); return y - q || x - p; });
const TITLES = ["食べ物と動物のクロスワード", "台所にある物", "春夏秋冬の言葉", "文房具のなぞ", "乗り物いろいろ", "天気と空", "体を動かす遊び", "海の生き物", "森の生き物", "町で見る物", "朝ごはん", "道具の名前", "花と木"];
const ROW = {
  id: ID, title: TITLES[0], genre: "hello", tags: [], created_at: "2026-11-20T03:00:00+00:00", is_beginner: false, group_tags: [], play_count: 3,
  body: {
    version: 1, width: 9, height: 7, creatorName: "作った人の名前",
    clues: WORDS.map(([a, x, y, d, clue]) => ({ clueIndex: heads.indexOf(`${x},${y}`) + 1, direction: d === "h" ? "horizontal" : "vertical", startX: x, startY: y, clue, length: a.length, hint: { kind: "youtube", videoId: VIDEO, startSec: 0 } })),
  },
};
const SCORES = [["名前A", 83, 0, 0], ["名前B", 154, 2, 0], ["名前C", 201, 0, 1]].map(([display_name, time_seconds, reveals, misses], i) => ({ id: i + 1, display_name, time_seconds, reveals, misses, updated_at: `2026-11-2${i + 1}T03:00:00+00:00` }));
const MINE = [{ id: ID, title: "花と木", plays: 3 }, { id: "mihon002", title: "天気", plays: 0 }];

// 一覧の問題は、並び・日付・答えの数・遊ばれた回数を本番のままにして、題名と作った人だけを替える
const mocker = () => {
  const seen = [];
  return (u, json) => {
    const p = u.pathname, q = decodeURIComponent(u.search);
    if (json === null) {
      if (p === "/api/crossword-play") return { ok: true, token: "00000000-0000-4000-8000-000000000001", startedAt: Date.now(), correct: true, answers: WORDS.map((w) => [...w[0]]), timeSeconds: 83, rankable: true, counted: false, activeMs: 83000, open: true };
      if (p === "/api/crossword-score") return { ok: true };
      return null;
    }
    if (p.endsWith("/crossword_scores")) return SCORES;
    if (!p.endsWith("/crossword_puzzles")) return null;
    if (q.includes(`id=eq.${ID}`)) return [ROW];
    if (q.includes("id=in.(") && q.includes(ID)) return q.includes("play_count") ? MINE.map((m) => ({ id: m.id, play_count: m.plays })) : [];
    if (!Array.isArray(json)) return null;
    return json.map((r) => {
      if (!("title" in r)) return r;
      if (!seen.includes(r.id)) seen.push(r.id);
      const i = seen.indexOf(r.id);
      return { ...r, title: TITLES[i % TITLES.length], body: { ...r.body, creatorName: "作った人の名前" } };
    });
  };
};
const SEEN = { crossword_seen_help: "1", crossword_seen_first_cell: "1" };
const start = ({ open }, path, storage = {}) => open(path, { mock: mocker(), storage: { ...SEEN, ...storage } });
// 縦に長い物を見せる時: 囲む物の上の端が、画面の上から y の所に来るまで送る（box を渡すと、その窓の中だけを送る）
const bring = async (page, sel, y, box) => { await page.locator(sel).first().evaluate((e, [y, box]) => { const d = e.getBoundingClientRect().top - y; (box ? document.querySelector(box) : window).scrollBy(0, d); }, [y, box]); await wait(page, 600); };
const scroll = async (page, y) => { await page.evaluate((v) => window.scrollTo(0, v), y); await wait(page, 500); };
const list = async (c) => { const p = await start(c, "/crossword"); await p.locator("article").first().waitFor({ timeout: 25000 }); await wait(p, 1500); return p; };
const solve = async (c, storage) => { const p = await start(c, `/crossword/${ID}`, storage); await p.locator("[data-board-box]").waitFor({ timeout: 25000 }); await wait(p, 1500); return p; };
// 作る画面: 見本の言葉を欄に書き、盤が組み上がるのを待つ
const LINES = ["青森県でたくさん作られている果物は【リンゴ】", "【ゴリラ】は胸をたたく姿で知られる動物", "背中にこぶがある【ラクダ】は砂漠で荷物を運ぶ", "おでんに入れる白い野菜は【ダイコン】"];
const make = async (c, hints = false) => {
  const draft = { version: 3, bulkText: "", hints: {}, hintLabels: {}, clues: {}, clueLines: {}, board: null, proposals: null, picked: null, title: "", creatorName: "", tags: [], isBeginner: false };
  if (hints) for (const w of ["リンゴ", "ゴリラ", "ラクダ", "ダイコン"]) draft.hints[w] = { kind: "youtube", videoId: VIDEO, startSec: 0 };
  const p = await start(c, "/crossword/create", { crossword_draft_v3: draft });
  await p.locator("textarea").first().fill(LINES.join("\n"));
  await p.evaluate(() => { document.activeElement.blur(); document.querySelector("textarea").scrollTop = 0; });
  await wait(p, 3500);
  return p;
};
const mine = (c) => start(c, "/crossword/mine", { crossword_my_puzzles: MINE.map((m, i) => ({ id: m.id, title: m.title, key: "0".repeat(64), createdAt: 9 - i })) });

// マスは短い言葉（ネコ）を押す。答えの枠の左が空いて、札が枠を隠さない
const press = async (c) => { const p = await solve(c); await p.locator("li", { hasText: WORDS[2][4] }).click(); await p.mouse.move(3, 300); await wait(p, 1200); return p; };
const sheet = async (c) => { const p = await make(c, true); await p.locator("[data-word-list] button", { hasText: "ゴリラ" }).first().click(); await wait(p, 5000); await embedTitles(p); await p.mouse.move(3, 300); return p; };
const key = (p, s) => p.locator("button:visible", { hasText: new RegExp(`^${s}$`) });

// 横のスマートフォンでは、どの画面の代わりにも案内だけが出るので、横の写しは案内の図（landscape）だけ撮る（一番下で、ほかの図から横を外す）
export const shots = {
  landscape: sideways("/crossword", 7, "タイムも止まる"),
  gallery: {
    open: async (c) => { const p = await list(c); if (c.view === "l") await scroll(p, 66); return p; },
    marks: [
      { n: 1, label: "並び順", at: "select[aria-label='並び替え']", side: "l", views: ["p"] },
      { n: 1, label: "並び順", at: "select[aria-label='並び替え']", side: "te", views: ["l", "d"] },
      { n: 2, label: "作った人で探す", at: "input[aria-label='作った人の名前で検索']", side: "ts" },
      { n: 3, label: "グループ", at: (p) => p.locator("label select"), side: { p: "r", l: "bs", d: "bs" } },
      { n: 4, label: "タグ", at: "input[aria-label='タグ']", side: { p: "be", l: "bs", d: "bs" } },
      { n: 5, label: "印のある問題だけ", at: (p) => p.locator("label", { hasText: "初めての人向け" }), side: "bs" },
      { n: 6, label: "押すと解く画面へ", at: "article", side: { p: "te", l: "be", d: "be" } },
    ],
  },
  board: {
    open: (c) => solve(c),
    marks: [
      { n: 8, label: "遊び方", at: "button[aria-label='遊び方']" },
      { n: 9, label: "マス", at: "[data-board-box]" },
    ],
  },
  clues: {
    open: async (c) => { const p = await solve(c); await bring(p, "main li", c.view === "l" ? 150 : 300); return p; },
    marks: [{ n: 10, label: "カギ", at: "main li", side: "te" }],
  },
  keypad: {
    open: async (c) => { const p = await press(c); if (c.view === "l") { await p.locator("button:visible", { hasText: "決定" }).first().scrollIntoViewIfNeeded(); await wait(p, 600); } return p; },
    marks: [{ n: 11, label: "文字盤", at: (p) => [key(p, "ワ"), key(p, "ー"), key(p, "オ")] }],
  },
  hints: {
    open: async (c) => { const p = await press(c); await key(p, "ヒント").click(); await p.mouse.move(3, 300); await wait(p, 5000); await embedTitles(p); return p; },
    marks: [
      { n: 12, label: "動画やリンク", at: (p) => key(p, "ヒント"), side: { p: "be", l: "l", d: "l" } },
      { n: 13, label: "正しい字を入れる", at: (p) => key(p, "1文字見る"), side: "r" },
    ],
  },
  name: {
    open: async (c) => {
      const answers = { ...CELLS }, last = keys(WORDS[9])[0];
      delete answers[last];
      const p = await solve(c, { [`crossword_progress_${ID}`]: { userAnswers: answers, elapsedSeconds: 80, reveals: 0, savedAt: Date.now(), play: { token: "00000000-0000-4000-8000-000000000001", localStart: Date.now() - 80000 } } });
      await p.locator("li", { hasText: WORDS[9][4] }).click(); await wait(p, 1200);
      await key(p, "テ").click();
      await p.getByText("載せない").waitFor({ timeout: 20000 }); await p.getByText("読み込み中…").waitFor({ state: "detached", timeout: 20000 }); await wait(p, 1500);
      return p;
    },
    marks: [
      { n: 14, label: "名前欄", at: "[role=dialog] input", side: { p: "te", l: "r", d: "te" } },
      { n: 15, label: "記録を載せる", at: (p) => key(p, "載せる") },
      { n: 16, label: "記録は載らない", at: (p) => key(p, "載せない") },
    ],
  },
  card: {
    open: async (c) => { const p = await list(c); await bring(p, "article", 60); return p; },
    clip: async (p) => { const b = await p.locator("article").first().boundingBox(); return [b.y - 12, b.y + b.height + 1]; },
    marks: [{ n: 17, label: "記録を見る", at: (p) => p.locator("article a", { hasText: "ランキング" }) }],
  },
  ranking: {
    open: async (c) => { const p = await start(c, `/crossword/${ID}/ranking`); await p.getByText("ノーミス・ノーアシスト").waitFor({ timeout: 25000 }); await wait(p, 1500); return p; },
    marks: [{ n: 18, label: "間違いなし・1文字見るなし", at: (p) => p.getByText("ノーミス・ノーアシスト"), side: { p: "bs", l: "r", d: "r" } }],
  },
  entry: {
    open: list,
    clip: async (p) => { const b = await p.locator("main > div").nth(1).boundingBox(); return [0, b.y + b.height + 12]; },
    marks: [{ n: 19, label: "問題を作る画面へ", at: (p) => p.locator("main a", { hasText: "作る" }) }],
  },
  make: {
    open: async (c) => { const p = await make(c, true); if (c.view === "l") await bring(p, "textarea", 184); return p; },
    marks: [
      { n: 20, label: "答えを【 】で囲む", at: "textarea", side: { p: "be", l: "te", d: "te" } },
      { n: 21, label: "答えを動かす", at: "[data-mini-open]", side: "ibe" },
      { n: 22, label: "公開前に解く", at: (p) => p.locator("[data-create-head] button", { hasText: "試す" }), side: { p: "be", l: "be", d: "r" } },
      { n: 23, label: "題名を付ける画面へ", at: "[data-dock-share]", side: { p: "ts", l: "ibs", d: "ts" } },
    ],
  },
  clue: {
    open: sheet,
    marks: [{ n: 24, label: "カギ", at: "[data-clue-input]", side: { p: "be", l: "te", d: "te" } }],
  },
  hint: {
    open: async (c) => { const p = await sheet(c); if (c.view === "l") await bring(p, "[data-hint-state]", 100, "[data-hint-sheet]"); return p; },
    marks: [{ n: 25, label: "ヒント", at: (p) => [p.locator("[data-hint-kind]").locator(".."), p.locator("[data-hint-sheet] iframe")], side: "te" }],
  },
  publish: {
    open: async (c) => {
      const p = await make(c, true);
      await p.locator("[data-dock-share]").click(); await wait(p, 1200);
      await p.locator("[data-share-sheet] input").first().fill(TITLES[0]);
      await p.evaluate(() => document.activeElement.blur()); await p.mouse.move(3, 300);
      if (c.view === "l") await bring(p, "[data-share-sheet] input", 150, "[data-share-sheet]");
      await wait(p);
      return p;
    },
    marks: [
      { n: 26, label: "題名", at: "[data-share-sheet] input", side: "te" },
      { n: 27, label: "一覧に載る", at: "[data-save]", side: "ibs" },
    ],
  },
  minelink: {
    open: async (c) => { const p = await make(c, true); if (c.view === "l") await bring(p, "[data-create-mine]", 230); return p; },
    marks: [{ n: 28, label: "作った問題の一覧へ", at: "[data-create-mine]", side: "ts" }],
  },
  mine: {
    open: mine,
    marks: [
      { n: 29, label: "答えもカギも変える", at: (p) => p.locator("a", { hasText: "組み直す" }) },
      { n: 30, label: "ヒントだけ変える", at: (p) => p.locator("a", { hasText: "ヒントを直す" }) },
      { n: 31, label: "元に戻せない", at: (p) => p.locator("li").nth(1).locator("button", { hasText: "消す" }) },
    ],
  },
  transfer: {
    open: async (c) => { const p = await mine(c); if (c.view === "l") await scroll(p, 260); return p; },
    marks: [
      { n: 32, label: "作った端末で押す", at: (p) => btn(p, "合言葉を出す"), side: "r" },
      { n: 33, label: "別の端末で入れる", at: "#transfer-input", side: { p: "bs", l: "bs", d: "bs" } },
    ],
  },
};
// 札を置く所を向きごとに変える時は side に { p, l, d } と書く。共通の道具は1つの向きに1つの side しか受け取らないので、向きごとの印に分ける
for (const s of Object.values(shots)) s.marks = s.marks.flatMap((m) => (typeof m.side === "object" ? ["p", "l", "d"].map((v) => ({ ...m, side: m.side[v], views: [v] })) : [m]));
for (const [id, s] of Object.entries(shots)) if (id !== "landscape") s.views = ["p", "d"];
