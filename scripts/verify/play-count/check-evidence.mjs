// 状態表（src/data/play-count.json）が、今のプログラム・お知らせと食い違っていないかを見る。
// 組み立て（npm run build）の頭でも毎回回る（知らせるだけで、組み立ては止めない）。もう1本の check-start.mjs は画面を動かすので手で回す（npm run verify:play-start）
// 使い方: npm run verify:play-count        … 見るだけ。食い違いがあれば失敗で終わる
//         npm run verify:play-count -- --fix … 行番号だけがずれている物を直す（判定は直さない）
//         npm run verify:play-count -- --accept … 始まり方を確かめ直した後に、再生の命令の数を控え直す
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const read = (f) => readFileSync(join(ROOT, f), "utf8").split(/\r?\n/);
const TABLE = "src/data/play-count.json";
const table = JSON.parse(readFileSync(join(ROOT, TABLE), "utf8"));
const fix = process.argv.includes("--fix");
const ng = [];
// 組み立ての中（--warn）では、検査そのものが転んでも組み立てを止めない
if (process.argv.includes("--warn")) process.on("uncaughtException", (e) => { console.warn(`[play-count] 検査そのものが動かなかった: ${e.message}`); process.exit(0); });
let moved = 0, seen = 0;

for (const t of table.tools) for (const f of t.features) for (const e of f.evidence) {
  seen++;
  if (!existsSync(join(ROOT, e.file))) { ng.push(`${t.id}/${f.id}: 証拠のファイルが無い ${e.file} → 移した先を確かめて状態表を直す`); continue; }
  const lines = read(e.file);
  if (lines[e.line - 1]?.includes(e.text)) continue;
  const hits = lines.flatMap((l, i) => (l.includes(e.text) ? [i + 1] : []));
  if (!hits.length) { ng.push(`${t.id}/${f.id}: 証拠の文が無くなった ${e.file}「${e.text}」→ 始まり方を確かめ直す`); continue; }
  const near = hits.reduce((a, b) => (Math.abs(b - e.line) < Math.abs(a - e.line) ? b : a));
  if (fix) { e.line = near; moved++; } else ng.push(`${t.id}/${f.id}: 行がずれた ${e.file}:${e.line} → ${near}`);
}

// 再生の命令・頭出し・部品の置き場の数を、ファイルごとに控えと比べる。増えても減っても失敗にする
// （証拠に載っているファイルの中で増えた時も気づくように、載っていないファイルだけでなく全部を数える）
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const CALL = /\b(playVideo|loadVideoById|loadVideoByUrl|loadPlaylist|loadVideo|cueVideoById|cueVideo|seekTo|play|playChapter|jumpTo|startPlaylist|resume)\??\.?\(|new (window\.)?YT\.Player|autoplay[=:] ?1|youtube\.com\/embed|on(Play|Seek)=/g;
const calls = {};
for (const p of [...walk(join(ROOT, "src")), ...walk(join(ROOT, "public")), ...walk(join(ROOT, "functions"))]) {
  if (!/\.(tsx?|jsx?|html)$/.test(p) || p.endsWith(".d.ts")) continue;
  const kinds = {};   // 種類ごとに数える（止めて置く命令を、始める命令に書き換えただけの時も気づくように）
  for (const l of readFileSync(p, "utf8").split("\n")) if (!/^\s*(\/\/|\*|\/\*)/.test(l)) for (const m of l.match(CALL) ?? []) { const k = m.replace(/[?.(=\s]+$/, ""); kinds[k] = (kinds[k] ?? 0) + 1; }
  if (Object.keys(kinds).length) calls[relative(ROOT, p).replaceAll("\\", "/")] = Object.entries(kinds).sort().map(([k, n]) => `${k}×${n}`).join(" ");
}
const COUNTS = join(import.meta.dirname, "calls.json");
if (process.argv.includes("--accept")) writeFileSync(COUNTS, JSON.stringify({ checkedAt: table.checkedAt, calls }, null, 2) + "\n");
const base = JSON.parse(readFileSync(COUNTS, "utf8"));
for (const f of new Set([...Object.keys(calls), ...Object.keys(base.calls)]))
  if (calls[f] !== base.calls[f]) ng.push(`再生の命令の数が変わった ${f}: ${base.calls[f] ?? "なし"} → ${calls[f] ?? "なし"}（始まり方を確かめ直し、状態表の判定と checkedAt を直してから --accept で控え直す）`);
if (base.checkedAt !== table.checkedAt) ng.push(`控えの日付 ${base.checkedAt} と状態表の checkedAt ${table.checkedAt} が違う（--accept で控え直す）`);

// お知らせが「再生ボタンから遊べるように変更」と書いた道具は、入口の再生が元から付いている再生ボタンのままか
const news = JSON.parse(readFileSync(join(ROOT, "src/data/news.json"), "utf8")).find((n) => n.id === table.newsId);
if (!news) ng.push("お知らせが見つからない");
for (const id of ["hi-tension", "hai-to-diamond"]) {
  const t = table.tools.find((x) => x.id === id);
  if (!news?.bodyAfter.includes(t.name)) ng.push(`お知らせの文に「${t.name}」が無い（道具の名前が食い違う）`);
  if (t.features.find((f) => f.id === "entry")?.verdict !== "native") ng.push(`${t.name}: お知らせは「再生ボタンから遊べるように変更」なのに、状態表の入口が違う`);
}

if (fix && moved) writeFileSync(join(ROOT, TABLE), JSON.stringify(table, null, 2));
console.log(`証拠 ${seen}件 / 行を直した ${moved}件 / 食い違い ${ng.length}件`);
for (const x of ng) console.log("NG", x);
// 組み立ての中（--warn）では知らせるだけで止めない。別の急ぎの直しを本番に出せなくしないため
if (ng.length && process.argv.includes("--warn")) console.warn("[play-count] 状態表と今のプログラムが食い違っています。npm run verify:play-count で確かめてください");
process.exit(ng.length && !process.argv.includes("--warn") ? 1 : 0);
