// 説明のページの写しと、今の本番の画面（差し替えなし・別に撮り直した物）を並べ、ずれを測る。
// 使い方: 1) node scripts/figures/capture.mjs <道具> --real <置き場>   2) node scripts/figures/compare.mjs <道具> <置き場>
//   <置き場>/pairs/<道具>-<図>-<向き>.png に、左=本番・右=説明ページの写し・下=ずれの一覧 を並べた絵ができる。
//   比べる物: 画面の中の字・ボタン・絵・動画の枠の、位置と大きさ。差し替えた字は中身が違うので、字の大きさと行の頭の位置だけを比べる。
//   置き場の絵には本物のサムネイルが写るので、外に出さない。
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [tool, dir] = process.argv.slice(2);
const MINE = join(ROOT, "node_modules", ".shots"), PAIRS = join(dir, "pairs");
mkdirSync(PAIRS, { recursive: true });
const inMask = (r, masks) => masks.some((m) => r.x + r.w / 2 >= m[0] - 1 && r.x + r.w / 2 <= m[0] + m[2] + 1 && r.y + r.h / 2 >= m[1] - 1 && r.y + r.h / 2 <= m[1] + m[3] + 1);
const out = [];
// 今のページに載せている写しだけを比べる（前に撮って使わなくなった物は見ない）
const now = JSON.parse(readFileSync(join(ROOT, "src", "data", "about-shots", `${tool}.json`), "utf8"));
const shown = new Set(Object.entries(now).flatMap(([id, v]) => Object.keys(v).map((k) => `${tool}-${id}-${k}.json`)));
for (const f of readdirSync(MINE).filter((x) => x.startsWith(`${tool}-`) && x.endsWith(".json") && shown.has(x)).sort()) {
  const name = f.replace(/\.json$/, ""), other = join(dir, f);
  if (!existsSync(other)) { out.push({ name, verdict: "未確認", why: "本番側が撮れていない" }); continue; }
  const a = JSON.parse(readFileSync(join(MINE, f), "utf8")), b = JSON.parse(readFileSync(other, "utf8")), masks = [...a.masks, ...b.masks];
  const worst = { x: 0, y: 0, w: 0, h: 0 }, off = [], lost = [], used = new Set();
  let n = 0;
  for (const r of b.rects) {
    if (inMask(r, masks)) continue;
    let best = -1, gap = 1e9;
    a.rects.forEach((q, i) => { if (used.has(i) || q.k !== r.k || q.t !== r.t) return; const d = Math.abs(q.x - r.x) + Math.abs(q.y - r.y); if (d < gap) { gap = d; best = i; } });
    if (best < 0) { lost.push(`${r.k}「${r.t}」`); continue; }
    used.add(best); n++;
    const q = a.rects[best], d = { x: Math.abs(q.x - r.x), y: Math.abs(q.y - r.y), w: Math.abs(q.w - r.w), h: Math.abs(q.h - r.h) };
    for (const k of Object.keys(worst)) worst[k] = Math.max(worst[k], d[k]);
    if (Math.max(d.x, d.y, d.w, d.h) > 1) off.push(`${r.k}「${r.t}」 ${Object.entries(d).filter(([, v]) => v > 1).map(([k, v]) => `${{ x: "左右", y: "上下", w: "幅", h: "高さ" }[k]}${v.toFixed(1)}`).join("・")}`);
  }
  const extra = a.rects.filter((r, i) => !used.has(i) && !inMask(r, masks)).map((r) => `${r.k}「${r.t}」`);
  const same = a.w === b.w && a.h === b.h, ok = same && !off.length && !lost.length && !extra.length;
  const line = `${ok ? "合格" : "要確認"}: 比べた物 ${n}個・一番大きいずれ 左右${worst.x.toFixed(1)} 上下${worst.y.toFixed(1)} 幅${worst.w.toFixed(1)} 高さ${worst.h.toFixed(1)}px${same ? "" : "・写しの大きさが違う"}${lost.length ? `・写しに無い物 ${[...new Set(lost)].slice(0, 6).join(" ")}` : ""}${extra.length ? `・本番に無い物 ${[...new Set(extra)].slice(0, 6).join(" ")}` : ""}${off.length ? `・1pxを超えた物 ${off.slice(0, 5).join(" / ")}` : ""}`;
  out.push({ name, verdict: ok ? "合格" : "要確認", n, worst, lost: [...new Set(lost)], extra: [...new Set(extra)], off });
  const r = spawnSync("python", [join(ROOT, "scripts", "figures", "pair.py"), join(dir, `${name}.png`), join(MINE, `${name}.png`), join(PAIRS, `${name}.png`), line], { env: { ...process.env, PYTHONUTF8: "1" } });
  if (r.status) console.log(String(r.stderr));
  console.log(`${name}  ${line}`);
}
writeFileSync(join(dir, `${tool}-result.json`), JSON.stringify(out, null, 1));
console.log(`${tool}: 合格 ${out.filter((x) => x.verdict === "合格").length} / 要確認 ${out.filter((x) => x.verdict === "要確認").length} / 未確認 ${out.filter((x) => x.verdict === "未確認").length}`);
