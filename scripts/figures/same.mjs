// 中身がまったく同じ写しを、1つのファイルから読むように、控え（src/data/about-shots）へ印を付ける。番号と囲みは写しの上に重ねる物なので、見た目は変わらない。
// 撮った後に capture.mjs が呼ぶ。全部の道具に付け直す時: node scripts/figures/same.mjs
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export function markSame(tool) {
  const f = join(ROOT, "src", "data", "about-shots", `${tool}.json`), data = JSON.parse(readFileSync(f, "utf8")), seen = {};
  for (const [id, views] of Object.entries(data)) for (const [v, d] of Object.entries(views)) {
    const h = createHash("sha256").update(readFileSync(join(ROOT, "public", "about", tool, `${id}-${v}.webp`))).digest("hex");
    delete d.src;
    if (seen[h]) d.src = seen[h]; else seen[h] = `${id}-${v}`;
  }
  writeFileSync(f, JSON.stringify(data, null, 1) + "\n");
  return Object.values(data).flatMap(Object.values).filter((d) => d.src).length;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const n of readdirSync(join(ROOT, "src", "data", "about-shots"))) console.log(n, markSame(n.replace(".json", "")));
