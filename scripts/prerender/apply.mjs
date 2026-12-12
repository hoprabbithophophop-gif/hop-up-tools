// 組み立て（npm run build）の最後に動く。出来上がり dist/ に、住所ごとの入口のファイルを作る。
//
// 1. src/App.tsx の ROUTES の決まった形の住所すべてに「住所.html」を作る（"/" は index.html）。
//    中に、prerender/snapshots.json に写し取ってある、そのページの見出し・説明の文字を入れておく。
//    写しが無い住所でも、ファイルは必ず作る（中身の文字が無いだけ）。実在のページを 404 にしないため。
// 2. 直下に 404.html を作る（「ページが見つかりません」の文字入り）。これで、ファイルも受付係も無い住所は 404 の番号で返る。
// 3. app-shell.html を作る（文字の入っていない入口）。札の入る住所（/crossword/:id など）の受付係が使う。
// 4. 札の入る住所（:id など）に受付係（functions/）が無ければ、組み立てを失敗させる。
//    受付係が無いと、その住所は 404 になる（2026-03-27〜09-20 に、実在のページの番号が 404 になっていた）。
//
// 入れた文字は、プログラムが動くブラウザでは一度も描かれない（display:none）。プログラムを止めた時だけ、
// <noscript> の中の決まりで見えるようになる。プログラムが動けば、React が #root の中身を丸ごと描き直す。
// 通行のきまり（_headers の CSP）はインラインの script を通さないので、script は使わずに style だけで切り替える。
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { ROOT, staticRoutes, dynamicRoutes, fileForRoute, sourceHash, SOURCE_HASH_KEY } from "./routes.mjs";

const DIST = join(ROOT, "dist");
const SNAPSHOTS = join(ROOT, "prerender", "snapshots.json");
const NOT_FOUND_KEY = "__not_found__";
const BOX_ID = "prerendered";

function fail(msg) {
  console.error(`[prerender] ${msg}`);
  process.exit(1);
}

// ---- 4. 札の入る住所に受付係があるか ----
function functionPatterns() {
  const dir = join(ROOT, "functions");
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) { if (name !== "_shared") walk(p); continue; }
      if (!/\.(ts|js)$/.test(name) || name.startsWith("_")) continue;
      const segs = relative(dir, p).replace(/\.(ts|js)$/, "").split(/[\\/]/);
      if (segs[segs.length - 1] === "index") segs.pop();
      out.push(segs);
    }
  };
  walk(dir);
  return out;
}

function covered(route, patterns) {
  const segs = route.split("/").filter(Boolean);
  return patterns.some((f) => {
    for (let i = 0; i < f.length; i++) {
      if (/^\[\[.+\]\]$/.test(f[i])) return i <= segs.length; // 残りを全部受ける
      if (i >= segs.length) return false;
      const param = /^\[.+\]$/.test(f[i]);
      if (segs[i].startsWith(":") ? !param : !(param || f[i] === segs[i])) return false;
    }
    return f.length === segs.length;
  });
}

const patterns = functionPatterns();
const missing = dynamicRoutes().filter((r) => !covered(r, patterns));
if (missing.length) fail(`札の入る住所に受付係（functions/）がありません。このままだと 404 になります: ${missing.join(", ")}`);

// ---- 1〜3. 入口のファイルを作る ----
const base = readFileSync(join(DIST, "index.html"), "utf8");
const EMPTY_ROOT = '<div id="root"></div>';
if (!base.includes(EMPTY_ROOT)) fail("dist/index.html に空の <div id=\"root\"></div> が見つかりません");
if (base.includes(BOX_ID)) fail("dist/index.html はもう加工済みです（組み立てをやり直してください）");

let snapshots = {};
if (existsSync(SNAPSHOTS)) snapshots = JSON.parse(readFileSync(SNAPSHOTS, "utf8"));
else console.warn("[prerender] prerender/snapshots.json が無いので、文字は入れずに入口だけ作ります");
// 写しを撮った後に画面のプログラム（src/）が変わっていたら、組み立ての記録に警告を出す（組み立ては止めない）
{
  const now = sourceHash();
  const was = snapshots[SOURCE_HASH_KEY];
  if (was !== now) console.warn(`[prerender] 警告: 写しを撮った後に src/ が変わっています（写し ${was ?? "なし"} / 今 ${now}）。npm run prerender:snapshot で撮り直してください`);
}

const SHOW_WITHOUT_JS = `<noscript><style>#${BOX_ID}{display:block!important}</style></noscript>`;

function page(snap) {
  if (!snap || !snap.html) return base;
  let html = base.replace(EMPTY_ROOT, () => `<div id="root"><div id="${BOX_ID}" style="display:none">${snap.html}</div></div>`);
  html = html.replace("</head>", `    ${SHOW_WITHOUT_JS}\n  </head>`);
  // 題名（<title>）は変えない。公開中の文言に当たるため、差し替えるかは Hop が決める（2026-12-12）
  return html;
}

function write(file, html) {
  const p = join(DIST, file);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, html);
}

const news = JSON.parse(readFileSync(join(ROOT, "src", "data", "news.json"), "utf8"));
const routes = [...staticRoutes(), ...news.map((n) => `/news/${n.id}`)];
const noText = [];
// "/"（index.html）は最後に書く（ほかのページの元にする base を先に読み終えておくため）
for (const route of [...routes.filter((r) => r !== "/"), "/"]) {
  if (!snapshots[route]?.html) noText.push(route);
  write(fileForRoute(route), page(snapshots[route]));
}
write("404.html", page(snapshots[NOT_FOUND_KEY]));
write("app-shell.html", base);

console.log(`[prerender] 入口 ${routes.length} 件 + 404.html + app-shell.html を作成。文字なし: ${noText.length ? noText.join(", ") : "なし"}`);
