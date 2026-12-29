// 説明のページの図を撮る。使い方: node scripts/figures/capture.mjs <道具> [図の名前] [--view p|l|d] [--real <置き場>]
//   写しは public/about/<道具>/<図>-<向き>.webp、番号と囲みの位置は src/data/about-shots/<道具>.json に入る。
//   元の絵（圧縮する前）と、字や部品の位置は node_modules/.shots に残る（ずれを測る compare.mjs が使う）。
//   --real は、差し替えをしない本番の画面を <置き場> に撮る（ずれを測る時だけ。外に出さない）。
// 道具ごとの撮り方は scripts/figures/tools/<道具>.mjs。形:
//   export const shots = { 図の名前: { views: ["p","l","d"], open: async (ctx) => page, marks: [{ n, label, at, side }], clip, masks } }
//     open   ctx = { view, real, open(path, 選択) }。開いて、撮る状態まで動かした page を返す
//     marks  n=本文の番号 / label=短い説明 / at=囲む物（CSS の選び方の文字列、または (page, view) => Locator や Locator の配列）
//            side=札を置く所（ts t te bs b be r l、囲みの中は is ie ibs ibe i。省くと、画面の字を一番隠さない所を選ぶ） / views=その向きにだけ出す時 / pad=囲みの余白 / padR=囲みの右だけの余白 / gap=囲みと札のすき間
//     clip   (page, view) => [上, 下] か null（画面の一部だけ見せる時。左右は切らない）
//     size   { d: { width: 1280, height: 900 } } のように、その向きの画面の大きさを変える時（800 では画面の外に出て見えない物がある時だけ）
//     masks  (page, view) => Locator の配列。差し替えた字や動く物（ずれを測る時に、絵の比較から外す所）
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { markSame } from "./same.mjs";
import { spawnSync } from "node:child_process";
import { VIEWS, open, close, again } from "./lib.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const real = opt("--real"), onlyView = opt("--view"), [tool, only] = args;
const { shots } = await import(`./tools/${tool}.mjs`);
const RAW = real ?? join(ROOT, "node_modules", ".shots");
const IMG = join(ROOT, "public", "about", tool), DATA = join(ROOT, "src", "data", "about-shots", `${tool}.json`);
mkdirSync(RAW, { recursive: true });
if (!real) { mkdirSync(IMG, { recursive: true }); mkdirSync(dirname(DATA), { recursive: true }); }
const data = !real && existsSync(DATA) ? JSON.parse(readFileSync(DATA, "utf8")) : {};
// もう撮らない図・向きの記録は落とす
for (const id of Object.keys(data)) { if (!shots[id]) delete data[id]; else for (const v of Object.keys(data[id])) if (!(shots[id].views ?? ["p", "l", "d"]).includes(v)) delete data[id][v]; }
// 札の字の大きさ（写しの幅に対する割合）。src/components/shot.css の --f と同じ値にする
const FONT = { p: 0.036, l: 0.0165, d: 0.0125 };

const boxOf = async (page, view, at) => {
  const l = typeof at === "function" ? await at(page, view) : page.locator(at);
  const bs = [];
  for (const x of Array.isArray(l) ? l : [l]) bs.push(await x.first().boundingBox({ timeout: 4000 }).catch(() => null));
  if (!bs.length || bs.some((b) => !b)) return null;
  const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
  return { x, y, w: Math.max(...bs.map((b) => b.x + b.width)) - x, h: Math.max(...bs.map((b) => b.y + b.height)) - y };
};
const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const textW = (s, f) => [...s].reduce((w, c) => w + (/[\x20-\x7e]/.test(c) ? 0.62 : 1), 0) * f;
const pc = (v, of) => Math.round((v / of) * 1e4) / 100;

// 画面の中の字・押せる物の位置。札が隠さないように、また、ずれを測るのに使う
const READ = () => {
  const o = [];
  const vis = (e) => { for (let a = e; a; a = a.parentElement) { const c = getComputedStyle(a); if (c.visibility === "hidden" || c.display === "none" || +c.opacity < 0.05) return false; } return true; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode, t = n.nodeValue.trim();
    if (!t || /SCRIPT|STYLE/.test(n.parentElement.tagName) || !vis(n.parentElement)) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    for (const b of r.getClientRects()) if (b.width > 1 && b.height > 1) o.push({ k: "字", t: t.slice(0, 30), x: b.x, y: b.y, w: b.width, h: b.height, f: parseFloat(getComputedStyle(n.parentElement).fontSize) });
  }
  for (const e of document.querySelectorAll("button,a,input,select,textarea,iframe,img,svg,canvas,[role=button]")) {
    const b = e.getBoundingClientRect();
    if (b.width > 1 && b.height > 1 && vis(e)) o.push({ k: e.tagName, t: (e.getAttribute("aria-label") || e.innerText || e.placeholder || "").trim().slice(0, 30), x: b.x, y: b.y, w: b.width, h: b.height });
  }
  return o.filter((b) => b.y < innerHeight && b.y + b.h > 0 && b.x < innerWidth && b.x + b.w > 0);
};

/** 札を置く所の候補。囲みの外の8か所と、中の5か所 */
function places(b, w, h, V) {
  const g = b.gap ?? 2, mid = b.x + b.w / 2 - w / 2, right = b.x + b.w - w, up = b.y - h - g, down = b.y + b.h + g, half = b.y + b.h / 2 - h / 2;
  return [["ts", b.x, up], ["t", mid, up], ["te", right, up], ["bs", b.x, down], ["b", mid, down], ["be", right, down], ["r", b.x + b.w + g, half], ["l", b.x - w - g, half],
    ["is", b.x + g, b.y + g], ["ie", right - g, b.y + g], ["ibs", b.x + g, b.y + b.h - h - g], ["ibe", right - g, b.y + b.h - h - g], ["i", mid, half]]
    .map(([side, x, y]) => ({ side, x: Math.min(Math.max(1, x), V.width - w - 1), y, w, h, off: y < 0 || y + h > V.H || (side === "r" && x + w > V.width) || (side === "l" && x < 0) }));
}

