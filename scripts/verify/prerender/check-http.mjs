// 住所ごとの返事の番号と、最初から入っている本文を確かめる（読むだけ。何も送らない・書かない）。
// 使い方: node scripts/verify/prerender/check-http.mjs <サイトの住所> [問題番号]
//   例: node scripts/verify/prerender/check-http.mjs https://feature-adsense-crawlable.hop-up-tools.pages.dev AbCdEfGh
// 転送は追わない（末尾の / を付ける転送などが起きていないかも見るため）。
import { payDb } from "../_dbStock.mjs";

const base = (process.argv[2] || "").replace(/\/$/, "");
const puzzle = process.argv[3];
if (!base) { console.error("サイトの住所を渡してください"); process.exit(2); }

// [住所, 期待する番号, 最初の本文に入っているべき文字（無ければ空）]
const REAL = [
  ["/", 200, "HOP-UP"],
  ["/fc-ticket", 200, "DEADLINES"],
  ["/youtube", 200, "HELLO! VIDEO"],
  ["/youtube?p=nonexistent", 200, "HELLO! VIDEO"],
  ["/youtube/pickup", 200, "HELLO! VIDEO"],
  ["/the-ballad", 200, "The Balladデータベース"],
  ["/youtube/about", 200, "公式の再生回数について"],
  ["/the-ballad/about", 200, "公式の再生回数について"],
  ["/hi-tension/about", 200, "公式の再生回数について"],
  ["/hai-to-diamond/about", 200, "公式の再生回数について"],
  ["/arigato-beat/about", 200, "公式の再生回数について"],
  ["/crossword/about", 200, "公式の再生回数について"],
  ["/fc-ticket/about", 200, "カレンダーアプリに同期する"],
  ["/oshiten/about", 200, "お見送り会に来た人を見送るゲームです"],
  ["/hi-tension", 200, "動画再生でスタート"],
  ["/hi-tension/practice", 200, "振り練習"],
  ["/hi-tension/author", 200, "振り付け入力ツール"],
  ["/arigato-beat", 200, "コール練習クイズ"],
  ["/arigato-beat/beat", 200, "コール採譜ツール"],
  ["/arigato-beat/call", 200, "コール練習"],
  ["/hai-to-diamond", 200, "灰toダイヤモンド"],
  ["/hai-to-diamond/", 200, ""],
  ["/hai-to-diamond/red/1", 200, ""],
  ["/youtube/", 200, ""],
  ["/crossword", 200, "パズルギャラリー"],
  ["/crossword/list", 200, "パズルギャラリー"],
  ["/crossword/create", 200, "クロスワードパズル作成"],
  ["/crossword/mine", 200, "自分が作った問題"],
  ["/crossword/tutorial", 200, "練習問題"],
  ["/news", 200, "お知らせ"],
  ["/news/2026-09-11-play-count", 200, "再生回数の件について"],
  ["/privacy", 200, "プライバシーポリシー"],
  ["/terms", 200, "利用規約"],
  ["/oshiten/", 200, ""],
  ["/favicon.ico", 200, ""],
  ["/favicon.svg", 200, "prefers-color-scheme: dark"],
  ["/apple-touch-icon.png", 200, ""],
  ["/ads.txt", 200, "google.com, pub-1984599489866085, DIRECT, f08c47fec0942fa0"],
];
if (puzzle) {
  REAL.push([`/crossword/${puzzle}`, 200, ""], [`/crossword/${puzzle}/ranking`, 200, ""], [`/crossword/hints/${puzzle}`, 200, ""]);
}
const MISSING = [
  ["/hai-to-diamond/nope", 404, "ページが見つかりません"],
  ["/hai-to-diamond/a/b/c", 404, "ページが見つかりません"],
  ["/crossword/nope", 404, ""],
  ["/crossword/ZZZZZZZZ", 404, ""],
  ["/crossword/nope/ranking", 404, ""],
  ["/crossword/hints/nope", 404, ""],
  ["/crossword/ZZZZZZZZ/ranking", 404, ""],
  ["/crossword/hints/ZZZZZZZZ", 404, ""],
  ["/crossword/tutorial/ranking", 404, ""],
  ["/app-shell", 404, ""],
  ["/404", 404, ""],
  ["/this-page-does-not-exist-check", 404, "ページが見つかりません"],
  ["/youtube/nope", 404, "ページが見つかりません"],
  ["/fc-ticket/nope", 404, "ページが見つかりません"],
  ["/news/no-such-news", 404, ""],
];

let bad = 0;
for (const [path, want, text] of [...REAL, ...MISSING]) {
  const res = await payDb(base + path, () => fetch(base + path, { redirect: "manual", headers: { "User-Agent": "hop-up-tools-check" } }));
  const body = await res.text();
  // 説明のページは、本文の番号が「（図の1）」の形で切れずに入っているかも見る（2026-12-13 に、番号が3行に割れて写っていた）
  const split = path.endsWith("/about") && res.status === 200 && (!body.includes("（図の1）") || /（図の\s*</.test(body));
  // 最初から入っている本文の箱（無ければ本文全体）の中を見る
  const box = body.match(/<div id="prerendered"[^>]*>([\s\S]*?)<\/div><\/div>\s*<script/);
  const has = !text || (box ? box[1] : body).includes(text);
  const ok = res.status === want && has && !split;
  if (!ok) bad++;
  const loc = res.headers.get("location");
  console.log(`${ok ? "OK " : "NG "} ${res.status}${loc ? ` → ${loc}` : ""}  ${path}  ${text ? (has ? `本文「${text}」あり` : `本文「${text}」なし`) : ""}${split ? "  番号が切れている" : ""}  ${res.headers.get("content-type") || ""}`);
}
// 決まりを置いていない物・合否を付けない形は、今の動きを書き出すだけ
console.log("\n（合否なし・今の動きの書き出し）");
for (const path of ["/robots.txt", "/fc-ticket/", "/the-ballad/", "/news/", "/fc-ticket/?x=1", "/FC-TICKET", "/fc-ticket.html"]) {
  const res = await fetch(base + path, { redirect: "manual", headers: { "User-Agent": "hop-up-tools-check" } });
  console.log(`    ${res.status}${res.headers.get("location") ? ` → ${res.headers.get("location")}` : ""}  ${path}  ${res.headers.get("content-type") || ""}`);
}
console.log(bad ? `\n食い違い ${bad} 件` : "\nすべて期待どおり");
process.exitCode = bad ? 1 : 0;
