// ハイ！テンションの説明のページの図の撮り方（形は ../capture.mjs の頭）
import { wait, btn, player, sideways } from "../lib.mjs";

// 絵の中の場所（マス目のマスなど、部品になっていない所）を囲む時に使う
const area = (f) => ({ first: () => ({ boundingBox: f }) });
const label = (name) => (p) => p.getByRole("dialog").getByText(name, { exact: true }).locator("..");

// ---- 設定 ----
const settings = (row, gap = 12) => async ({ open }) => {
  const p = await open("/hi-tension");
  await p.getByLabel("表示設定").click();
  await wait(p);
  // 板の中だけを、本番で指を動かした時と同じように送る
  if (row) await p.getByRole("dialog").getByText(row, { exact: true }).evaluate((e, gap) => {
    const box = e.closest("[role=dialog]").firstElementChild;
    box.scrollTop += e.getBoundingClientRect().top - box.getBoundingClientRect().top - gap;
  }, gap);
  await wait(p, 300);
  return p;
};
const ROWS = {
  video: { n: 7, label: "動画を切り替える", side: "ie", at: label("映像") },
  light: { n: 8, label: "まとめて軽くする", side: "ts", at: (p) => p.getByRole("dialog").getByText("かるくする", { exact: true }) },
  crowd: { n: 9, label: "ほかの人の手の量", side: "ie", at: label("群衆の✋") },
  graph: { n: 10, label: "グラフを出すか", side: "ie", at: label("盛り上がりタイムライン") },
  motion: { n: 11, label: "手が跳ねるか", side: "ie", at: label("動き") },
};
// 横の画面では、動画の下の板に1段ずつしか入らない
const one = (row, from, gap) => ({ views: ["l"], open: settings(from, gap), marks: [ROWS[row]] });

// ---- 再生中・終わった後 ----
const hand = (p) => p.locator("button:visible:has(svg)").last();
const play = async (open) => {
  const p = await open("/hi-tension", { embed: "fake", settle: 9000 });
  const graph = p.locator("div[aria-hidden] > canvas").first();
  // グラフの中身が混んでいて届かない時があるので、届くまで開き直す
  for (let i = 0; i < 4; i++) {
    await player(p, "state", 1);
    await wait(p, 2600);
    if (await graph.waitFor({ timeout: 12000 }).then(() => true, () => false)) return p;
    await p.reload();
    await wait(p, 9000);
  }
  throw new Error("グラフが届かない");
};

// ---- 振り練習 ----
const BEAT = 60000 / 155;
const COL = { L: 0, M: 1, R: 2 }, ROW = { U: 0, M: 1, L: 2 };
const pad = (p) => p.locator("canvas").locator("..");
const cells = (...zs) => (p) => area(async () => {
  const b = await pad(p).boundingBox(), w = b.width / 3, h = b.height / 3;
  const xs = zs.map((z) => COL[z[1]]), ys = zs.map((z) => ROW[z[0]]);
  return { x: b.x + Math.min(...xs) * w, y: b.y + Math.min(...ys) * h, width: (Math.max(...xs) - Math.min(...xs) + 1) * w, height: (Math.max(...ys) - Math.min(...ys) + 1) * h };
});
const numbers = (p) => p.getByText("1", { exact: true }).locator("..");
const number = (n) => (p) => p.getByText(String(n), { exact: true });
// 曲の start（ミリ秒）から始まる所を、指でなぞりながら進める。path = [[始まりからのミリ秒, マス], …]
const trace = async (open, start, path) => {
  const p = await open("/hi-tension/practice", { embed: "fake" });
  await p.getByText("練習スタート").click();
  await wait(p, 2600);
  const at = (ms) => player(p, "time", (start + ms) / 1000);
  const b = await pad(p).boundingBox();
  const go = (z) => p.mouse.move(b.x + ((COL[z[1]] + 0.5) * b.width) / 3, b.y + ((ROW[z[0]] + 0.5) * b.height) / 3);
  await at(path[0][0] - 60);
  await go(path[0][1]);
  await p.mouse.down();
  for (const [ms, z] of path) { await at(ms); await go(z); await wait(p, 90); }
  return p;
};

const total = (p) => p.getByText("歴代累計").locator("..");