let bad = 0;
async function take(id, s, view) {
  const V = s.size?.[view] ?? VIEWS[view];
  const page = await s.open({ view, real: !!real, open: (path, o = {}) => open(path, { view, real: !!real, size: V, ...o }) });
  try {
    // 確認用ページ（main 以外の枝）と手元の画面にだけ出る版番号（v.＋記録の番号）は、本番の画面には無いので、写す前に見えなくする
    const hidden = await page.evaluate(() => { const v = [...document.querySelectorAll("#root span")].filter((e) => !e.children.length && /^v\.([0-9a-f]{7}|dev)$/.test(e.textContent.trim())); for (const e of v) e.style.visibility = "hidden"; return v.length; });
    if (hidden) console.log(`  版番号の印を ${hidden} か所かくした`);
    const clip = (await s.clip?.(page, view)) ?? [0, V.height];
    const top = Math.round(Math.max(0, clip[0])), H = Math.round(Math.min(V.height, clip[1])) - top;
    const boxes = [];
    for (const m of s.marks) {
      if (m.views && !m.views.includes(view)) continue;
      const b = await boxOf(page, view, m.at);
      if (!b) { console.log(`NG ${tool}/${id}-${view}: 番号${m.n}の囲む物が見つからない`); bad++; continue; }
      if (b.y - top > H - 4 || b.y + b.h - top < 4) { console.log(`NG ${tool}/${id}-${view}: 番号${m.n}の囲む物が写しの外にある（上から ${Math.round(b.y)}）`); bad++; continue; }
      const pad = m.pad ?? 3, x = Math.max(2, b.x - pad), y = Math.max(2, b.y - top - pad);
      boxes.push({ ...m, x, y, w: Math.min(V.width - 2, b.x + b.w + (m.padR ?? pad)) - x, h: Math.min(H - 2, b.y - top + b.h + pad) - y });
    }
    const rects = (await page.evaluate(READ)).map((r) => ({ ...r, y: r.y - top }));
    const f = V.width * FONT[view], put = [], marks = [];
    const small = rects.filter((r) => r.k === "字" || (/^(BUTTON|A|INPUT|SELECT|svg|IMG)$/.test(r.k) && r.w * r.h < V.width * V.height * 0.12));
    for (const b of boxes) {
      const c = places(b, f * 1.7 + (b.label ? textW(b.label, f) + f * 0.7 : 0), f * 1.7, { width: V.width, H });
      const score = (q) => (q.off ? 1e7 : 0) + c.indexOf(q) + put.reduce((a, p) => a + over(q, p) * 50, 0) + boxes.reduce((a, o) => a + over(q, o) * (o === b ? 1.5 : 6), 0) + small.reduce((a, r) => a + over(q, r) * 4, 0);
      const best = b.side ? c.find((q) => q.side === b.side) : [...c].sort((a, z) => score(a) - score(z))[0];
      put.push(best);
      const hid = [...new Set(small.filter((r) => over(best, r) > r.w * r.h * 0.35).map((r) => r.t).filter(Boolean))];
      if (hid.length && !real) console.log(`  札${b.n}（${best.side}）が隠している物: ${hid.slice(0, 4).join(" / ")}`);
      marks.push({ n: b.n, label: b.label, box: [pc(b.x, V.width), pc(b.y, H), pc(b.w, V.width), pc(b.h, H)], tag: [pc(best.x, V.width), pc(best.y, H)] });
    }
    const raw = join(RAW, `${tool}-${id}-${view}`);
    await page.screenshot({ path: `${raw}.png`, clip: { x: 0, y: top, width: V.width, height: H }, animations: "disabled" });
    const masks = [];
    for (const l of (await s.masks?.(page, view)) ?? []) for (const x of await l.all()) { const b = await x.boundingBox(); if (b) masks.push([b.x, b.y - top, b.width, b.height].map(Math.round)); }
    writeFileSync(`${raw}.json`, JSON.stringify({ w: V.width, h: H, rects, masks }));
    page.check();
    if (!real) {
      const r = spawnSync("python", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],'WEBP',quality=82,method=6)", `${raw}.png`, join(IMG, `${id}-${view}.webp`)]);
      if (r.status) throw new Error(String(r.stderr));
      (data[id] ??= {})[view] = { w: V.width, h: H, marks };
    }
    console.log(`撮った ${tool}/${id}-${view} ${V.width}×${H} 番号 ${marks.map((m) => m.n).join(",")}${page.blocked.length ? `（止めた送信: ${[...new Set(page.blocked)].join(", ")}）` : ""}`);
  } finally { await page.context().close().catch(() => {}); }
}

for (const [id, s] of Object.entries(shots)) {
  if (only && only !== id) continue;
  for (const view of s.views ?? ["p", "l", "d"]) {
    if (onlyView && onlyView !== view) continue;
    try { await again(() => take(id, s, view)); } catch (e) { bad++; console.log(`NG ${tool}/${id}-${view}: ${String(e).split("\n").slice(0, 2).join(" ")}`); }
  }
}
if (!real) { writeFileSync(DATA, JSON.stringify(data, null, 1) + "\n"); markSame(tool); }
await close();
process.exit(bad ? 1 : 0);
