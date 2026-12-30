// 説明のページの図（本番の画面の写し）を撮った後に、元の画面のプログラムが変わっていないかを見る。変わっていたら、撮り直しが要る道具を名指しで知らせる。
// 組み立て（npm run build）の頭でも毎回回る（知らせるだけで、組み立ては止めない）。
// 使い方: npm run verify:figure-sources             … 見るだけ。変わっていれば失敗で終わる
//         npm run verify:figure-sources -- --accept … 撮り直した後（または、写しと見比べて変わっていないと確かめた後）に、控えを取り直す
// 拾えない物: プログラムは変わらずに、データベースの中身や YouTube の枠の見た目だけが変わった時。
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const WARN = process.argv.includes("--warn");
const SEEN = join(import.meta.dirname, "sources.json");
// 道具 → 画面を作っているプログラムの置き場（中のファイルを全部見る）
const TOOLS = {
  youtube: ["src/features/youtube", "src/features/videos", "src/pages/youtube"],
  "the-ballad": ["src/pages/the-ballad", "src/data/the-ballad", "src/components/PortraitOnly.tsx"],
  "hi-tension": ["src/pages/hi-tension", "src/components/PortraitOnly.tsx"],
  "arigato-beat": ["src/pages/hi-tension/ArigatoBeatQuizPage.tsx", "src/components/PortraitOnly.tsx"],
  "hai-to-diamond": ["src/pages/hai-to-diamond"],
  crossword: ["src/pages/crossword", "src/components/PortraitOnly.tsx"],
  "fc-ticket": ["src/pages/fc-ticket"],
  oshiten: ["public/oshiten/index.html", "public/oshiten/game.js"],
};
const files = (p) => (/\.\w+$/.test(p) ? [p] : readdirSync(join(ROOT, p), { withFileTypes: true }).flatMap((e) => files(`${p}/${e.name}`)))
  .filter((f) => /\.(tsx?|css|json|js|html)$/.test(f) && !/About(Page|Figures)\.tsx$|aboutFigures\.tsx$|\.test\./.test(f)).sort();
// 説明だけの行と改行の違いは、画面に出ないので数えない
const code = (f) => readFileSync(join(ROOT, f), "utf8").split(/\r?\n/).filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)).join("\n");

const ng = [], now = {};
try {
  for (const [tool, where] of Object.entries(TOOLS)) {
    const keep = new Set(Object.entries(JSON.parse(readFileSync(join(ROOT, "src", "data", "about-shots", `${tool}.json`), "utf8"))).flatMap(([id, v]) => Object.keys(v).map((x) => `${id}-${x}.webp`)));
    for (const f of readdirSync(join(ROOT, "public", "about", tool))) if (!keep.has(f)) ng.push(`${tool}: どの図でも使っていない写しが残っている ${f}`);
    const shots = join(ROOT, "src", "data", "about-shots", `${tool}.json`);
    now[tool] = Object.fromEntries(where.flatMap(files).map((f) => [f, createHash("sha256").update(code(f)).digest("hex").slice(0, 12)]));
    for (const [id, views] of Object.entries(JSON.parse(readFileSync(shots, "utf8")))) for (const v of Object.keys(views)) if (!existsSync(join(ROOT, "public", "about", tool, `${id}-${v}.webp`))) ng.push(`${tool}: 写しのファイルが無い ${id}-${v}.webp`);
  }
  if (process.argv.includes("--accept")) writeFileSync(SEEN, JSON.stringify(now, null, 1) + "\n");
  const old = existsSync(SEEN) ? JSON.parse(readFileSync(SEEN, "utf8")) : {};
  for (const [tool, v] of Object.entries(now)) {
    const changed = [...new Set([...Object.keys(v), ...Object.keys(old[tool] ?? {})])].filter((f) => old[tool]?.[f] !== v[f]);
    if (changed.length) ng.push(`${tool}: 元の画面が変わった ${changed.slice(0, 5).map((f) => f.split("/").pop()).join("・")}${changed.length > 5 ? ` ほか${changed.length - 5}件` : ""} → node scripts/figures/capture.mjs ${tool} で撮り直すか、見比べて変わりが無ければ --accept で控え直す`);
  }
} catch (e) { ng.push(`検査そのものが動かなかった: ${e.message}`); }

console.log(`説明のページの写し: 道具${Object.keys(now).length}つ / 知らせ ${ng.length}件`);
for (const x of ng) console.log("NG", x);
if (ng.length && WARN) console.warn("[figures] 説明のページの写しが、今の画面より古いかもしれません。npm run verify:figure-sources で確かめてください");
process.exit(ng.length && !WARN ? 1 : 0);
