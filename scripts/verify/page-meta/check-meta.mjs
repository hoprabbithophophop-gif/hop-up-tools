// 住所ごとの題名・説明文・正式な住所の印を、最初に届くファイルで確かめる。
// 使い方: node scripts/verify/page-meta/check-meta.mjs            … 手元の dist
//         node scripts/verify/page-meta/check-meta.mjs https://…  … 確認用ページ（1ページ1回ずつ読むだけ。画面は動かさないので倉庫は読まない）
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
// 印を出すかの切り替え（公表までは false）。出さない間は「印が1つも無い事」を見る
const SHOW = readFileSync(join(ROOT, "functions/_shared/siteUrl.ts"), "utf8").match(/SHOW_CANONICAL: boolean = (true|false);/)?.[1];
if (!SHOW) throw new Error("functions/_shared/siteUrl.ts の SHOW_CANONICAL が見つかりません");
const base = process.argv[2]?.replace(/\/$/, "");
const META = JSON.parse(readFileSync(join(ROOT, "src/data/page-meta.json"), "utf8"));
const dec = (s) => s?.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const all = (h, re) => [...h.matchAll(re)].map((m) => dec(m[1]));
async function read(route) {
  if (base) { const r = await fetch(base + route); return { status: r.status, html: await r.text() }; }
  const f = route === "/" ? "index.html" : route === "/oshiten/" ? "oshiten/index.html" : `${route.slice(1)}.html`;
  const p = join(ROOT, "dist", f);
  return existsSync(p) ? { status: 200, html: readFileSync(p, "utf8") } : { status: 404, html: "" };
}
let bad = 0;
const ng = (m) => { bad++; console.log("  NG " + m); };
const want = Object.entries(META.pages).map(([r, m]) => [r, m, r]);
for (const [r, to] of Object.entries(META.sameAs)) want.push([r, META.pages[to], to]);
/** 印の数と行き先が、切り替えのとおりか */
const canonOk = (c, path) => (SHOW === "true" ? c.length === 1 && c[0] === `https://hop-up.dev${path}` : c.length === 0);
const seenT = new Map(), seenD = new Map();
for (const [route, m, canon] of want) {
  const { status, html } = await read(route);
  const t = all(html, /<title>([^<]*)<\/title>/g), d = all(html, /<meta name="description" content="([^"]*)"/g), c = all(html, /<link rel="canonical" href="([^"]*)"/g);
  console.log(`${route}  ${status}  ${t[0]}  説明文${[...(d[0] ?? "")].length}字  ${c[0] ?? "印なし"}`);
  if (status !== 200) ng(`番号が ${status}`);
  if (t.length !== 1 || t[0] !== m.title) ng(`題名 ${JSON.stringify(t)}`);
  if (d.length !== 1 || d[0] !== m.description) ng(`説明文 ${JSON.stringify(d)}`);
  if (!canonOk(c, canon)) ng(`住所の印 ${JSON.stringify(c)}`);
  if (route === canon) {
    if (seenT.has(t[0])) ng(`題名が ${seenT.get(t[0])} と同じ`); seenT.set(t[0], route);
    if (seenD.has(d[0])) ng(`説明文が ${seenD.get(d[0])} と同じ`); seenD.set(d[0], route);
  }
}
const o = await read("/oshiten/");
const oc = all(o.html, /<link rel="canonical" href="([^"]*)"/g);
if (!canonOk(oc, "/oshiten/")) ng(`/oshiten/ の住所の印 ${JSON.stringify(oc)}`);
// 中身がその時で変わる入口には、印を付けない（よそのページを指すと、別の中身が1つに混ざるため）
for (const r of ["/app-shell", "/404", "/crossword/create", "/crossword/mine", "/crossword/tutorial"]) {
  const { html } = await read(r);
  if (all(html, /<link rel="canonical" href="([^"]*)"/g).length) ng(`${r} に住所の印が付いている`);
  if (/プロフ帳/.test(html.slice(0, html.indexOf("</head>")))) ng(`${r} の説明文にプロフ帳メーカーが残っている`);
}
console.log(bad ? `だめな所 ${bad}件` : `全部合っている（${want.length}住所＋/oshiten/。印は${SHOW === "true" ? "出す" : "出さない"}設定）`);
process.exit(bad ? 1 : 0);
