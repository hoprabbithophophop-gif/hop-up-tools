// 組み立て（npm run build）の最後に動く。出来上がり dist/ に、住所ごとの入口のファイルを作る。
//
// 1. src/App.tsx の ROUTES の決まった形の住所すべてに「住所.html」を作る（"/" は index.html）。
//    中に、prerender/snapshots.json に写し取ってある、そのページの見出し・説明の文字を入れておく。
//    写しが無い住所でも、ファイルは必ず作る（中身の文字が無いだけ）。実在のページを 404 にしないため。
//    題名・説明文・正式な住所の印（canonical）も、住所ごとの表（src/data/page-meta.json）から入れる（Hop 決定 2026-12-15）。
//    印を出すかは functions/_shared/siteUrl.ts の SHOW_CANONICAL で決まる（公表までは出さない。Hop 2026-12-30）。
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

const news = JSON.parse(readFileSync(join(ROOT, "src", "data", "news.json"), "utf8"));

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

// 説明のページは、一番上の図をページを開いた瞬間に読み始める（遅い回線で、図が出るまで8秒ほどかかっていたため。2026-12-14）。
// 幅と向きの決まりは src/components/shot.css の「出す写しを1枚だけ選ぶ」と同じにする（違うと、使わない写しまで読んでしまう）。
// The Ballad は、最初の画面で一番大きいのが文章なので入れない。
const FIRST_SHOT = { youtube: "home", "hi-tension": "entry", "arigato-beat": "level", "hai-to-diamond": "entry", crossword: "gallery", "fc-ticket": "calendar", oshiten: "title" };
const VIEW_MEDIA = {
  p: "(orientation: portrait), (max-width: 645px), (min-height: 540.02px) and (max-width: 859px)",
  l: "(orientation: landscape) and (max-height: 540px) and (min-width: 645.02px)",
  d: "(orientation: landscape) and (min-height: 540.02px) and (min-width: 859.02px)",
};
function firstShot(route) {
  const tool = route.match(/^\/([\w-]+)\/about$/)?.[1], id = FIRST_SHOT[tool];
  if (!id) return "";
  const data = JSON.parse(readFileSync(join(ROOT, "src", "data", "about-shots", `${tool}.json`), "utf8"))[id];
  if (!data) fail(`${route} の一番上の図 ${id} が src/data/about-shots/${tool}.json にありません（FIRST_SHOT を今の図に合わせてください）`);
  const media = { ...VIEW_MEDIA };
  if (!data.l) { media.p += `, ${VIEW_MEDIA.l}`; delete media.l; }   // 横の写しが無い図は、横でも縦の写しが出る
  return Object.entries(media).map(([v, m]) => {
    const src = `/about/${tool}/${data[v]?.src ?? `${id}-${v}`}.webp`;
    if (!existsSync(join(DIST, src))) fail(`${route} の一番上の図の写しがありません: ${src}`);
    return `    <link rel="preload" as="image" type="image/webp" fetchpriority="high" media="${m}" href="${src}" />\n`;
  }).join("");
}

// 駅のトップは、画面の部品をページを開いた瞬間に読み始める。
// 前は、入口のプログラムが届いてから部品を取りに行き、それが届いてから倉庫へ情報を取りに行く順番待ちになっていた（2027-01-01）。
// 急ぐ度合いは低くして、真っ白を終わらせる入口のプログラムを先に通す。
function topParts() {
  const assets = readdirSync(join(DIST, "assets"));
  const one = (ext) => {
    const hit = assets.filter((f) => new RegExp(`^TopPage-[\\w-]+\\.${ext}$`).test(f));
    if (hit.length !== 1) fail(`dist/assets に駅のトップの部品（TopPage-*.${ext}）が1つだけになっていません: ${hit.join(", ") || "なし"}`);
    return hit[0];
  };
  const js = [];
  const walk = (f) => {
    if (js.includes(f)) return;
    js.push(f);
    for (const m of readFileSync(join(DIST, "assets", f), "utf8").matchAll(/\b(?:from|import)\s*"\.\/([\w.-]+\.js)"/g)) walk(m[1]);
  };
  walk(one("js"));
  // 入口がもう読んでいる物は、重ねて書かない
  const more = js.filter((f) => !base.includes(`/assets/${f}"`));
  return [
    ...more.map((f) => `    <link rel="modulepreload" crossorigin fetchpriority="low" href="/assets/${f}" />\n`),
    `    <link rel="preload" as="style" crossorigin fetchpriority="low" href="/assets/${one("css")}" />\n`,
  ].join("");
}

