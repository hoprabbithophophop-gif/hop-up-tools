// The Balladデータベースの説明のページの図の撮り方（形は ../capture.mjs の頭）
// 再生中の画面は embed: "fake"（代わりの部品）で出す。本物の動画は再生しない
import { wait, btn, sideways } from "../lib.mjs";

const PATH = "/the-ballad";
/** 囲む物が画面の上から y の所に来るまで、ページを送る（指で送った時と同じ） */
const scrollTo = async (page, l, y) => {
  const b = await l.boundingBox();
  await page.evaluate((d) => window.scrollBy({ top: d, behavior: "instant" }), b.y - y);
  await wait(page, 300);
};
const tab = (p, name) => p.getByRole("button", { name, exact: true });
const song = (p) => p.locator("main button", { hasText: /回\s*[−+]$/ }).first();
const compare = (p) => btn(p, /^聴き比べ/);
const member = (p) => p.locator("main .acc-grid button", { hasText: /×\d+/ }).first();
const official = (p) => btn(p, "公式映像");
const openSong = async (p, s = song(p)) => { await s.click(); await compare(p).waitFor(); await wait(p, 600); };
const openMember = async (p) => { await openSong(p); await member(p).click(); await official(p).waitFor(); await wait(p, 600); };
const openQuiz = async (p) => { await tab(p, "Omake").click(); await wait(p, 600); };
const quizRow = (p) => p.locator("main button", { hasText: "どの公演のふるさと" }).last();
const choices = (p) => p.locator("button:visible", { hasText: /^\d+\/\d+\(/ });

// 横のスマートフォンでは、どの画面の代わりにも案内だけが出るので、横の写しは案内の図（landscape）だけ撮る（一番下で、ほかの図から横を外す）
export const shots = {
  landscape: sideways("/the-ballad", 6, "映像も止まる"),
  tabs: {
    open: async ({ open, view }) => { const p = await open(PATH); if (view === "l") await scrollTo(p, tab(p, "Songs"), 200); return p; },
    // 札を置く所は向きで変える（横とパソコンは左右と下が空いている。縦は検索の欄の下の端に掛ける）
    marks: [["Songs", "曲", "ts", "l"], ["Members", "人", "ts", "bs"], ["Shows", "公演", "ts", "be"], ["Mine", "行った公演", "bs", "bs"], ["Omake", "映像とクイズ", "ts", "r"]]
      .flatMap(([name, label, tall, wide], i) => [[tall, ["p"]], [wide, ["l", "d"]]].map(([side, views]) => ({ n: i + 1, label, side, views, at: (p) => tab(p, name) }))),
  },
  song: {
    open: async ({ open, view }) => { const p = await open(PATH); await openMember(p); if (view !== "p") await scrollTo(p, song(p), view === "l" ? 40 : 330); return p; },
    marks: [
      { n: 7, label: "曲を開く", side: "te", at: song },
      { n: 8, label: "映像一覧", side: "is", at: compare },
      { n: 9, label: "公演が並ぶ", side: "i", at: member },
      { n: 10, label: "この曲を再生", side: "l", at: official },
    ],
  },
  // 横のスマートフォンでは、映像だけで画面の高さを超え、下の一覧まで送れない（窓は画面に固定されている）ので、縦とパソコンだけ
  compare: {
    views: ["p", "d"],
    open: async ({ open }) => { const p = await open(PATH, { embed: "fake" }); await openSong(p); await compare(p).click(); await wait(p, 2500); return p; },
    marks: [{ n: 11, label: "切り替わる", side: "i", at: (p) => p.locator("button:visible", { hasText: /^(?!.*再生中).*\d+\/\d+\(.+\) \d+:\d+/ }).first() }],
  },
  // 上と同じ理由で、横のスマートフォンではボタンが画面の外にある
  report: {
    views: ["p", "d"],
    open: async ({ open }) => { const p = await open(PATH, { embed: "fake" }); await openMember(p); await official(p).click(); await wait(p, 2500); return p; },
    marks: [{ n: 12, label: "ずれを知らせる", at: (p) => btn(p, "再生がおかしい") }],
  },
  mine: {
    open: async ({ open, view }) => {
      const p = await open(PATH); await tab(p, "Mine").click(); await wait(p); // 印が1つも無い時は、一覧は初めから開いている
      await p.locator("button[aria-pressed]").nth(0).click(); await wait(p, 300);
      if (view === "l") await scrollTo(p, btn(p, "参戦した公演を選ぶ"), 20);
      return p;
    },
    marks: [{ n: 13, label: "印を付ける", at: (p) => p.locator("button[aria-pressed]").nth(0) }],
  },
  omake: {
    open: async ({ open, view }) => { const p = await open(PATH); await openQuiz(p); await scrollTo(p, quizRow(p), view === "p" ? 500 : view === "l" ? 170 : 480); return p; },
    marks: [{ n: 14, label: "クイズを開く", at: quizRow }],
  },
  quiz: {
    open: async ({ open, view }) => {
      const p = await open(PATH, { embed: "fake" }); await openQuiz(p); await quizRow(p).click(); await wait(p); await btn(p, "スタート").click(); await wait(p, 2500);
      // 横のスマートフォンでは、映像の下だけを送って答えを見る
      if (view === "l") { await choices(p).first().evaluate((e) => { let a = e; while (a && getComputedStyle(a).overflowY !== "auto") a = a.parentElement; a.scrollTop += e.getBoundingClientRect().top - a.getBoundingClientRect().top - 4; }); await wait(p, 300); }
      return p;
    },
    marks: [{ n: 15, label: "公演を選ぶ", at: async (p, view) => (view === "l" ? choices(p).first() : choices(p).all()) }],
  },
};
for (const [id, s] of Object.entries(shots)) if (id !== "landscape") s.views = ["p", "d"];
