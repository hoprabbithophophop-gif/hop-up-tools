// 状態表（src/data/play-count.json）が、今のプログラム・お知らせと食い違っていないかを見る。
// 使い方: npm run verify:play-count        … 見るだけ。食い違いがあれば失敗で終わる
//         npm run verify:play-count -- --fix … 行番号だけがずれている物を直す（判定は直さない）
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const read = (f) => readFileSync(join(ROOT, f), "utf8").split(/\r?\n/);
const TABLE = "src/data/play-count.json";
const table = JSON.parse(readFileSync(join(ROOT, TABLE), "utf8"));
const fix = process.argv.includes("--fix");
const ng = [];
let moved = 0, seen = 0;

for (const t of table.tools) for (const f of t.features) for (const e of f.evidence) {
  seen++;
  const lines = read(e.file);
  if (lines[e.line - 1]?.includes(e.text)) continue;
  const hits = lines.flatMap((l, i) => (l.includes(e.text) ? [i + 1] : []));
  if (!hits.length) { ng.push(`${t.id}/${f.id}: 証拠の文が無くなった ${e.file}「${e.text}」→ 始まり方を確かめ直す`); continue; }
  const near = hits.reduce((a, b) => (Math.abs(b - e.line) < Math.abs(a - e.line) ? b : a));
  if (fix) { e.line = near; moved++; } else ng.push(`${t.id}/${f.id}: 行がずれた ${e.file}:${e.line} → ${near}`);
}

// 再生を始める命令が、状態表のどの証拠にも出てこないファイルに増えていないか
const known = new Set(table.tools.flatMap((t) => t.features.flatMap((f) => f.evidence.map((e) => e.file))));
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const START = /\b(playVideo|loadVideoById|loadVideoByUrl|loadPlaylist|loadVideo|cueVideoById)\??\.?\(|new (window\.)?YT\.Player|autoplay=1|youtube\.com\/embed/;
for (const p of [...walk(join(ROOT, "src")), ...walk(join(ROOT, "public")), ...walk(join(ROOT, "functions"))]) {
  if (!/\.(tsx?|jsx?|html)$/.test(p) || p.endsWith(".d.ts")) continue;
  const f = relative(ROOT, p).replaceAll("\\", "/");
  if (known.has(f)) continue;
  if (readFileSync(p, "utf8").split("\n").some((l) => START.test(l) && !/^\s*(\/\/|\*)/.test(l))) ng.push(`状態表に無いファイルに再生の命令がある: ${f}`);
}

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
process.exit(ng.length ? 1 : 0);