// 駅のトップの待ち画面。プログラムが届くまでの間、真っ白の代わりに夜の色と名前を出す（iPhone で約8秒真っ白だった。2027-01-02）。
// #root の外に置き、ページが出た時に src/App.tsx が外す。見た目の部品の行（stylesheet）は待ち画面の後ろへ移し、届く前に描けるようにする。
// 地の色は src/pages/station/station.css の html:has(.station) と同じ
const BOOT_STYLE = `<style>
      html:has(#boot) { background-color: #0b1222; color-scheme: dark; }
      #boot { position: fixed; inset: 0; z-index: 1; display: grid; place-content: center; gap: 10px; text-align: center; background: linear-gradient(#0c1426, #18213a 75%, #2a2622); color: #cfc7b6; font: 13px/1.5 "Hiragino Sans", "Noto Sans JP", sans-serif; }
      #boot svg { display: block; margin: 0 auto 4px; }
      #boot b { font: 600 24px/1.2 Georgia, "Times New Roman", serif; letter-spacing: 0.08em; color: #e4c88a; }
    </style>`;
// 絵は飾りだけでなく、Safari に早く描かせる役目がある。Safari は、字だけの短いページだと、プログラムが全部届くまで何も描かない
// （32×32 より大きい絵が1つあると描き始める。手元の Safari 系で 8.1秒 → 1.0秒。外さない事）
const BOOT = `<div id="boot"><svg viewBox="0 0 72 72" width="72" height="72" aria-hidden="true"><rect x="13" y="64" width="46" height="4" rx="2" fill="#05070b"/><path d="M8 62V22Q8 6 36 6T64 22V62Z" fill="#2c5c46"/><path d="M10 20Q12 8 36 8T62 20" fill="none" stroke="#1b3a2d" stroke-width="4"/><path d="M16 24h18v16H16zM38 24h18v16H38z" fill="#0b1222" stroke="#c9a45c"/><path d="M8 46h56" stroke="#c9a45c" stroke-width="2"/><circle cx="18" cy="54" r="4" fill="#ffcf8a"/><circle cx="54" cy="54" r="4" fill="#ffcf8a"/></svg><b>HOP-UP TOOLS</b><span>読込中</span></div>`;
function withBoot(html) {
  const css = html.match(/ *<link rel="stylesheet" crossorigin href="\/assets\/index-[\w-]+\.css">\n/)?.[0];
  if (!css) fail("dist/index.html に見た目の部品の行（/assets/index-*.css）が見つかりません");
  return html
    .replace(css, "")
    .replace("  </head>", () => `    ${BOOT_STYLE}\n    <noscript><style>#boot{display:none}</style></noscript>\n  </head>`)
    .replace(/<body([^>]*)>\n/, (m) => `${m}    ${BOOT}\n${css}`);
}

// ---- 題名・説明文・正式な住所の印 ----
const META = JSON.parse(readFileSync(join(ROOT, "src", "data", "page-meta.json"), "utf8"));
// 正式な住所。画面の側（src/lib/siteUrl.ts）と同じ物を使う
const SITE_ORIGIN = readFileSync(join(ROOT, "src", "lib", "siteUrl.ts"), "utf8").match(/SITE_ORIGIN = "([^"]+)"/)?.[1];
if (!SITE_ORIGIN) fail("src/lib/siteUrl.ts の SITE_ORIGIN が見つかりません");
// 印を出すかの切り替え。受付係の側と同じ1行を読む
const SHOW_CANONICAL = readFileSync(join(ROOT, "functions", "_shared", "siteUrl.ts"), "utf8").match(/SHOW_CANONICAL: boolean = (true|false);/)?.[1];
if (!SHOW_CANONICAL) fail("functions/_shared/siteUrl.ts の SHOW_CANONICAL が見つかりません");
const showCanonical = SHOW_CANONICAL === "true";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** その住所の題名と説明文。表に無い住所は、道具の中の画面（作る・振り練習など）なら親の道具の題名と説明文で印なし、それ以外は null でサイト全体の物のまま。canonical は、同じ画面が2つの住所で開く時の正式な方 */
function metaFor(route) {
  const key = META.sameAs[route] ?? route;
  if (META.pages[key]) return { ...META.pages[key], canonical: key };
  // 表に無いお知らせは、記事の題名だけを使う（説明文は共通の物のまま。Hop が見ていない文を自動で作らない）
  const item = news.find((n) => `/news/${n.id}` === key);
  if (item) return { title: `${item.title} | お知らせ | hop-up-tools`, description: META.default.description, canonical: key };
  const tool = META.tools.find((t) => route.startsWith(`${t}/`));
  return tool ? { ...META.pages[tool], canonical: null } : null;
}