export const shots = {
  entry: {
    open: ({ open }) => open("/hi-tension"),
    marks: [
      { n: 1, label: "左右に動かす", at: ".hi-color-strip" },
      { n: 2, label: "押すと始まる", at: (p) => p.frameLocator("iframe").locator(".ytmCuedOverlayPlayButton:visible, .ytp-large-play-button:visible") },
    ],
  },
  play: {
    open: async ({ open, view }) => {
      const p = await play(open);
      await player(p, "time", 94);
      await player(p, "run", 1);
      for (let i = 0; i < 12; i++) { await hand(p).click(); await wait(p, 290); }
      // 最後に挙げた手が見えている間に、絵の動きを止める。パソコンでは手が大きく、上がりきると数字に重なるので、下りてくる所まで待つ
      if (view === "d") await wait(p, 150);
      await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
      await player(p, "stop");
      return p;
    },
    marks: [
      { n: 3, label: "押すと手が挙がる", at: hand },
      { n: 4, label: "手を挙げた数", at: (p) => hand(p).locator("xpath=preceding-sibling::div[1]") },
      { n: 5, label: "みんなの手が集まった所", at: "div[aria-hidden] > canvas" },
    ],
  },
  gear: {
    open: ({ open }) => open("/hi-tension"),
    marks: [{ n: 6, label: "設定を開く", at: "[aria-label='表示設定']" }],
  },
  "settings-p": {
    views: ["p"], open: settings(), marks: Object.values(ROWS),
  },
  "settings-d1": { views: ["d"], open: settings(), marks: [ROWS.video, ROWS.light] },
  "settings-d2": { views: ["d"], open: settings("群衆の✋"), marks: [ROWS.crowd, ROWS.graph, ROWS.motion] },
  "settings-l1": one("video", "映像"),
  "settings-l2": one("light", "かるくする", 34),
  "settings-l3": one("crowd", "群衆の✋"),
  "settings-l4": one("graph", "盛り上がりタイムライン"),
  "settings-l5": one("motion", "動き"),
  end: {
    open: async ({ open }) => {
      const p = await play(open);
      const lag = [-70, 20, 45, -25, 10, 90, 30, -10, 60, 15, -40, 25];
      for (let i = 0; i < 12; i++) {
        await player(p, "time", (11563 + BEAT * 48 * i + lag[i] - 250) / 1000);
        await wait(p, 260);
        await hand(p).click();
      }
      await player(p, "state", 0);
      await wait(p, 3500);
      return p;
    },
    marks: [
      { n: 12, label: "今回の数", at: (p) => p.getByText("あなたのハイ！").locator("..") },
      { n: 13, label: "全員の合計", side: "r", at: total, views: ["p"] },
      { n: 13, label: "全員の合計", side: "bs", at: total, views: ["l", "d"] },
      { n: 14, label: "点が自分", side: "is", at: (p) => p.getByText("みんなの盛り上がり").locator("..") },
      { n: 15, label: "拍とのずれ", side: "is", at: (p) => p.getByText("リズム", { exact: true }).locator("..") },
      { n: 16, label: "X の投稿画面へ", side: "ts", at: (p) => btn(p, "でシェアする"), views: ["p"] },
      // 横の画面とパソコンでは、上も下も左右も字や絵で埋まっていて説明が入らないので、番号だけ
      { n: 16, side: "l", at: (p) => btn(p, "でシェアする"), views: ["l", "d"] },
    ],
  },
  finger: {
    open: ({ open }) => open("/hi-tension"),
    marks: [{ n: 17, label: "振り練習を開く", at: "[aria-label='上級編へ']" }],
  },
  landscape: sideways("/hi-tension/practice", 28, "動画も止まる"),
  practice: {
    views: ["p", "d"],
    open: ({ open }) => open("/hi-tension/practice"),
    marks: [
      { n: 18, label: "動画を切り替える", at: (p) => ["LIVE映像", "MV", "Stage Practice"].map((t) => btn(p, t)) },
      { n: 19, label: "押すと始まる", side: "l", at: (p) => p.getByText("▶ 練習スタート") },
      { n: 20, label: "動きの順番", at: numbers },
      { n: 21, label: "指でなぞる所", side: "is", at: pad },
      { n: 22, label: "再生を遅くする", side: "ts", at: (p) => ["0.5x", "0.75x", "1x"].map((t) => p.getByRole("button", { name: t, exact: true })) },
      { n: 23, label: "曲の頭に戻る", side: "te", at: (p) => btn(p, "最初から") },
      { n: 24, label: "ずれを直す", side: "r", padR: 8, gap: 6, at: (p) => [btn(p, "-50ms"), p.getByText("0ms", { exact: true })] },
    ],
  },
  "practice-a": {
    views: ["p", "d"],
    // 2番の動きだけ、わざとなぞらない
    open: ({ open }) => trace(open, 11563, [[0, "UR"], [120, "UM"], [260, "UL"], [500, "UL"], [880, "UL"], [920, "UM"], [1010, "UL"], [1250, "UL"], [1420, "UL"], [1560, "UL"], [1640, "UM"], [1780, "UR"], [1850, "UR"]]),
    marks: [
      { n: 25, label: "今の動き", side: "b", at: number(6) },
      { n: 26, label: "指を動かす所", side: "bs", at: cells("UL", "UR") },
    ],
  },
  "practice-b": {
    views: ["p", "d"],
    open: ({ open }) => trace(open, 76595, [[0, "UL"], [300, "UL"], [450, "UR"], [700, "UR"], [850, "ML"], [1050, "ML"], [1180, "MM"], [1250, "MM"]]),
    marks: [{ n: 27, label: "動きは9つ", at: numbers }],
  },
};