function withMeta(html, route) {
  const m = metaFor(route);
  if (!m) return html;
  const TITLE = /<title>[^<]*<\/title>/, DESC = /<meta name="description" content="[^"]*" \/>/;
  if (!TITLE.test(html) || !DESC.test(html)) fail("dist/index.html に題名か説明文の行が見つかりません");
  return html
    .replace(TITLE, () => `<title>${esc(m.title)}</title>`)
    .replace(DESC, () => `<meta name="description" content="${esc(m.description)}" />${showCanonical && m.canonical ? `\n    <link rel="canonical" href="${SITE_ORIGIN}${m.canonical}" />` : ""}`);
}

function page(snap, route = "") {
  const html = withMeta(withText(snap, route), route);
  return route === "/" ? withBoot(html.replace("  </head>", () => `${topParts()}  </head>`)) : html;
}

function withText(snap, route) {
  if (!snap || !snap.html) return base;
  let html = base.replace(EMPTY_ROOT, () => `<div id="root"><div id="${BOX_ID}" style="display:none">${snap.html}</div></div>`);
  html = html.replace("</head>", `    ${SHOW_WITHOUT_JS}\n  </head>`);
  const first = firstShot(route);
  if (first) html = html.replace('    <link rel="preconnect"', () => `${first}    <link rel="preconnect"`);
  return html;
}

function write(file, html) {
  const p = join(DIST, file);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, html);
}

const routes = [...staticRoutes(), ...news.map((n) => `/news/${n.id}`)];
const noText = [];
// 表に書いた住所が画面の一覧に無い（書き間違い・消した住所）と、黙って効かなくなるので止める
const strayMeta = [...Object.keys(META.pages), ...Object.keys(META.sameAs), ...Object.values(META.sameAs)].filter((r) => !routes.includes(r));
if (strayMeta.length) fail(`src/data/page-meta.json に、画面に無い住所があります: ${strayMeta.join(", ")}`);
// 検索に渡す一覧（sitemap.xml）に載せているのに表に無い住所は、サイト全体の題名のままになるので止める（/oshiten/ は自分の題名を持つ別作り）
const inSitemap = [...readFileSync(join(ROOT, "public", "sitemap.xml"), "utf8").matchAll(/<loc>https?:\/\/[^/<]+([^<]*)<\/loc>/g)].map((m) => m[1]);
const noMeta = inSitemap.filter((r) => r !== "/oshiten/" && !metaFor(r));
if (noMeta.length) fail(`sitemap.xml にある住所の題名と説明文が src/data/page-meta.json にありません: ${noMeta.join(", ")}`);
// "/"（index.html）は最後に書く（ほかのページの元にする base を先に読み終えておくため）
for (const route of [...routes.filter((r) => r !== "/"), "/"]) {
  if (!snapshots[route]?.html) noText.push(route);
  write(fileForRoute(route), page(snapshots[route], route));
}
write("404.html", page(snapshots[NOT_FOUND_KEY]));
write("app-shell.html", base);
// 推し転は手書きの1枚で、元のファイル（public/oshiten/index.html）に印が書いてある。印を出さない間は、出来上がりの方から外す
if (!showCanonical) {
  const html = readFileSync(join(DIST, "oshiten", "index.html"), "utf8").replace(/<link rel="canonical" href="[^"]*">/, "");
  if (html.includes('rel="canonical"')) fail("dist/oshiten/index.html から正式な住所の印を外せませんでした");
  write("oshiten/index.html", html);
}

console.log(`[prerender] 入口 ${routes.length} 件 + 404.html + app-shell.html を作成。文字なし: ${noText.length ? noText.join(", ") : "なし"}`);
